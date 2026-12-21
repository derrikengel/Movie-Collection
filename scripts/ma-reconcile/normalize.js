// Title and link normalizing for matching Movies Anywhere entries to the collection.

// Edition phrases, written as they read once lowercased with punctuation stripped.
const EDITION_WORDS = /\b(extended edition|directors cut|special edition|unrated|theatrical)\b/g

// Only a bracketed year is dropped, so a number that belongs to the title ("Blade Runner 2049") stays.
const BRACKETED_YEAR = /[([]\s*(19|20)\d{2}\s*[)\]]/g

export function normalizeTitle(title) {
    return title
        .replace(BRACKETED_YEAR, ' ')
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase()
        .replace(/['’]/g, '')
        .replace(/[^a-z0-9\s]/g, ' ')
        .replace(EDITION_WORDS, ' ')
        .split(/\s+/)
        .filter(Boolean)
        .filter((word, index) => !(index === 0 && word === 'the'))
        .join(' ')
}

// Movies Anywhere links read https://moviesanywhere.com/movie/<slug>, in the export and in the collection.
const MA_MOVIE_LINK = /^https?:\/\/(www\.)?moviesanywhere\.com\/movie\/([^/?#\s]+)\/?(?:[?#].*)?$/i

export function slugFromUrl(url) {
    const match = MA_MOVIE_LINK.exec((url ?? '').trim())
    return match ? match[2] : null
}
