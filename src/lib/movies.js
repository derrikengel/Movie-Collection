export function slugifyName(name) {
    return (name ?? '').toLowerCase().replace(/\s+/g, '-')
}

/**
 * Actor identity has no stable ID in the schema (cast_members stores only name +
 * profile_path), so profile_path is the primary key and name is the fallback for
 * actors with no TMDB photo. See _work/shipped/actor-filmography/discovery.md.
 */
export function slugifyActor(name, profilePath) {
    const nameSlug = slugifyName(name)
    if (!profilePath) return nameSlug
    const fragment = profilePath.replace(/^\//, '').replace(/\.[a-z0-9]+$/i, '')
    return `${nameSlug}-${fragment}`
}

export function generateSlug(title, year) {
    return `${title}-${year}`
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-+|-+$/g, '')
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
