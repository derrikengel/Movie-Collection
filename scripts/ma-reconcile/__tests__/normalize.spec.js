import { describe, it, expect } from 'vitest'
import { normalizeTitle, slugFromUrl } from '../normalize.js'

describe('normalizeTitle', () => {
    it('ignores punctuation and dashes', () => {
        expect(normalizeTitle('Mission: Impossible – Fallout')).toBe(normalizeTitle('Mission Impossible Fallout'))
        expect(normalizeTitle('Mission Impossible Fallout')).not.toBe(normalizeTitle('Mission Impossible'))
    })

    it('drops a leading "the" but keeps one elsewhere in the title', () => {
        expect(normalizeTitle('The Dark Knight')).toBe(normalizeTitle('Dark Knight'))
        expect(normalizeTitle('Dark Knight')).not.toBe(normalizeTitle('Dark Knight Rises'))
        expect(normalizeTitle('Night at the Museum')).not.toBe(normalizeTitle('Night at Museum'))
    })

    it('ignores accents', () => {
        expect(normalizeTitle('Amélie')).toBe(normalizeTitle('Amelie'))
        expect(normalizeTitle('Amélie')).not.toBe(normalizeTitle('Amelia'))
    })

    it('drops edition words', () => {
        expect(normalizeTitle('Step Brothers (Unrated)')).toBe(normalizeTitle('Step Brothers'))
        expect(normalizeTitle('Aliens (Extended Edition)')).toBe(normalizeTitle('Aliens'))
        expect(normalizeTitle('Blade Runner: Director\'s Cut')).toBe(normalizeTitle('Blade Runner'))
        expect(normalizeTitle('Watchmen (Theatrical)')).toBe(normalizeTitle('Watchmen'))
        expect(normalizeTitle('Willow - Special Edition')).toBe(normalizeTitle('Willow'))
        expect(normalizeTitle('Step Brothers (Unrated)')).not.toBe(normalizeTitle('Brothers'))
    })

    it('drops a trailing year in brackets but keeps a number that is part of the title', () => {
        expect(normalizeTitle('Speak No Evil (2024)')).toBe(normalizeTitle('Speak No Evil'))
        expect(normalizeTitle('Dune [2021]')).toBe(normalizeTitle('Dune'))
        expect(normalizeTitle('Blade Runner 2049')).not.toBe(normalizeTitle('Blade Runner'))
        expect(normalizeTitle('1917')).not.toBe(normalizeTitle(''))
    })
})

describe('slugFromUrl', () => {
    it('reads the slug from a Movies Anywhere movie link', () => {
        expect(slugFromUrl('https://moviesanywhere.com/movie/now-you-see-me-2-2016')).toBe('now-you-see-me-2-2016')
        expect(slugFromUrl('https://moviesanywhere.com/movie/paper-moon-1973')).toBe('paper-moon-1973')
    })

    it('gives null for an empty or missing link, or one that is not a Movies Anywhere movie', () => {
        expect(slugFromUrl('')).toBeNull()
        expect(slugFromUrl(null)).toBeNull()
        expect(slugFromUrl(undefined)).toBeNull()
        expect(slugFromUrl('https://www.vudu.com/content/movies/details/Paper-Moon/12345')).toBeNull()
        expect(slugFromUrl('https://example.com/movie/paper-moon-1973')).toBeNull()
        expect(slugFromUrl('https://moviesanywhere.com/movie/')).toBeNull()
        expect(slugFromUrl('not a link')).toBeNull()
    })
})
