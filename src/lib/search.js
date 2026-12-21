import Fuse from 'fuse.js'

// Fuse by default scores a match by how far into the string it sits and by how long the string is,
// so a keyword at the end of a long search_keywords list scored past the threshold and was never
// found. Both are turned off, and the threshold tightened to keep loose fuzzy matches out.
export function createMovieSearch(movies) {
    return new Fuse(movies, {
        keys: ['title', 'search_keywords'],
        threshold: 0.2,
        ignoreLocation: true,
        ignoreFieldNorm: true,
        includeScore: true,
    })
}
