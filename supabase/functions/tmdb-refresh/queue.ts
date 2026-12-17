export const REFRESH_INTERVAL_DAYS = 30
export const MAX_BATCH = 50

// Hourly runs, so one full turn of the collection takes this many runs.
const RUNS_PER_INTERVAL = REFRESH_INTERVAL_DAYS * 24
const DAY_MS = 24 * 60 * 60 * 1000

export function batchSizeFor(eligibleCount: number): { size: number, capped: boolean } {
    // A bad count would otherwise give a NaN size and quietly refresh nothing.
    if (!Number.isFinite(eligibleCount)) throw new Error(`Invalid eligible count: ${eligibleCount}`)
    const uncapped = Math.max(1, Math.ceil(eligibleCount / RUNS_PER_INTERVAL))
    return { size: Math.min(MAX_BATCH, uncapped), capped: uncapped > MAX_BATCH }
}

export interface Candidate {
    id: string
    tmdb_id: number | null
    title: string
    tmdb_refresh_attempted_at: string | null
}

export type QueueItem<T extends Candidate> = T & { kind: 'movie' | 'request' }

export function pickBatch<M extends Candidate, R extends Candidate>(
    movies: M[],
    requests: R[],
    size: number,
    now: string,
): QueueItem<M | R>[] {
    // A bad run time would otherwise make nothing due and quietly refresh nothing.
    if (Number.isNaN(Date.parse(now))) throw new Error(`Invalid run time: ${now}`)
    const dueBefore = Date.parse(now) - REFRESH_INTERVAL_DAYS * DAY_MS
    const candidates: QueueItem<M | R>[] = [
        ...movies.map((movie) => ({ ...movie, kind: 'movie' as const })),
        ...requests.map((request) => ({ ...request, kind: 'request' as const })),
    ]
    return candidates
        .filter((item) => item.tmdb_id !== null && lastAttempt(item) <= dueBefore)
        .sort(longestWaitingFirst)
        .slice(0, size)
}

// Ties fall back to kind, then id, so every run sees the same order. 'movie' sorts before
// 'request' alphabetically, which is what puts movies first.
function longestWaitingFirst(a: QueueItem<Candidate>, b: QueueItem<Candidate>): number {
    const aAttempt = lastAttempt(a)
    const bAttempt = lastAttempt(b)
    if (aAttempt !== bAttempt) return aAttempt < bAttempt ? -1 : 1
    if (a.kind !== b.kind) return a.kind < b.kind ? -1 : 1
    // Ids are uuids, so compare them as strings.
    if (a.id === b.id) return 0
    return a.id < b.id ? -1 : 1
}

// Never attempted counts as waiting longest.
function lastAttempt(item: Candidate): number {
    return item.tmdb_refresh_attempted_at === null ? -Infinity : Date.parse(item.tmdb_refresh_attempted_at)
}
