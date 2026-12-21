-- Movies Anywhere reconciliation: one remembered decision per export entry, keyed by Content ID.
-- Only 'match' and 'ignore' are stored; an entry with no candidate is matched again every run.
-- Deleting a movie cascades to its matches, so those entries are matched afresh.

create table public.ma_matches (
    content_id text primary key,
    ma_slug text,
    export_title text,
    export_year int,
    export_quality text,
    movie_id uuid references public.movies (id) on delete cascade,
    verdict text not null,
    method text not null,
    decided_at timestamptz not null default now(),
    constraint ma_matches_verdict_check check (
        (verdict = 'match' and movie_id is not null)
        or (verdict = 'ignore' and movie_id is null)
    ),
    constraint ma_matches_method_check check (method in ('link', 'tmdb', 'title', 'review'))
);

create index ma_matches_movie_id_idx on public.ma_matches (movie_id);

alter table public.ma_matches enable row level security;

-- Admin-only access; the reconciliation script writes with a secret key, which bypasses RLS.
create policy "Admin read"
    on public.ma_matches
    for select
    using ((select is_admin from public.profiles where id = auth.uid()));

create policy "Admin insert"
    on public.ma_matches
    for insert
    with check ((select is_admin from public.profiles where id = auth.uid()));

create policy "Admin update"
    on public.ma_matches
    for update
    using ((select is_admin from public.profiles where id = auth.uid()))
    with check ((select is_admin from public.profiles where id = auth.uid()));

create policy "Admin delete"
    on public.ma_matches
    for delete
    using ((select is_admin from public.profiles where id = auth.uid()));
