const isTmdbPath = (path) => !path.startsWith('http://') && !path.startsWith('https://')
export const posterUrl = (path, size = 'w500') => isTmdbPath(path) ? `https://image.tmdb.org/t/p/${size}${path}` : path
export const backdropUrl = (path, size = 'w1280') => isTmdbPath(path) ? `https://image.tmdb.org/t/p/${size}${path}` : path
export const profileUrl = (path, size = 'w154') => path && isTmdbPath(path) ? `https://image.tmdb.org/t/p/${size}${path}` : path

// TMDB credits → stored cast entries: top 10 in billing order, keyed by TMDB person id.
// Mirrored in supabase/functions/tmdb-refresh/refresh.ts; keep the two in step.
export const toCastMembers = (credits) => (credits?.cast ?? []).slice(0, 10).map(
    ({ id, name, character, profile_path }) => ({ id, name, character, profile_path: profile_path ?? '' })
)
