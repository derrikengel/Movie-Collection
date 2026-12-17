-- TMDB refresh: run tmdb-refresh every hour and keep 90 days of run log.
-- The hourly call sends the project's secret key on the apikey header (not Authorization: the
-- platform would parse an sb_secret_ key there as a JWT and reject it). The key is read from the
-- vault at call time and is never stored here. Before applying, the owner creates it by hand:
--     select vault.create_secret('<sb_secret_... key>', 'tmdb_refresh_secret_key');
-- cron.schedule replaces a job with the same name, so re-running this is safe.

create extension if not exists pg_cron with schema pg_catalog;

select cron.schedule(
    'tmdb-refresh',
    '0 * * * *',
    $$
    select net.http_post(
        url := 'https://cfeopkbpotkyxhthgcfo.supabase.co/functions/v1/tmdb-refresh',
        headers := jsonb_build_object(
            'Content-Type', 'application/json',
            'apikey', (
                select decrypted_secret
                from vault.decrypted_secrets
                where name = 'tmdb_refresh_secret_key'
            )
        ),
        body := '{}'::jsonb,
        timeout_milliseconds := 60000
    );
    $$
);

select cron.schedule(
    'tmdb-refresh-runs-retention',
    '15 3 * * *',
    $$
    delete from public.tmdb_refresh_runs where started_at < now() - interval '90 days';
    $$
);
