-- TMDB refresh: record why a run stopped, so a run that died before reaching any item is not
-- mistaken for a healthy run with nothing due (both would otherwise show checked = 0).
-- Null for a run that finished normally.

alter table public.tmdb_refresh_runs
    add column error text;
