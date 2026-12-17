import { describe, it, expect } from 'vitest'
import { generateSlug, actorSlug, parseActorSlug, releaseYear, buildMovieRow } from '../movies'

describe('generateSlug', () => {
    it('joins a lowercased title and year with hyphens', () => {
        expect(generateSlug('Speak No Evil', 2024)).toBe('speak-no-evil-2024')
    })

    it('collapses punctuation and spaces into a single hyphen', () => {
        expect(generateSlug('Mission: Impossible', 2023)).toBe('mission-impossible-2023')
        expect(generateSlug('Fast & Furious', 2009)).toBe('fast-furious-2009')
    })

    it('never starts or ends with a hyphen', () => {
        expect(generateSlug('!Movie!', 2020)).toBe('movie-2020')
    })
})

describe('actorSlug', () => {
    it('leads with the TMDB person ID, followed by the name slug', () => {
        expect(actorSlug(1372369, 'Samara Weaving')).toBe('1372369-samara-weaving')
    })

    it('strips accents from the name rather than dropping the letters', () => {
        expect(actorSlug(8691, 'Zoë Saldaña')).toBe('8691-zoe-saldana')
    })

    it('collapses punctuation in the name into single hyphens', () => {
        expect(actorSlug(135651, 'Michael B. Jordan')).toBe('135651-michael-b-jordan')
    })

    it('converts letters that carry no separable accent instead of dropping them', () => {
        expect(actorSlug(7, 'Ørjan Łukasz')).toBe('7-orjan-lukasz')
    })

    it('is just the person ID when nothing of the name survives', () => {
        expect(actorSlug(5, null)).toBe('5')
        expect(actorSlug(7, '周杰倫')).toBe('7')
    })
})

describe('parseActorSlug', () => {
    it('reads the person ID from the front, whatever name follows it', () => {
        expect(parseActorSlug('1372369-sam-weaving')).toBe(1372369)
    })

    it('reads a bare person ID with no name part', () => {
        expect(parseActorSlug('1372369')).toBe(1372369)
    })

    it('finds no ID in an old headshot address', () => {
        expect(parseActorSlug('samara-weaving-abc123')).toBeNull()
    })

    it('reads an old address for a name starting with digits as an ID (accepted in the plan)', () => {
        expect(parseActorSlug('50-cent-abc123')).toBe(50)
    })
})

describe('releaseYear', () => {
    it('reads the year from a Supabase date string', () => {
        expect(releaseYear('2024-07-15')).toBe(2024)
    })

    it('is null when the date is missing or unparseable', () => {
        expect(releaseYear(null)).toBeNull()
        expect(releaseYear('not-a-date')).toBeNull()
    })
})

describe('buildMovieRow', () => {
    function makeForm() {
        return {
            tmdb_id: 8587,
            title: 'The Lion King',
            release_date: '1994-06-24',
            runtime_minutes: 89,
            mpaa_rating: 'G',
            disc_format: 'Blu-ray',
            tmdb_rating: 6.9,
            description: 'Family favorite.',
            trailer_youtube_id: '',
            poster_path: '/lion.jpg',
            backdrop_path: '',
            cast_members: [
                { id: 1, name: 'Matthew Broderick', character: 'Simba', profile_path: '/mb.jpg', _key: 3 },
                { id: 2, name: 'James Earl Jones', character: 'Mufasa', profile_path: '', _key: 4 },
            ],
            genres: ['Family', 'Animation'],
            search_keywords: [],
            notes: '',
            tmdb_collection_id: null,
            tmdb_collection_name: '',
            acquired_at: '2026-12-01T09:30',
        }
    }

    it('leaves cast, rating and refresh dates out of an edit, so a save never overwrites a refresh', () => {
        const row = buildMovieRow(makeForm(), { isEdit: true, now: '2026-12-16T12:00:00.000Z' })

        expect(row).not.toHaveProperty('cast_members')
        expect(row).not.toHaveProperty('tmdb_rating')
        expect(row).not.toHaveProperty('tmdb_refreshed_at')
        expect(row).not.toHaveProperty('tmdb_refresh_attempted_at')
        expect(row.description).toBe('Family favorite.')
    })

    it('counts adding a movie as a refresh: cast with person ids, rating and both refresh dates', () => {
        const row = buildMovieRow(makeForm(), { isEdit: false, now: '2026-12-16T12:00:00.000Z' })

        expect(row.cast_members).toEqual([
            { id: 1, name: 'Matthew Broderick', character: 'Simba', profile_path: '/mb.jpg' },
            { id: 2, name: 'James Earl Jones', character: 'Mufasa', profile_path: '' },
        ])
        expect(row.tmdb_rating).toBe(6.9)
        expect(row.tmdb_refreshed_at).toBe('2026-12-16T12:00:00.000Z')
        expect(row.tmdb_refresh_attempted_at).toBe('2026-12-16T12:00:00.000Z')
    })
})
