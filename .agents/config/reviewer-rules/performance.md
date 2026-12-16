# Performance rules

- The whole catalog (~2,000 movies + `movie_services`) is fetched in one query at app start. New code
  should derive from the store, not issue per-movie or per-page Supabase queries.
- Admin writes update the store locally. A full refetch after a write is a finding.
- TMDB is called only during admin data entry. A TMDB call at page-render time is a finding (e.g.
  related movies are derived locally from `tmdb_collection_id`, per `_work/shipped/related-movies/discovery.md`).
- The grid uses infinite scroll; anything that renders the full list at once regresses it.
- Fuse.js index is built once from the store. Rebuilding it per keystroke or per filter change is a
  finding.
- Use the smallest TMDB image size for the slot: `w92` thumbnails, `w300` cards, `w500` detail poster,
  `w1280` backdrop.
- The service worker precaches the build; large new static assets grow every install.
