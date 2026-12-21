// Works out what the admin needs to fix, from the match results and the collection's movies.

const MATCHED = new Set(['matched', 'remembered'])

// As on the detail page, a Movies Anywhere watch option with a quality or a link counts.
function isOnMoviesAnywhere(movie) {
    return Boolean(movie.maQuality || movie.maUrl)
}

// The best edition decides a movie's Movies Anywhere quality: 4K > HD > SD.
const QUALITY_RANK = { '4K': 3, HD: 2, SD: 1 }

function bestEdition(editions) {
    const rank = (edition) => QUALITY_RANK[edition.quality] ?? 0
    return editions.reduce((best, edition) => (rank(edition) > rank(best) ? edition : best))
}

function storedEntry(movie) {
    return movie.maUrl ? 'link' : 'quality only'
}

function movieIssue(kind, movie, fields) {
    return {
        kind,
        key: `${kind}|${movie.id}`,
        movieId: movie.id,
        slug: movie.slug ?? null,
        title: movie.title,
        year: movie.year,
        collectionQuality: null,
        maQuality: null,
        maUrl: null,
        contentId: null,
        storedEntry: null,
        ...fields,
    }
}

// The export entries matched to each movie: several editions may match one movie.
function editionsByMovie(results) {
    const editions = new Map()
    for (const result of results) {
        if (!MATCHED.has(result.outcome)) continue
        if (!editions.has(result.movieId)) editions.set(result.movieId, [])
        editions.get(result.movieId).push(result.row)
    }
    return editions
}

function issuesForMovie(movie, editions) {
    if (editions.length === 0) {
        if (!isOnMoviesAnywhere(movie)) return []
        return [movieIssue('Possibly removed', movie, {
            collectionQuality: movie.maQuality,
            maUrl: movie.maUrl,
            storedEntry: storedEntry(movie),
        })]
    }

    const best = bestEdition(editions)
    if (!isOnMoviesAnywhere(movie)) {
        return [movieIssue('Add to Movies Anywhere', movie, {
            maQuality: best.quality,
            maUrl: best.url,
            contentId: best.contentId,
        })]
    }

    const issues = []
    if (movie.maQuality !== best.quality) {
        issues.push(movieIssue('Quality changed', movie, {
            collectionQuality: movie.maQuality,
            maQuality: best.quality,
            maUrl: best.url,
            contentId: best.contentId,
            storedEntry: storedEntry(movie),
        }))
    }
    const linked = editions.find((edition) => edition.url)
    if (!movie.maUrl && linked) {
        issues.push(movieIssue('Missing link', movie, {
            collectionQuality: movie.maQuality,
            maQuality: linked.quality,
            maUrl: linked.url,
            contentId: linked.contentId,
            storedEntry: storedEntry(movie),
        }))
    }
    return issues
}

// Entries with no settled movie are keyed by their Content ID, since there's no movie to key by.
const UNSETTLED_KINDS = { none: 'Not in the collection', review: 'Awaiting review' }

function entryIssue(kind, entry) {
    return {
        kind,
        key: `${kind}|${entry.contentId}`,
        movieId: null,
        slug: null,
        title: entry.title,
        year: entry.year,
        collectionQuality: null,
        maQuality: entry.quality,
        maUrl: entry.url,
        contentId: entry.contentId,
        storedEntry: null,
    }
}

export function findIssues({ results, movies }) {
    const editions = editionsByMovie(results)
    const movieIssues = movies.flatMap((movie) => issuesForMovie(movie, editions.get(movie.id) ?? []))
    const entryIssues = results
        .filter((result) => UNSETTLED_KINDS[result.outcome])
        .map((result) => entryIssue(UNSETTLED_KINDS[result.outcome], result.row))
    return [...movieIssues, ...entryIssues]
}
