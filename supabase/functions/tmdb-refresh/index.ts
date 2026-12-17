import { admitCaller, readSecretKey } from './auth.ts'
import { evaluateRefresh, type RefreshResult, type TmdbResponse } from './refresh.ts'
import {
    batchSizeFor,
    type Candidate,
    MAX_BATCH,
    pickBatch,
    type QueueItem,
    REFRESH_INTERVAL_DAYS,
} from './queue.ts'

const SUPABASE_URL = Deno.env.get('SUPABASE_URL')
// The new-style secret key (sb_secret_…); the legacy SUPABASE_SERVICE_ROLE_KEY is being retired.
const SUPABASE_SECRET_KEY = readSecretKey(Deno.env.get('SUPABASE_SECRET_KEYS'))
const TMDB_TOKEN = Deno.env.get('TMDB_TOKEN')

const DAY_MS = 24 * 60 * 60 * 1000
const TMDB_TIMEOUT_MS = 10_000
const REST_TIMEOUT_MS = 15_000
const MAX_REASON_LENGTH = 300
const TABLES = { movie: 'movies', request: 'movie_requests' } as const
const CANDIDATE_COLUMNS = 'id,tmdb_id,title,cast_members,tmdb_rating,tmdb_refresh_attempted_at'

interface Failure {
    kind: 'movie' | 'request'
    id: string
    title: string
    tmdb_id: number
    reason: string
}

// deno-lint-ignore no-explicit-any
type Row = any

const truncate = (text: string) => text.length > MAX_REASON_LENGTH
    ? `${text.slice(0, MAX_REASON_LENGTH - 1)}…`
    : text

async function rest(path: string, method = 'GET', body?: unknown, prefer?: string): Promise<Response> {
    // `apikey` only, never `Authorization` (see auth.ts).
    const headers: Record<string, string> = {
        'apikey': SUPABASE_SECRET_KEY!,
        'Content-Type': 'application/json',
    }
    if (prefer) headers['Prefer'] = prefer
    const res = await fetch(`${SUPABASE_URL}/rest/v1/${path}`, {
        method,
        headers,
        body: body === undefined ? undefined : JSON.stringify(body),
        signal: AbortSignal.timeout(REST_TIMEOUT_MS),
    })
    if (!res.ok) {
        throw new Error(`${method} ${path.split('?')[0]} failed: ${res.status} ${await res.text()}`)
    }
    return res
}

// Movies and requests with a TMDB id, counted without fetching rows (Content-Range: */<total>).
async function countEligible(table: string): Promise<number> {
    const res = await rest(`${table}?tmdb_id=not.is.null&select=id`, 'HEAD', undefined, 'count=exact')
    return Number(res.headers.get('content-range')?.split('/')[1])
}

// Only due items: never attempted, or last attempted over REFRESH_INTERVAL_DAYS ago.
async function dueCandidates(table: string, size: number, dueBefore: string): Promise<Row[]> {
    const due = encodeURIComponent(
        `(tmdb_refresh_attempted_at.is.null,tmdb_refresh_attempted_at.lt."${dueBefore}")`
    )
    const res = await rest(
        `${table}?select=${CANDIDATE_COLUMNS}&tmdb_id=not.is.null&or=${due}`
            + `&order=tmdb_refresh_attempted_at.asc.nullsfirst,id.asc&limit=${size}`
    )
    return res.json()
}

async function fetchTmdb(tmdbId: number): Promise<TmdbResponse & { retryAfter: string | null }> {
    const res = await fetch(`https://api.themoviedb.org/3/movie/${tmdbId}?append_to_response=credits`, {
        headers: { 'Authorization': `Bearer ${TMDB_TOKEN}`, 'Accept': 'application/json' },
        signal: AbortSignal.timeout(TMDB_TIMEOUT_MS),
    })
    const retryAfter = res.headers.get('retry-after')
    if (!res.ok) {
        await res.body?.cancel()
        return { status: res.status, body: null, retryAfter }
    }
    return { status: res.status, body: await res.json(), retryAfter }
}

// PATCH by id only, never insert. Returns false when the row is gone (a request deleted mid-batch).
async function patchItem(
    item: Pick<QueueItem<Candidate>, 'kind' | 'id'>,
    patch: RefreshResult['patch'],
): Promise<boolean> {
    const res = await rest(
        `${TABLES[item.kind]}?id=eq.${item.id}&select=id`,
        'PATCH',
        patch,
        'return=representation',
    )
    const rows = await res.json()
    return rows.length > 0
}

// An optional { "batchSize": n } body overrides the pace rule (still capped), for the backfill.
// Returns null for no override; throws on a body that is not valid.
async function requestedBatchSize(req: Request): Promise<number | null> {
    const text = await req.text()
    if (!text.trim()) return null
    const requested = JSON.parse(text)?.batchSize
    if (requested === undefined || requested === null) return null
    if (!Number.isInteger(requested) || requested < 1) {
        throw new Error('batchSize must be a whole number ≥ 1')
    }
    return requested
}

