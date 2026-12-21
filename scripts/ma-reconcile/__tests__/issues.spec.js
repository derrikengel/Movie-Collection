import { describe, it, expect } from 'vitest'
import { findIssues } from '../issues.js'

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
        slug: 'untitled-2000',
        title: 'Untitled',
        year: 2000,
        tmdbId: null,
        maUrl: null,
        maQuality: null,
        ...overrides,
    }
}

// A `matchEntries` result for an export entry matched to a movie.
function matched(entry, movieId) {
    return { row: entry, outcome: 'matched', movieId, method: 'tmdb', candidates: [] }
}

describe('findIssues', () => {
    it('lists a matched movie with no Movies Anywhere entry as Add to Movies Anywhere', () => {
        const topGun = movie({
            id: 'top-gun',
            slug: 'top-gun-maverick-2022',
            title: 'Top Gun: Maverick',
            year: 2022,
        })
        const entry = row({
            contentId: 'a1b2',
            title: 'Top Gun: Maverick',
            year: 2022,
            quality: '4K',
            url: 'https://moviesanywhere.com/movie/top-gun-maverick',
            slug: 'top-gun-maverick',
        })

        const issues = findIssues({ results: [matched(entry, 'top-gun')], movies: [topGun] })

        expect(issues).toEqual([{
            kind: 'Add to Movies Anywhere',
            key: 'Add to Movies Anywhere|top-gun',
            movieId: 'top-gun',
            slug: 'top-gun-maverick-2022',
            title: 'Top Gun: Maverick',
            year: 2022,
            collectionQuality: null,
            maQuality: '4K',
            maUrl: 'https://moviesanywhere.com/movie/top-gun-maverick',
            contentId: 'a1b2',
            storedEntry: null,
        }])
    })

    it('lists nothing for a movie on both in the same quality with a stored link', () => {
        const link = 'https://moviesanywhere.com/movie/barbie'
        const barbie = movie({ id: 'barbie', title: 'Barbie', year: 2023, maUrl: link, maQuality: '4K' })
        const entry = row({ title: 'Barbie', year: 2023, quality: '4K', url: link, slug: 'barbie' })

        expect(findIssues({ results: [matched(entry, 'barbie')], movies: [barbie] })).toEqual([])
    })

    it('lists a movie on Movies Anywhere with no matching entry as Possibly removed, with its stored link', () => {
        const knivesOut = movie({
            id: 'knives-out',
            slug: 'knives-out-2019',
            title: 'Knives Out',
            year: 2019,
            maUrl: 'https://moviesanywhere.com/movie/knives-out',
            maQuality: 'HD',
        })
        const fallout = movie({
            id: 'fallout',
            slug: 'mission-impossible-fallout-2018',
            title: 'Mission: Impossible – Fallout',
            year: 2018,
            maQuality: '4K',
        })
        const neverOnMa = movie({ id: 'paddington', title: 'Paddington', year: 2014 })

        const issues = findIssues({ results: [], movies: [knivesOut, fallout, neverOnMa] })

        expect(issues).toEqual([
            {
                kind: 'Possibly removed',
                key: 'Possibly removed|knives-out',
                movieId: 'knives-out',
                slug: 'knives-out-2019',
                title: 'Knives Out',
                year: 2019,
                collectionQuality: 'HD',
                maQuality: null,
                maUrl: 'https://moviesanywhere.com/movie/knives-out',
                contentId: null,
                storedEntry: 'link',
            },
            {
                kind: 'Possibly removed',
                key: 'Possibly removed|fallout',
                movieId: 'fallout',
                slug: 'mission-impossible-fallout-2018',
                title: 'Mission: Impossible – Fallout',
                year: 2018,
                collectionQuality: '4K',
                maQuality: null,
                maUrl: null,
                contentId: null,
                storedEntry: 'quality only',
            },
        ])
    })

    it('lists a movie on both whose stored quality differs from the export as Quality changed', () => {
        const link = 'https://moviesanywhere.com/movie/dune'
        const dune = movie({
            id: 'dune',
            slug: 'dune-2021',
            title: 'Dune',
            year: 2021,
            maUrl: link,
            maQuality: 'HD',
        })
        const entry = row({
            contentId: 'c-dune',
            title: 'Dune',
            year: 2021,
            quality: '4K',
            url: link,
            slug: 'dune',
        })

        const issues = findIssues({ results: [matched(entry, 'dune')], movies: [dune] })

        expect(issues).toEqual([{
            kind: 'Quality changed',
            key: 'Quality changed|dune',
            movieId: 'dune',
            slug: 'dune-2021',
            title: 'Dune',
            year: 2021,
            collectionQuality: 'HD',
            maQuality: '4K',
            maUrl: link,
            contentId: 'c-dune',
            storedEntry: 'link',
        }])
    })

    it('lists a movie on both with no stored link as Missing link, offering the export link', () => {
        const inception = movie({
            id: 'inception',
            slug: 'inception-2010',
            title: 'Inception',
            year: 2010,
            maQuality: 'HD',
        })
        const entry = row({
            contentId: 'c-inception',
            title: 'Inception',
            year: 2010,
            quality: 'HD',
            url: 'https://moviesanywhere.com/movie/inception',
            slug: 'inception',
        })

        const issues = findIssues({ results: [matched(entry, 'inception')], movies: [inception] })

        expect(issues).toEqual([{
            kind: 'Missing link',
            key: 'Missing link|inception',
            movieId: 'inception',
            slug: 'inception-2010',
            title: 'Inception',
            year: 2010,
            collectionQuality: 'HD',
            maQuality: 'HD',
            maUrl: 'https://moviesanywhere.com/movie/inception',
            contentId: 'c-inception',
            storedEntry: 'quality only',
        }])
    })

    describe('a movie with several editions', () => {
        const link = 'https://moviesanywhere.com/movie/step-brothers'
        const stepBrothers = movie({
            id: 'step-brothers',
            slug: 'step-brothers-2008',
            title: 'Step Brothers',
            year: 2008,
            maUrl: link,
            maQuality: '4K',
        })
        const unrated = row({
            contentId: 'c-unrated',
            title: 'Step Brothers (Unrated)',
            year: 2008,
            quality: 'HD',
            url: 'https://moviesanywhere.com/movie/step-brothers-unrated',
            slug: 'step-brothers-unrated',
        })
        const theatrical = row({
            contentId: 'c-theatrical',
            title: 'Step Brothers',
            year: 2008,
            quality: '4K',
            url: link,
            slug: 'step-brothers',
        })

        it('lists nothing when its best edition has the stored quality', () => {
            const results = [matched(unrated, 'step-brothers'), matched(theatrical, 'step-brothers')]

            expect(findIssues({ results, movies: [stepBrothers] })).toEqual([])
        })

        it('lists Quality changed, not Possibly removed, when only a lower edition is left', () => {
            const issues = findIssues({ results: [matched(unrated, 'step-brothers')], movies: [stepBrothers] })

            expect(issues).toEqual([{
                kind: 'Quality changed',
                key: 'Quality changed|step-brothers',
                movieId: 'step-brothers',
                slug: 'step-brothers-2008',
                title: 'Step Brothers',
                year: 2008,
                collectionQuality: '4K',
                maQuality: 'HD',
                maUrl: 'https://moviesanywhere.com/movie/step-brothers-unrated',
                contentId: 'c-unrated',
                storedEntry: 'link',
            }])
        })
    })

    it('lists an entry that matches no movie as Not in the collection, keyed by its Content ID', () => {
        const pawPatrol = row({
            contentId: 'c-paw',
            title: 'Paw Patrol: The Movie',
            year: 2021,
            quality: 'HD',
            url: 'https://moviesanywhere.com/movie/paw-patrol-the-movie',
            slug: 'paw-patrol-the-movie',
        })
        const result = { row: pawPatrol, outcome: 'none', movieId: null, method: null, candidates: [] }

        expect(findIssues({ results: [result], movies: [] })).toEqual([{
            kind: 'Not in the collection',
            key: 'Not in the collection|c-paw',
            movieId: null,
            slug: null,
            title: 'Paw Patrol: The Movie',
            year: 2021,
            collectionQuality: null,
            maQuality: 'HD',
            maUrl: 'https://moviesanywhere.com/movie/paw-patrol-the-movie',
            contentId: 'c-paw',
            storedEntry: null,
        }])
    })

    it('lists nothing for an entry the admin chose to ignore', () => {
        const petsUnited = row({ contentId: 'c-pets', title: 'Pets United', year: 2020 })
        const result = { row: petsUnited, outcome: 'ignored', movieId: null, method: 'review', candidates: [] }

        expect(findIssues({ results: [result], movies: [] })).toEqual([])
    })

    it('lists an entry left in review as Awaiting review, keyed by its Content ID', () => {
        const dalmatians = row({
            contentId: 'c-101',
            title: '101 Dalmatians',
            year: 1961,
            quality: 'HD',
            url: 'https://moviesanywhere.com/movie/101-dalmatians-1961',
            slug: '101-dalmatians-1961',
        })
        const candidate = movie({ id: 'dalmatians-1996', title: '101 Dalmatians', year: 1996 })
        const result = {
            row: dalmatians,
            outcome: 'review',
            movieId: null,
            method: null,
            candidates: [candidate],
        }

        expect(findIssues({ results: [result], movies: [candidate] })).toEqual([{
            kind: 'Awaiting review',
            key: 'Awaiting review|c-101',
            movieId: null,
            slug: null,
            title: '101 Dalmatians',
            year: 1961,
            collectionQuality: null,
            maQuality: 'HD',
            maUrl: 'https://moviesanywhere.com/movie/101-dalmatians-1961',
            contentId: 'c-101',
            storedEntry: null,
        }])
    })
})
