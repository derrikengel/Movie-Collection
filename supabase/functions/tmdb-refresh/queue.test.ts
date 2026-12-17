import { assertEquals, assertThrows } from 'jsr:@std/assert@1'
import { batchSizeFor, pickBatch } from './queue.ts'

const now = '2026-12-17T09:00:00.000Z'
// Worked by hand from `now`.
const twoDaysAgo = '2026-12-15T09:00:00.000Z'
const twentyNineDaysAgo = '2026-11-18T09:00:00.000Z'
const thirtyFiveDaysAgo = '2026-11-12T09:00:00.000Z'
const fortyDaysAgo = '2026-11-07T09:00:00.000Z'

const picked = (batch: { kind: string, title: string }[]) =>
    batch.map((item) => `${item.kind}: ${item.title}`)

Deno.test('batch size spreads the eligible items over a month of hourly runs, capped at 50', () => {
    assertEquals(batchSizeFor(2066), { size: 3, capped: false })
    assertEquals(batchSizeFor(2266), { size: 4, capped: false })
    assertEquals(batchSizeFor(5000), { size: 7, capped: false })
    assertEquals(batchSizeFor(10), { size: 1, capped: false })
    assertEquals(batchSizeFor(40000), { size: 50, capped: true })
})

Deno.test('batch size steps up just past each multiple of 720, and caps just past 36,000', () => {
    assertEquals(batchSizeFor(0), { size: 1, capped: false })
    assertEquals(batchSizeFor(720), { size: 1, capped: false })
    assertEquals(batchSizeFor(721), { size: 2, capped: false })
    assertEquals(batchSizeFor(36000), { size: 50, capped: false })
    assertEquals(batchSizeFor(36001), { size: 50, capped: true })
})

Deno.test('a count that is not a number is refused rather than giving an empty batch', () => {
    assertThrows(() => batchSizeFor(NaN))
})

Deno.test('due items go longest-waiting first', () => {
    const movies = [
        { id: 'm1', tmdb_id: 101, title: 'Movie A', tmdb_refresh_attempted_at: thirtyFiveDaysAgo },
        { id: 'm2', tmdb_id: 102, title: 'Movie B', tmdb_refresh_attempted_at: twoDaysAgo },
        { id: 'm3', tmdb_id: 103, title: 'Movie C', tmdb_refresh_attempted_at: fortyDaysAgo },
    ]

    assertEquals(picked(pickBatch(movies, [], 2, now)), ['movie: Movie C', 'movie: Movie A'])
})

Deno.test('items attempted within the last 30 days are not due, even when the batch has room', () => {
    const movies = [
        { id: 'm1', tmdb_id: 101, title: 'Movie A', tmdb_refresh_attempted_at: twentyNineDaysAgo },
        { id: 'm2', tmdb_id: 102, title: 'Movie B', tmdb_refresh_attempted_at: twoDaysAgo },
    ]

    assertEquals(picked(pickBatch(movies, [], 5, now)), [])
})

Deno.test('a never-attempted request goes before a movie that has waited 40 days', () => {
    const movies = [{ id: 'm1', tmdb_id: 101, title: 'Movie C', tmdb_refresh_attempted_at: fortyDaysAgo }]
    const requests = [{ id: 'm1', tmdb_id: 201, title: 'Request R', tmdb_refresh_attempted_at: null }]

    assertEquals(picked(pickBatch(movies, requests, 1, now)), ['request: Request R'])
})

Deno.test('a movie with no TMDB ID (It, 1990) is never picked, even when never attempted', () => {
    const movies = [
        { id: 'm1', tmdb_id: null, title: 'It', tmdb_refresh_attempted_at: null },
        { id: 'm2', tmdb_id: 103, title: 'Movie C', tmdb_refresh_attempted_at: fortyDaysAgo },
    ]

    assertEquals(picked(pickBatch(movies, [], 5, now)), ['movie: Movie C'])
})

Deno.test('items that have waited equally go movies first, then by id', () => {
    const movies = [
        { id: 'm7', tmdb_id: 107, title: 'Movie G', tmdb_refresh_attempted_at: null },
        { id: 'm3', tmdb_id: 103, title: 'Movie C', tmdb_refresh_attempted_at: null },
    ]
    const requests = [{ id: 'm1', tmdb_id: 201, title: 'Request R', tmdb_refresh_attempted_at: null }]

    assertEquals(
        picked(pickBatch(movies, requests, 3, now)),
        ['movie: Movie C', 'movie: Movie G', 'request: Request R'],
    )
})

Deno.test('an item attempted exactly 30 days ago is due', () => {
    const thirtyDaysAgo = '2026-11-17T09:00:00.000Z'
    const movies = [{ id: 'm1', tmdb_id: 101, title: 'Movie A', tmdb_refresh_attempted_at: thirtyDaysAgo }]

    assertEquals(picked(pickBatch(movies, [], 5, now)), ['movie: Movie A'])
})

Deno.test('a request attempted 29 days ago is not due', () => {
    const requests = [
        { id: 'm1', tmdb_id: 201, title: 'Request R', tmdb_refresh_attempted_at: twentyNineDaysAgo },
    ]

    assertEquals(picked(pickBatch([], requests, 5, now)), [])
})

Deno.test('timestamps in the database format (microseconds, +00:00 offset) are read correctly', () => {
    // 35 and 29 days before `now`, as PostgREST returns timestamptz.
    const due = '2026-11-12T09:00:00.123456+00:00'
    const notDue = '2026-11-18T09:00:00.123456+00:00'
    const movies = [
        { id: 'm1', tmdb_id: 101, title: 'Movie A', tmdb_refresh_attempted_at: due },
        { id: 'm2', tmdb_id: 102, title: 'Movie B', tmdb_refresh_attempted_at: notDue },
    ]

    assertEquals(picked(pickBatch(movies, [], 5, now)), ['movie: Movie A'])
})

Deno.test('a run time that cannot be read is refused rather than giving an empty batch', () => {
    const movies = [{ id: 'm1', tmdb_id: 101, title: 'Movie A', tmdb_refresh_attempted_at: null }]

    assertThrows(() => pickBatch(movies, [], 5, 'not a date'))
})

Deno.test('equally-waiting items with uuid ids are ordered by id, whatever order they arrive in', () => {
    const movies = [
        { id: 'f3b1c2d4-0000-4000-8000-000000000002', tmdb_id: 102, title: 'Movie B',
            tmdb_refresh_attempted_at: null },
        { id: '0a9e8d7c-0000-4000-8000-000000000001', tmdb_id: 101, title: 'Movie A',
            tmdb_refresh_attempted_at: null },
    ]

    assertEquals(picked(pickBatch(movies, [], 2, now)), ['movie: Movie A', 'movie: Movie B'])
})
