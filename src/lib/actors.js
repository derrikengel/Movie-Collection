import { actorSlug, parseActorSlug } from '@/lib/movies'

/**
 * The actor with TMDB person ID `personId`, from the movies' cast credits, or null when no credit
 * has that ID. Each returned movie carries `_billing_rank`, the credit's position in its cast.
 * Name and headshot come from the credit on the most recently refreshed movie (never-refreshed
 * movies rank last), since that's the freshest copy of TMDB's data. See
 * _work/shipped/actor-identity-tmdb-refresh/plan.md.
 */
export function resolveActor(movies, personId) {
    const credited = []
    let header = null
    let headerRefreshedAt = null

    for (const movie of movies) {
        const index = (movie.cast_members ?? []).findIndex(member => member.id === personId)
        if (index === -1) continue

        credited.push({ ...movie, _billing_rank: index })

        // A missing or unreadable date counts as never refreshed (Date.parse gives NaN for both).
        const parsed = Date.parse(movie.tmdb_refreshed_at)
        const refreshedAt = Number.isNaN(parsed) ? null : parsed
        const isNewer = header === null || (refreshedAt !== null &&
            (headerRefreshedAt === null || refreshedAt > headerRefreshedAt))
        if (isNewer) {
            header = movie.cast_members[index]
            headerRefreshedAt = refreshedAt
        }
    }

    if (!header) return null

    return {
        id: personId,
        name: header.name,
        profilePath: header.profile_path,
        movies: credited,
    }
}

/**
 * The current address for an actor address: the person ID it leads with, plus the name from that
 * actor's most recently refreshed credit. Null when the address has no ID or no movie credits it.
 */
export function canonicalActorSlug(movies, slug) {
    const personId = parseActorSlug(slug)
    if (personId === null) return null
    const actor = resolveActor(movies, personId)
    return actor ? actorSlug(actor.id, actor.name) : null
}
