import { describe, it, expect } from 'vitest'
import { toCastMembers } from '../tmdb'

// Hand-written in the shape TMDB's /movie/{id}/credits returns (Ready or Not, 2019).
const credits = {
    id: 567609,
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
}

describe('toCastMembers', () => {
    it('keeps the first 10 cast entries in TMDB\'s order', () => {
        const cast = toCastMembers(credits)

        expect(cast).toHaveLength(10)
        expect(cast.map(c => c.name)).toEqual([
            'Samara Weaving',
            'Adam Brody',
            'Mark O\'Brien',
            'Henry Czerny',
            'Andie MacDowell',
            'Melanie Scrofano',
            'Kristian Bruun',
            'Nicky Guadagni',
            'Elyse Levesque',
            'John Ralston',
        ])
    })

    it('carries the TMDB person id, name, character and headshot, and nothing else', () => {
        const cast = toCastMembers(credits)

        expect(cast[0]).toEqual({
            id: 1372369,
            name: 'Samara Weaving',
            character: 'Grace',
            profile_path: '',
        })
        expect(cast[1]).toEqual({
            id: 1101349,
            name: 'Adam Brody',
            character: 'Daniel Le Domas',
            profile_path: '/brody.jpg',
        })
    })

    it('returns an empty list when TMDB sends no cast', () => {
        expect(toCastMembers({ id: 567609 })).toEqual([])
        expect(toCastMembers(undefined)).toEqual([])
    })
})
