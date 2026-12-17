import { assertEquals } from 'jsr:@std/assert@1'
import { evaluateRefresh } from './refresh.ts'

const now = '2026-12-17T09:00:00.000Z'

// Hand-written in the shape TMDB's /movie/{id}?append_to_response=credits returns (Ready or Not, 2019).
// Same cast as src/lib/__tests__/tmdb.spec.js, so both cast mappings are tested against one example.
const readyOrNot = {
    id: 567609,
    title: 'Ready or Not',
    vote_average: 7.08,
    credits: {
        cast: [
            { id: 1372369, name: 'Samara Weaving', character: 'Grace', profile_path: null,
                order: 0, credit_id: 'c0', popularity: 30.1 },
            { id: 1101349, name: 'Adam Brody', character: 'Daniel Le Domas', profile_path: '/brody.jpg',
                order: 1, credit_id: 'c1', popularity: 20.4 },
            { id: 1229431, name: 'Mark O\'Brien', character: 'Alex Le Domas', profile_path: '/obrien.jpg',
                order: 2, credit_id: 'c2', popularity: 9.2 },
            { id: 4, name: 'Henry Czerny', character: 'Tony Le Domas', profile_path: '/czerny.jpg',
                order: 3, credit_id: 'c3', popularity: 8 },
            { id: 5, name: 'Andie MacDowell', character: 'Becky Le Domas', profile_path: '/macdowell.jpg',
                order: 4, credit_id: 'c4', popularity: 7 },
            { id: 6, name: 'Melanie Scrofano', character: 'Emilie', profile_path: '/scrofano.jpg',
                order: 5, credit_id: 'c5', popularity: 6 },
            { id: 7, name: 'Kristian Bruun', character: 'Fitch Bradley', profile_path: '/bruun.jpg',
                order: 6, credit_id: 'c6', popularity: 5 },
            { id: 8, name: 'Nicky Guadagni', character: 'Aunt Helene', profile_path: '/guadagni.jpg',
                order: 7, credit_id: 'c7', popularity: 4 },
            { id: 9, name: 'Elyse Levesque', character: 'Charity', profile_path: '/levesque.jpg',
                order: 8, credit_id: 'c8', popularity: 3 },
            { id: 10, name: 'John Ralston', character: 'Stevens', profile_path: '/ralston.jpg',
                order: 9, credit_id: 'c9', popularity: 2 },
            { id: 11, name: 'Liam MacDonald', character: 'Georgie', profile_path: '/macdonald.jpg',
                order: 10, credit_id: 'c10', popularity: 1 },
            { id: 12, name: 'Ethan Tavares', character: 'Gerald', profile_path: '/tavares.jpg',
                order: 11, credit_id: 'c11', popularity: 0.5 },
        ],
    },
}

// The stored cast as it reads after a successful refresh of readyOrNot, written out by hand.
const storedCast = [
    { id: 1372369, name: 'Samara Weaving', character: 'Grace', profile_path: '' },
    { id: 1101349, name: 'Adam Brody', character: 'Daniel Le Domas', profile_path: '/brody.jpg' },
    { id: 1229431, name: 'Mark O\'Brien', character: 'Alex Le Domas', profile_path: '/obrien.jpg' },
    { id: 4, name: 'Henry Czerny', character: 'Tony Le Domas', profile_path: '/czerny.jpg' },
    { id: 5, name: 'Andie MacDowell', character: 'Becky Le Domas', profile_path: '/macdowell.jpg' },
    { id: 6, name: 'Melanie Scrofano', character: 'Emilie', profile_path: '/scrofano.jpg' },
    { id: 7, name: 'Kristian Bruun', character: 'Fitch Bradley', profile_path: '/bruun.jpg' },
    { id: 8, name: 'Nicky Guadagni', character: 'Aunt Helene', profile_path: '/guadagni.jpg' },
    { id: 9, name: 'Elyse Levesque', character: 'Charity', profile_path: '/levesque.jpg' },
    { id: 10, name: 'John Ralston', character: 'Stevens', profile_path: '/ralston.jpg' },
]

Deno.test('a changed TMDB rating is stored rounded to one decimal, with both timestamps set', () => {
    const result = evaluateRefresh(
        { cast_members: storedCast, tmdb_rating: 6.9 },
        { status: 200, body: readyOrNot },
        now,
    )

    assertEquals(result.outcome, 'changed')
    assertEquals(result.patch?.tmdb_rating, 7.1)
    assertEquals(result.patch?.tmdb_refreshed_at, now)
    assertEquals(result.patch?.tmdb_refresh_attempted_at, now)
})

Deno.test('a stored cast member missing from TMDB\'s top 10 is replaced by TMDB\'s cast, with person ids', () => {
    const castWithEmma = [
        ...storedCast.slice(0, 9),
        { id: 7056, name: 'Emma Thompson', character: 'Narrator', profile_path: '/thompson.jpg' },
    ]

    const result = evaluateRefresh(
        { cast_members: castWithEmma, tmdb_rating: 7.1 },
        { status: 200, body: readyOrNot },
        now,
    )

    assertEquals(result.outcome, 'changed')
    assertEquals(result.patch?.cast_members, storedCast)
})

Deno.test('an identical cast and rating is unchanged, but still counts as a successful refresh', () => {
    const result = evaluateRefresh(
        { cast_members: storedCast, tmdb_rating: 7.1 },
        { status: 200, body: readyOrNot },
        now,
    )

    assertEquals(result.outcome, 'unchanged')
    assertEquals(result.patch?.tmdb_refreshed_at, now)
    assertEquals(result.patch?.tmdb_refresh_attempted_at, now)
})