Deno.serve(async (req) => {
    const missing = Object.entries({ SUPABASE_URL, SUPABASE_SECRET_KEY, TMDB_TOKEN })
        .filter(([, value]) => !value)
        .map(([name]) => name)
    const admission = admitCaller(req.headers.get('apikey'), SUPABASE_SECRET_KEY, missing)
    if (admission === 'unauthorized') {
        return Response.json({ error: 'unauthorized' }, { status: 401 })
    }
    if (admission === 'misconfigured') {
        console.error('tmdb-refresh: missing secrets', { missing })
        return Response.json({ error: 'misconfigured' }, { status: 500 })
    }

    let requested: number | null
    try {
        requested = await requestedBatchSize(req)
    } catch (err) {
        const message = err instanceof Error ? err.message : String(err)
        return Response.json({ error: `invalid body: ${message}` }, { status: 400 })
    }

    const startedAt = new Date().toISOString()
    const summary = {
        run_id: null as number | null,
        size: 0,
        checked: 0,
        changed: 0,
        failed: 0,
        failures: [] as Failure[],
        stopped_early: false,
        batch_capped: false,
        retry_after: null as string | null,
        error: null as string | null,
    }

    try {
        const [run] = await (await rest(
            'tmdb_refresh_runs?select=id',
            'POST',
            { started_at: startedAt },
            'return=representation',
        )).json()
        summary.run_id = run.id
    } catch (err) {
        console.error('tmdb-refresh: could not open a run row', { err })
        return Response.json({ error: true }, { status: 500 })
    }

    try {
        if (requested !== null) {
            summary.size = Math.min(MAX_BATCH, requested)
            summary.batch_capped = requested > MAX_BATCH
        } else {
            const counts = await Promise.all([countEligible('movies'), countEligible('movie_requests')])
            const { size, capped } = batchSizeFor(counts[0] + counts[1])
            summary.size = size
            summary.batch_capped = capped
        }

        const dueBefore = new Date(Date.parse(startedAt) - REFRESH_INTERVAL_DAYS * DAY_MS).toISOString()
        const [movies, requests] = await Promise.all([
            dueCandidates('movies', summary.size, dueBefore),
            dueCandidates('movie_requests', summary.size, dueBefore),
        ])
        const batch = pickBatch(movies, requests, summary.size, startedAt)

        for (const item of batch) {
            const now = new Date().toISOString()
            let result: RefreshResult
            let rowFound = true
            try {
                const response = await fetchTmdb(item.tmdb_id)
                result = evaluateRefresh(item, response, now)
                // Rate limits and a refused token stop the run with this item and the rest unstamped,
                // so they keep their place in the queue.
                if (result.outcome === 'rate-limited') {
                    summary.stopped_early = true
                    summary.retry_after = response.retryAfter
                    break
                }
                if (result.outcome === 'unauthorized') {
                    summary.stopped_early = true
                    summary.error = result.reason ?? 'TMDB refused the token'
                    break
                }
                rowFound = await patchItem(item, result.patch)
            } catch (err) {
                // Anything thrown for one item is that item's failure: stamp the attempt so it
                // cannot sit at the head of the queue and stall every later run.
                result = { ...evaluateRefresh(item, { status: 0, body: null }, now), reason: String(err) }
                try {
                    rowFound = await patchItem(item, result.patch)
                } catch (stampErr) {
                    console.error('tmdb-refresh: could not stamp item', {
                        kind: item.kind,
                        id: item.id,
                        stampErr,
                    })
                }
            }

            summary.checked++
            if (!rowFound) continue
            if (result.outcome === 'changed') summary.changed++
            if (result.outcome === 'failed') {
                summary.failed++
                summary.failures.push({
                    kind: item.kind,
                    id: item.id,
                    title: item.title,
                    tmdb_id: item.tmdb_id,
                    reason: truncate(result.reason ?? 'unknown'),
                })
            }
        }
    } catch (err) {
        console.error('tmdb-refresh: run failed', { run_id: summary.run_id, err })
        summary.error = truncate(String(err))
    } finally {
        // Record how far the run got, and why it stopped, even when it died part-way.
        try {
            await rest(`tmdb_refresh_runs?id=eq.${summary.run_id}`, 'PATCH', {
                finished_at: new Date().toISOString(),
                checked: summary.checked,
                changed: summary.changed,
                failed: summary.failed,
                failures: summary.failures,
                stopped_early: summary.stopped_early,
                batch_capped: summary.batch_capped,
                error: summary.error,
            })
        } catch (err) {
            console.error('tmdb-refresh: could not close the run row', { run_id: summary.run_id, err })
        }
    }

    // Counts only: titles and error details stay in the run row and the function log.
    return Response.json({
        run_id: summary.run_id,
        size: summary.size,
        checked: summary.checked,
        changed: summary.changed,
        failed: summary.failed,
        stopped_early: summary.stopped_early,
        batch_capped: summary.batch_capped,
        retry_after: summary.retry_after,
        error: summary.error !== null,
    }, { status: summary.error ? 500 : 200 })
})
