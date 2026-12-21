// Supabase access for the reconcile tool, with the secret key in SUPABASE_SECRET_KEY. That key
// bypasses RLS, so this module reads movies and writes nothing but ma_matches.

import { createClient } from '@supabase/supabase-js'

const PAGE = 1000

let client

function supabase() {
    if (!client) {
        client = createClient(process.env.VITE_SUPABASE_URL, process.env.SUPABASE_SECRET_KEY, {
            auth: { persistSession: false, autoRefreshToken: false },
        })
    }
    return client
}

// PostgREST returns at most 1,000 rows a request, so read in pages.
async function readAll(buildQuery, what) {
    const rows = []
    for (let from = 0; ; from += PAGE) {
        const { data, error } = await buildQuery().range(from, from + PAGE - 1)
        if (error) throw new Error(`Reading ${what} failed: ${error.message}`)
        rows.push(...data)
        if (data.length < PAGE) return rows
    }
}

function yearOf(date) {
    return date ? Number(date.slice(0, 4)) : null
}

// Movies as the matcher and issue finder take them, with their Movies Anywhere watch option, if any.
export async function readMovies() {
    const rows = await readAll(() => supabase()
        .from('movies')
        .select('id, title, slug, release_date, runtime_minutes, tmdb_id, '
            + 'movie_services(service, quality, url)')
        .eq('movie_services.service', 'movies_anywhere')
        .order('id'), 'movies')
    return rows.map((movie) => {
        const [service] = movie.movie_services ?? []
        return {
            id: movie.id,
            title: movie.title,
            slug: movie.slug,
            year: yearOf(movie.release_date),
            runtime: movie.runtime_minutes,
            tmdbId: movie.tmdb_id,
            maUrl: service?.url || null,
            maQuality: service?.quality || null,
        }
    })
}

export async function readDecisions() {
    return readAll(() => supabase().from('ma_matches').select('*').order('content_id'), 'ma_matches')
}

// `decisions` are ma_matches rows. An entry decided again replaces its earlier decision.
export async function saveDecisions(decisions) {
    for (let i = 0; i < decisions.length; i += PAGE) {
        const { error } = await supabase()
            .from('ma_matches')
            .upsert(decisions.slice(i, i + PAGE), { onConflict: 'content_id' })
        if (error) throw new Error(`Saving to ma_matches failed: ${error.message}`)
    }
}