Deno.test('a TMDB error fails the item and only records that it had its turn', () => {
    const result = evaluateRefresh(
        { cast_members: storedCast, tmdb_rating: 7.1 },
        { status: 404, body: { success: false, status_code: 34 } },
        now,
    )

    assertEquals(result.outcome, 'failed')
    assertEquals(result.reason, 'TMDB 404')
    assertEquals(result.patch, { tmdb_refresh_attempted_at: now })
})

Deno.test('a TMDB server error fails the item the same way, naming the status', () => {
    const result = evaluateRefresh(
        { cast_members: storedCast, tmdb_rating: 7.1 },
        { status: 503, body: null },
        now,
    )

    assertEquals(result.outcome, 'failed')
    assertEquals(result.reason, 'TMDB 503')
    assertEquals(result.patch, { tmdb_refresh_attempted_at: now })
})

Deno.test('a successful TMDB reply with no body fails the item instead of throwing', () => {
    const result = evaluateRefresh(
        { cast_members: storedCast, tmdb_rating: 7.1 },
        { status: 200, body: null },
        now,
    )

    assertEquals(result.outcome, 'failed')
    assertEquals(result.reason, 'unexpected response')
    assertEquals(result.patch, { tmdb_refresh_attempted_at: now })
})

Deno.test('a TMDB reply without a numeric rating fails the item instead of throwing', () => {
    const { vote_average: _, ...noRating } = readyOrNot

    const result = evaluateRefresh(
        { cast_members: storedCast, tmdb_rating: 7.1 },
        { status: 200, body: noRating },
        now,
    )

    assertEquals(result.outcome, 'failed')
    assertEquals(result.reason, 'unexpected response')
    assertEquals(result.patch, { tmdb_refresh_attempted_at: now })
})

Deno.test('a TMDB reply without credits does not confirm an empty cast, so the item fails', () => {
    const result = evaluateRefresh(
        { cast_members: null, tmdb_rating: 8.2 },
        { status: 200, body: { id: 823219, title: 'Flow', vote_average: 8.2 } },
        now,
    )

    assertEquals(result.outcome, 'failed')
    assertEquals(result.reason, 'unexpected response')
    assertEquals(result.patch, { tmdb_refresh_attempted_at: now })
})

Deno.test('the same cast in a different billing order counts as changed', () => {
    const reordered = [storedCast[1], storedCast[0], ...storedCast.slice(2)]

    const result = evaluateRefresh(
        { cast_members: reordered, tmdb_rating: 7.1 },
        { status: 200, body: readyOrNot },
        now,
    )

    assertEquals(result.outcome, 'changed')
    assertEquals(result.patch?.cast_members, storedCast)
})

Deno.test('a changed character name alone counts as changed', () => {
    const renamed = [{ ...storedCast[0], character: 'Grace Le Domas' }, ...storedCast.slice(1)]

    const result = evaluateRefresh(
        { cast_members: renamed, tmdb_rating: 7.1 },
        { status: 200, body: readyOrNot },
        now,
    )

    assertEquals(result.outcome, 'changed')
    assertEquals(result.patch?.cast_members, storedCast)
})

Deno.test('an empty TMDB cast never wipes a stored cast: the item fails and keeps its cast and rating', () => {
    const result = evaluateRefresh(
        { cast_members: storedCast, tmdb_rating: 7.1 },
        { status: 200, body: { ...readyOrNot, vote_average: 5.2, credits: { cast: [] } } },
        now,
    )

    assertEquals(result.outcome, 'failed')
    assertEquals(result.reason, 'empty cast')
    assertEquals(result.patch, { tmdb_refresh_attempted_at: now })
})

Deno.test('a movie with no cast on TMDB or stored (Flow) refreshes successfully and keeps no cast', () => {
    const flow = { id: 823219, title: 'Flow', vote_average: 8.2, credits: { cast: [] } }

    const result = evaluateRefresh(
        { cast_members: null, tmdb_rating: 8.2 },
        { status: 200, body: flow },
        now,
    )

    assertEquals(result.outcome, 'unchanged')
    assertEquals(result.patch?.cast_members, null)
    assertEquals(result.patch?.tmdb_refreshed_at, now)
})

Deno.test('a rate-limited item is left untouched so it keeps its place in the queue', () => {
    const result = evaluateRefresh(
        { cast_members: storedCast, tmdb_rating: 7.1 },
        { status: 429, body: { success: false, status_code: 25 } },
        now,
    )

    assertEquals(result.outcome, 'rate-limited')
    assertEquals(result.patch, undefined)
})

Deno.test('TMDB refusing the token (401) stops the run and leaves the item untouched', () => {
    const result = evaluateRefresh(
        { cast_members: storedCast, tmdb_rating: 7.1 },
        { status: 401, body: { success: false, status_code: 7 } },
        now,
    )

    assertEquals(result.outcome, 'unauthorized')
    assertEquals(result.patch, undefined)
    assertEquals(result.reason, 'TMDB 401')
})

Deno.test('TMDB forbidding the request (403) stops the run the same way', () => {
    const result = evaluateRefresh(
        { cast_members: storedCast, tmdb_rating: 7.1 },
        { status: 403, body: null },
        now,
    )

    assertEquals(result.outcome, 'unauthorized')
    assertEquals(result.patch, undefined)
    assertEquals(result.reason, 'TMDB 403')
})
