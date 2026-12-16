-- TMDB refresh: per-item refresh timestamps and the run log.
-- tmdb_refreshed_at: last successful refresh (shown on the edit page).
-- tmdb_refresh_attempted_at: last turn, success or failure (orders the queue, nulls first).

alter table public.movies
    add column tmdb_refreshed_at timestamptz,
    add column tmdb_refresh_attempted_at timestamptz;

alter table public.movie_requests
    add column tmdb_refreshed_at timestamptz,
    add column tmdb_refresh_attempted_at timestamptz;

create index movies_tmdb_refresh_queue_idx
    on public.movies (tmdb_refresh_attempted_at nulls first)
    where tmdb_id is not null;

create index movie_requests_tmdb_refresh_queue_idx
    on public.movie_requests (tmdb_refresh_attempted_at nulls first)
    where tmdb_id is not null;

create table public.tmdb_refresh_runs (
    id bigint generated always as identity primary key,
    started_at timestamptz not null default now(),
    finished_at timestamptz,
    checked int not null default 0,
    changed int not null default 0,
    failed int not null default 0,
    failures jsonb not null default '[]',
    stopped_early boolean not null default false,
    batch_capped boolean not null default false
);

alter table public.tmdb_refresh_runs enable row level security;

-- Admin-only read; no client write policies (the Edge Function writes with the service role).
create policy "Admin read"
    on public.tmdb_refresh_runs
    for select
    using ((select is_admin from public.profiles where id = auth.uid()));
