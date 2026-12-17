export interface CastMember {
    id: number
    name: string
    character: string
    profile_path: string
}

export interface RefreshItem {
    cast_members: CastMember[] | null
    tmdb_rating: number | null
}

export interface TmdbResponse {
    status: number
    // deno-lint-ignore no-explicit-any
    body: any
}

export interface RefreshPatch {
    cast_members?: CastMember[] | null
    tmdb_rating?: number
    tmdb_refreshed_at?: string
    tmdb_refresh_attempted_at: string
}

export interface RefreshResult {
    outcome: 'changed' | 'unchanged' | 'failed' | 'rate-limited' | 'unauthorized'
    patch?: RefreshPatch
    reason?: string
}

// A failed turn: only the attempt is recorded, so stored cast, rating and refresh date stay as they were.
const failed = (reason: string, now: string): RefreshResult => ({
    outcome: 'failed',
    patch: { tmdb_refresh_attempted_at: now },
    reason,
})

// TMDB credits → stored cast entries: top 10 in billing order, keyed by TMDB person id.
// Mirrors toCastMembers in src/lib/tmdb.js; keep the two in step.
// deno-lint-ignore no-explicit-any
export const toCastMembers = (credits: any): CastMember[] => (credits?.cast ?? []).slice(0, 10).map(
    // deno-lint-ignore no-explicit-any
    ({ id, name, character, profile_path }: any) => ({
        id,
        name,
        character,
        profile_path: profile_path ?? '',
    })
)

const sameCast = (a: CastMember[], b: CastMember[]) => a.length === b.length && a.every((member, i) =>
    member.id === b[i].id
    && member.name === b[i].name
    && member.character === b[i].character
    && member.profile_path === b[i].profile_path
)

export function evaluateRefresh(item: RefreshItem, response: TmdbResponse, now: string): RefreshResult {
    if (response.status === 429) {
        return { outcome: 'rate-limited' }
    }

    // A refused token is a setup fault, not this item's: stop the run so nothing is stamped and
    // pushed back a month while the token is wrong.
    if (response.status === 401 || response.status === 403) {
        return { outcome: 'unauthorized', reason: `TMDB ${response.status}` }
    }

    if (response.status < 200 || response.status > 299) {
        return failed(`TMDB ${response.status}`, now)
    }

    // Only a reply carrying a numeric rating and a cast list confirms anything. A missing credits
    // section is not a confirmed empty cast.
    const voteAverage = response.body?.vote_average
    if (!Number.isFinite(voteAverage) || !Array.isArray(response.body?.credits?.cast)) {
        return failed('unexpected response', now)
    }

    const cast = toCastMembers(response.body.credits)
    if (cast.length === 0 && (item.cast_members ?? []).length > 0) {
        return failed('empty cast', now)
    }

    const tmdbRating = parseFloat(voteAverage.toFixed(1))
    const changed = tmdbRating !== item.tmdb_rating || !sameCast(cast, item.cast_members ?? [])

    return {
        outcome: changed ? 'changed' : 'unchanged',
        patch: {
            cast_members: cast.length > 0 ? cast : null,
            tmdb_rating: tmdbRating,
            tmdb_refreshed_at: now,
            tmdb_refresh_attempted_at: now,
        },
    }
}
