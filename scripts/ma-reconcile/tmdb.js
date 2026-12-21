// TMDB search for the reconcile tool: the same endpoint and bearer header as
// src/composables/useTmdbSearch.js, which plain Node can't import.

const SEARCH = 'https://api.themoviedb.org/3/search/movie'

export let lookupCount = 0

// The top search result's TMDB id when its year is within 1 of `year`, otherwise null. Throws when
// TMDB can't be reached or refuses, so the matcher asks rather than guessing.
export async function lookupTmdb(title, year) {
    lookupCount += 1
    const params = new URLSearchParams({ query: title, language: 'en-US', page: '1' })
    const search = () => fetch(`${SEARCH}?${params}`, {
        headers: { Authorization: `Bearer ${process.env.VITE_TMDB_TOKEN}` },
    })
    let response = await search()
    // Rate limited: wait the time TMDB asks for (or a second) and try once more.
    if (response.status === 429) {
        const wait = Number(response.headers.get('retry-after')) || 1
        await new Promise((resolve) => setTimeout(resolve, wait * 1000))
        response = await search()
    }
    // A refused token would fail every other lookup too, so the matcher stops the run on it.
    if (response.status === 401 || response.status === 403) {
        const message = `TMDB refused VITE_TMDB_TOKEN (${response.status}); check the token in .env`
        throw Object.assign(new Error(message), { stopRun: true })
    }
    if (!response.ok) throw new Error(`TMDB search for "${title}" failed (${response.status})`)
    const { results = [] } = await response.json()
    const [top] = results
    if (!top || !top.release_date || year == null) return null
    return Math.abs(Number(top.release_date.slice(0, 4)) - year) <= 1 ? top.id : null
}
