// Matches each Movies Anywhere export entry to a movie in the collection. Order: a remembered
// decision, a stored Movies Anywhere link with the same slug, TMDB identity, then a close title.
import { normalizeTitle, slugFromUrl } from './normalize.js'

function result(outcome, { movieId = null, method = null, candidates = [] } = {}) {
    return { outcome, movieId, method, candidates }
}

// A missing value on either side is never within range.
function within(a, b, range) {
    return a != null && b != null && Math.abs(a - b) <= range
}

async function matchOne(entry, movies, lookupTmdb) {
    const byLink = movies.find((movie) => entry.slug && slugFromUrl(movie.maUrl) === entry.slug)
    if (byLink) return result('matched', { movieId: byLink.id, method: 'link' })

    // Any same-title movie up to 2 years apart is worth asking about; 1 year apart can be confident.
    const title = normalizeTitle(entry.title)
    const candidates = movies.filter((movie) => (
        normalizeTitle(movie.title) === title && within(movie.year, entry.year, 2)
    ))

    let tmdbId
    try {
        tmdbId = await lookupTmdb(title, entry.year)
    } catch (error) {
        // A refused token fails every lookup, so the run stops rather than asking about every entry.
        if (error.stopRun) throw error
        // A failed lookup might have been a match, so ask rather than list it as not in the collection.
        return { ...result('review', { candidates }), lookupError: error.message }
    }
    const byTmdb = tmdbId == null ? [] : movies.filter((movie) => movie.tmdbId === tmdbId)
    if (byTmdb.length === 1) return result('matched', { movieId: byTmdb[0].id, method: 'tmdb' })

    const confident = candidates.filter((movie) => (
        within(movie.year, entry.year, 1) && within(movie.runtime, entry.runtime, 5)
    ))
    if (confident.length === 1) return result('matched', { movieId: confident[0].id, method: 'title' })
    if (candidates.length > 0) return result('review', { candidates })

    return result('none')
}

function fromDecision(decision) {
    if (decision.verdict === 'ignore') return result('ignored', { method: decision.method })
    return result('remembered', { movieId: decision.movie_id, method: decision.method })
}

export async function matchEntries({ rows, movies, decisions, lookupTmdb }) {
    const decisionsById = new Map(decisions.map((decision) => [decision.content_id, decision]))
    const results = []
    for (const entry of rows) {
        const decision = decisionsById.get(entry.contentId)
        const outcome = decision ? fromDecision(decision) : await matchOne(entry, movies, lookupTmdb)
        results.push({ row: entry, ...outcome })
    }
    return results
}
