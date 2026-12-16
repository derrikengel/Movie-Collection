import { describe, it, expect } from 'vitest'
import { generateSlug, slugifyActor, releaseYear } from '../movies'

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

describe('slugifyActor', () => {
    it('is just the name slug when the actor has no TMDB photo', () => {
        expect(slugifyActor('Chris Evans', null)).toBe('chris-evans')
    })

    it('appends the photo path, without slash or extension, to tell same-named actors apart', () => {
        expect(slugifyActor('Chris Evans', '/abc123.jpg')).toBe('chris-evans-abc123')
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
