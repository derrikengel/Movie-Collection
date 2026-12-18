export function slugifyName(name) {
    return (name ?? '').toLowerCase().replace(/\s+/g, '-')
}

// Lowercase, runs of anything but a-z/0-9 become one hyphen, no leading or trailing hyphen.
// Shared by movie and actor addresses so the two can't drift apart.
function slugifyText(text) {
    return text
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '')
}

// Latin letters that NFD doesn't split into base letter + accent, so stripping marks alone
// would drop them ("Ørjan" → "rjan").
const unsplitLetters = { æ: 'ae', ð: 'd', đ: 'd', ı: 'i', ł: 'l', ø: 'o', œ: 'oe', ß: 'ss', þ: 'th' }

/**
 * Actor addresses lead with TMDB's person ID, the actor's identity; the name part is only for
 * readability. Accents are stripped so "Zoë" reads as "zoe" rather than "zo". When nothing of the
 * name survives (no name, or a non-Latin script), the address is the bare ID. See
 * _work/shipped/actor-identity-tmdb-refresh/plan.md.
 */
export function actorSlug(id, name) {
    const latin = (name ?? '')
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase()
        .replace(/[æðđıłøœßþ]/g, (letter) => unsplitLetters[letter])
    const nameSlug = slugifyText(latin)
    return nameSlug ? `${id}-${nameSlug}` : `${id}`
}

/**
 * The person ID at the front of an actor address, or null when the address doesn't start with
 * digits followed by "-" or its end (e.g. an old headshot address).
 */
export function parseActorSlug(slug) {
    const match = /^(\d+)(?:-|$)/.exec(slug ?? '')
    return match ? Number(match[1]) : null
}

export function generateSlug(title, year) {
    return slugifyText(`${title}-${year}`)
}

export function generateSearchKeywords(title) {
    let kw = title.toLowerCase()
    kw = kw.replace(/[:.,'"\-]/g, ' ')
    kw = kw.replace(/&/g, 'and')
    kw = kw.replace(/\bvs\.?\b/g, 'vs versus')
    kw = kw.replace(/\bthe\b|\ba\b|\ban\b/g, '')
    kw = kw.replace(/\s+/g, ' ').trim()
    return kw
}

/**
 * The `movies` row the admin form writes. Cast, TMDB rating and the refresh dates belong to the
 * TMDB refresh once a movie exists, so an edit leaves them out and can never overwrite a refresh;
 * adding a movie writes them and counts as its first refresh (`now`).
 */
export function buildMovieRow(form, { isEdit, now }) {
    const row = {
        tmdb_id: form.tmdb_id,
        title: form.title,
        slug: generateSlug(form.title, releaseYear(form.release_date)),
        search_keywords: form.search_keywords.length
            ? form.search_keywords.join(' ')
            : generateSearchKeywords(form.title),
        release_date: form.release_date || null,
        runtime_minutes: form.runtime_minutes || null,
        mpaa_rating: form.mpaa_rating || null,
        disc_format: form.disc_format || null,
        description: form.description || null,
        poster_path: form.poster_path || null,
        backdrop_path: form.backdrop_path || null,
        trailer_youtube_id: form.trailer_youtube_id || null,
        genres: form.genres,
        notes: form.notes || null,
        tmdb_collection_id: form.tmdb_collection_id || null,
        tmdb_collection_name: form.tmdb_collection_name || null,
        acquired_at: new Date(form.acquired_at).toISOString(),
    }
    if (isEdit) return row
    return {
        ...row,
        tmdb_rating: form.tmdb_rating || null,
        cast_members: form.cast_members.length
            ? form.cast_members.map(({ _key, ...m }) => m)
            : null,
        tmdb_refreshed_at: now,
        tmdb_refresh_attempted_at: now,
    }
}

/**
 * Extracts the 4-digit release year from a Supabase date string (e.g. "2024-07-15" → 2024).
 * Returns null if the date is absent or unparseable.
 */
export function releaseYear(dateStr) {
    if (!dateStr) return null
    const year = parseInt(dateStr, 10)
    return Number.isFinite(year) ? year : null
}
