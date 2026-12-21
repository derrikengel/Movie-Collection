import { describe, it, expect, vi } from 'vitest'
import { matchEntries } from '../match.js'

function row(overrides) {
    return {
        contentId: 'content-1',
        title: 'Untitled',
        year: 2000,
        runtime: 100,
        quality: 'HD',
        url: '',
        slug: '',
        ...overrides,
    }
}

function movie(overrides) {
    return {
        id: 'movie-1',
        title: 'Untitled',
        year: 2000,
        runtime: 100,
        tmdbId: null,
        maUrl: null,
        maQuality: null,
        ...overrides,
    }
}

const noTmdb = async () => null

// The one result for a single export entry.
async function matchRow(entry, { movies, decisions = [], lookupTmdb = noTmdb }) {
    const [result] = await matchEntries({ rows: [entry], movies, decisions, lookupTmdb })
    return result
}

const fallout = movie({ id: 'fallout', title: 'Mission: Impossible – Fallout', year: 2018, runtime: 147 })

describe('matchEntries', () => {
    it('matches a stored Movies Anywhere link with the same slug, without calling TMDB', async () => {
        const inception = movie({
            id: 'inception',
            title: 'Inception',
            year: 2010,
            tmdbId: 27205,
            maUrl: 'https://moviesanywhere.com/movie/inception',
        })
        const entry = row({
            contentId: 'ma-inception',
            title: 'Inception',
            year: 2010,
            url: 'https://moviesanywhere.com/movie/inception',
            slug: 'inception',
        })
        const lookupTmdb = vi.fn(noTmdb)

        const result = await matchRow(entry, {
            movies: [movie({ id: 'other', title: 'Interstellar', year: 2014 }), inception],
            lookupTmdb,
        })

        expect(result).toMatchObject({ row: entry, outcome: 'matched', movieId: 'inception', method: 'link' })
        expect(lookupTmdb).not.toHaveBeenCalled()
    })

    it('matches a movie by TMDB identity when exactly one movie holds the TMDB id', async () => {
        const sinners = movie({ id: 'sinners', title: 'Sinners', year: 2025, runtime: null, tmdbId: 1233413 })
        const entry = row({ contentId: 'ma-sinners', title: 'Sinners', year: 2025, runtime: 137 })
        const lookupTmdb = async (title, year) => (
            title.toLowerCase() === 'sinners' && year === 2025 ? 1233413 : null
        )

        const result = await matchRow(entry, {
            movies: [movie({ id: 'other', title: 'Saints', year: 2025, tmdbId: 1 }), sinners],
            lookupTmdb,
        })

        expect(result).toMatchObject({ outcome: 'matched', movieId: 'sinners', method: 'tmdb' })
    })

    it('matches two editions of one movie to that movie', async () => {
        const stepBrothers = movie({ id: 'step-brothers', title: 'Step Brothers', year: 2008, tmdbId: 12133 })
        const theatrical = row({ contentId: 'ma-sb-4k', title: 'Step Brothers', year: 2008, quality: '4K' })
        const unrated = row({ contentId: 'ma-sb-unrated', title: 'Step Brothers (Unrated)', year: 2008 })
        // TMDB knows the film only by its plain title.
        const lookupTmdb = async (title) => (title.toLowerCase() === 'step brothers' ? 12133 : null)

        const results = await matchEntries({
            rows: [theatrical, unrated],
            movies: [stepBrothers],
            decisions: [],
            lookupTmdb,
        })

        expect(results).toHaveLength(2)
        expect(results[0]).toMatchObject({ row: theatrical, outcome: 'matched', movieId: 'step-brothers' })
        expect(results[1]).toMatchObject({ row: unrated, outcome: 'matched', movieId: 'step-brothers' })
    })

    it('matches a close title one year apart with runtimes within 5 minutes', async () => {
        const entry = row({ title: 'Mission Impossible Fallout', year: 2019, runtime: 152 })

        const result = await matchRow(entry, { movies: [fallout] })

        expect(result).toMatchObject({ outcome: 'matched', movieId: 'fallout', method: 'title' })
    })

    it('sends the same title two years apart to review, with the movie as a candidate', async () => {
        const entry = row({ title: 'Mission Impossible Fallout', year: 2020, runtime: 147 })

        const result = await matchRow(entry, { movies: [fallout] })

        expect(result).toMatchObject({ outcome: 'review', movieId: null })
        expect(result.candidates).toEqual([fallout])
    })

    it('sends a title match to review when the export has no runtime', async () => {
        const entry = row({ title: 'Mission Impossible Fallout', year: 2018, runtime: null })

        const result = await matchRow(entry, { movies: [fallout] })

        expect(result).toMatchObject({ outcome: 'review', movieId: null })
        expect(result.candidates).toEqual([fallout])
    })

    it('sends a title that fits two movies to review, with both as candidates', async () => {
        const disney = movie({ id: 'pinocchio-disney', title: 'Pinocchio', year: 2022, runtime: 105 })
        const delToro = movie({ id: 'pinocchio-del-toro', title: 'Pinocchio', year: 2022, runtime: 114 })
        const animated = movie({ id: 'pinocchio-1940', title: 'Pinocchio', year: 1940, runtime: 88 })
        const entry = row({ title: 'Pinocchio', year: 2022, runtime: 110 })

        const result = await matchRow(entry, { movies: [disney, animated, delToro] })

        expect(result).toMatchObject({ outcome: 'review', movieId: null })
        expect(result.candidates).toEqual([disney, delToro])
    })

    it('lists an entry that resembles no movie as not in the collection', async () => {
        const entry = row({ title: 'Paw Patrol: The Movie', year: 2021, runtime: 86 })
        const movies = [
            movie({ id: 'paw', title: 'Paws', year: 2021, runtime: 86 }),
            movie({ id: 'patrol', title: 'The Patrol', year: 2021, runtime: 86 }),
        ]

        const result = await matchRow(entry, { movies })

        expect(result).toMatchObject({ row: entry, outcome: 'none', movieId: null, candidates: [] })
    })

    it('matches the 1996 "101 Dalmatians" row and leaves the 1961 one not in the collection', async () => {
        const liveAction = movie({ id: 'dalmatians-1996', title: '101 Dalmatians', year: 1996, runtime: 103 })
        const animatedRow = row({ contentId: 'ma-1961', title: '101 Dalmatians', year: 1961, runtime: 79 })
        const liveActionRow = row({ contentId: 'ma-1996', title: '101 Dalmatians', year: 1996, runtime: 103 })
        // TMDB finds each film, but the collection's copy has no TMDB id, so TMDB can't settle either row.
        const lookupTmdb = async (title, year) => (year === 1961 ? 12230 : 11674)

        const [animatedResult, liveActionResult] = await matchEntries({
            rows: [animatedRow, liveActionRow],
            movies: [liveAction],
            decisions: [],
            lookupTmdb,
        })

        expect(animatedResult).toMatchObject({ outcome: 'none', movieId: null, candidates: [] })
        expect(liveActionResult).toMatchObject({ outcome: 'matched', movieId: 'dalmatians-1996', method: 'title' })
    })

    it('uses a remembered ignore without looking anything up', async () => {
        const liveAction = movie({ id: 'dalmatians-1996', title: '101 Dalmatians', year: 1996, runtime: 103 })
        const entry = row({ contentId: 'ma-1961', title: '101 Dalmatians', year: 1961, runtime: 79 })
        const decision = { content_id: 'ma-1961', movie_id: null, verdict: 'ignore', method: 'review' }
        const lookupTmdb = vi.fn(noTmdb)

        const result = await matchRow(entry, { movies: [liveAction], decisions: [decision], lookupTmdb })

        expect(result).toMatchObject({ row: entry, outcome: 'ignored', movieId: null, method: 'review' })
        expect(lookupTmdb).not.toHaveBeenCalled()
    })

    it('uses a remembered match even when another movie now holds the same link', async () => {
        const stepBrothers = movie({ id: 'step-brothers', title: 'Step Brothers', year: 2008 })
        const other = movie({ id: 'other', title: 'Other', maUrl: 'https://moviesanywhere.com/movie/step-brothers' })
        const entry = row({ contentId: 'ma-sb-unrated', title: 'Step Brothers (Unrated)', slug: 'step-brothers' })
        const decision = { content_id: 'ma-sb-unrated', movie_id: 'step-brothers', verdict: 'match', method: 'tmdb' }
        const lookupTmdb = vi.fn(noTmdb)

        const result = await matchRow(entry, { movies: [stepBrothers, other], decisions: [decision], lookupTmdb })

        expect(result).toMatchObject({ outcome: 'remembered', movieId: 'step-brothers', method: 'tmdb' })
        expect(lookupTmdb).not.toHaveBeenCalled()
    })

    it('sends an entry to review when its TMDB lookup fails, and carries on with the rest', async () => {
        const sinners = movie({ id: 'sinners', title: 'Sinners', year: 2025, tmdbId: 1233413 })
        const pawPatrol = row({ contentId: 'ma-paw', title: 'Paw Patrol: The Movie', year: 2021, runtime: 86 })
        const sinnersRow = row({ contentId: 'ma-sinners', title: 'Sinners', year: 2025 })
        const lookupTmdb = async (title) => {
            if (title.toLowerCase().includes('paw')) throw new Error('TMDB 503')
            return 1233413
        }

        const [pawResult, sinnersResult] = await matchEntries({
            rows: [pawPatrol, sinnersRow],
            movies: [sinners],
            decisions: [],
            lookupTmdb,
        })

        expect(pawResult).toMatchObject({ row: pawPatrol, outcome: 'review', movieId: null })
        expect(pawResult.lookupError).toBe('TMDB 503')
        expect(sinnersResult).toMatchObject({ outcome: 'matched', movieId: 'sinners', method: 'tmdb' })
        expect(sinnersResult.lookupError).toBeUndefined()
    })

    it('stops at the first lookup TMDB refuses outright, without looking up the rest', async () => {
        const lookupTmdb = vi.fn(async () => {
            throw Object.assign(new Error('TMDB refused the token (401)'), { stopRun: true })
        })
        const rows = [
            row({ contentId: 'ma-1', title: 'Paper Moon', year: 1973 }),
            row({ contentId: 'ma-2', title: 'Night Train', year: 2019 }),
        ]

        await expect(matchEntries({ rows, movies: [fallout], decisions: [], lookupTmdb }))
            .rejects.toThrow('TMDB refused the token (401)')
        expect(lookupTmdb).toHaveBeenCalledTimes(1)
    })
})
