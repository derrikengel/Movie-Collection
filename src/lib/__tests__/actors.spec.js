import { describe, it, expect } from 'vitest'
import { canonicalActorSlug, resolveActor } from '../actors'

describe('resolveActor', () => {
    it('groups credits by person ID even when the headshots differ', () => {
        const movies = [
            {
                title: 'Borderline',
                cast_members: [
                    { id: 1372369, name: 'Samara Weaving', character: 'Sofia', profile_path: '/a.jpg' },
                ],
            },
            {
                title: 'Ready or Not',
                cast_members: [
                    { id: 1234, name: 'Adam Brody', character: 'Daniel', profile_path: '/x.jpg' },
                    { id: 1372369, name: 'Samara Weaving', character: 'Grace', profile_path: '/b.jpg' },
                ],
            },
        ]

        const actor = resolveActor(movies, 1372369)

        expect(actor.movies.map(movie => movie.title)).toEqual(['Borderline', 'Ready or Not'])
        expect(actor.movies.map(movie => movie._billing_rank)).toEqual([0, 1])
    })

    it('keeps two people who share a name apart', () => {
        const movies = [
            {
                title: 'Movie A',
                cast_members: [
                    { id: 16828, name: 'Chris Evans', character: 'Steve', profile_path: '/c.jpg' },
                ],
            },
            {
                title: 'Movie B',
                cast_members: [{ id: 1234567, name: 'Chris Evans', character: 'Host', profile_path: '' }],
            },
        ]

        const actor = resolveActor(movies, 16828)

        expect(actor.movies.map(movie => movie.title)).toEqual(['Movie A'])
    })

    it('takes the name and headshot from the most recently refreshed movie', () => {
        const movies = [
            {
                title: 'Never Refreshed',
                tmdb_refreshed_at: null,
                cast_members: [
                    { id: 1372369, name: 'Sam Weaving', character: 'Extra', profile_path: '/old.jpg' },
                ],
            },
            {
                title: 'Ready or Not',
                tmdb_refreshed_at: '2026-12-10T09:00:00+00:00',
                cast_members: [
                    { id: 1372369, name: 'Samara Weaving', character: 'Grace', profile_path: '/b.jpg' },
                ],
            },
            {
                title: 'Borderline',
                tmdb_refreshed_at: '2026-11-02T09:00:00+00:00',
                cast_members: [
                    { id: 1372369, name: 'Samara A. Weaving', character: 'Sofia', profile_path: '/a.jpg' },
                ],
            },
        ]

        const actor = resolveActor(movies, 1372369)

        expect(actor.id).toBe(1372369)
        expect(actor.name).toBe('Samara Weaving')
        expect(actor.profilePath).toBe('/b.jpg')
    })

    it('keeps a refreshed movie\'s name over a never-refreshed movie listed after it', () => {
        const movies = [
            {
                title: 'Ready or Not',
                tmdb_refreshed_at: '2026-12-10T09:00:00+00:00',
                cast_members: [
                    { id: 1372369, name: 'Samara Weaving', character: 'Grace', profile_path: '/b.jpg' },
                ],
            },
            {
                title: 'Never Refreshed',
                tmdb_refreshed_at: null,
                cast_members: [
                    { id: 1372369, name: 'Sam Weaving', character: 'Extra', profile_path: '/old.jpg' },
                ],
            },
        ]

        const actor = resolveActor(movies, 1372369)

        expect(actor.name).toBe('Samara Weaving')
        expect(actor.profilePath).toBe('/b.jpg')
    })

    it('treats an unreadable refresh date as never refreshed', () => {
        const movies = [
            {
                title: 'Garbled Date',
                tmdb_refreshed_at: 'not a date',
                cast_members: [
                    { id: 1372369, name: 'Sam Weaving', character: 'Extra', profile_path: '/old.jpg' },
                ],
            },
            {
                title: 'Ready or Not',
                tmdb_refreshed_at: '2026-12-10T09:00:00+00:00',
                cast_members: [
                    { id: 1372369, name: 'Samara Weaving', character: 'Grace', profile_path: '/b.jpg' },
                ],
            },
        ]

        const actor = resolveActor(movies, 1372369)

        expect(actor.name).toBe('Samara Weaving')
        expect(actor.profilePath).toBe('/b.jpg')
    })

    it('finds no one for an ID with no credits', () => {
        const movies = [
            {
                title: 'Borderline',
                cast_members: [
                    { id: 1372369, name: 'Samara Weaving', character: 'Sofia', profile_path: '/a.jpg' },
                ],
            },
            { title: 'It', cast_members: [{ name: 'Tim Curry', character: 'Pennywise', profile_path: '' }] },
        ]

        expect(resolveActor(movies, 9999999)).toBeNull()
    })
})

describe('canonicalActorSlug', () => {
    const movies = [
        {
            title: 'Borderline',
            tmdb_refreshed_at: '2026-11-02T00:00:00Z',
            cast_members: [{ id: 1372369, name: 'Sam Weaving', character: 'Sofia', profile_path: '/a.jpg' }],
        },
        {
            title: 'Ready or Not',
            tmdb_refreshed_at: '2026-12-10T00:00:00Z',
            cast_members: [{ id: 1372369, name: 'Samara Weaving', character: 'Grace', profile_path: '/b.jpg' }],
        },
    ]

    it('gives the address with the name from the most recently refreshed credit', () => {
        expect(canonicalActorSlug(movies, '1372369-sam-weaving')).toBe('1372369-samara-weaving')
    })

    it('gives the same address back when it is already current', () => {
        expect(canonicalActorSlug(movies, '1372369-samara-weaving')).toBe('1372369-samara-weaving')
    })

    it('fills in the name for a bare-ID address', () => {
        expect(canonicalActorSlug(movies, '1372369')).toBe('1372369-samara-weaving')
    })

    it('finds nothing for an old headshot address or an ID with no credits', () => {
        expect(canonicalActorSlug(movies, 'samara-weaving-abc123')).toBeNull()
        expect(canonicalActorSlug(movies, '9999999-nobody')).toBeNull()
    })
})
