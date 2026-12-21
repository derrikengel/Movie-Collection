import { beforeEach, describe, expect, it, vi } from 'vitest'
import { nextTick } from 'vue'
import { createPinia, setActivePinia } from 'pinia'
import { supabaseMock } from '@/test/mockSupabase'
import { useFiltersStore } from '@/stores/filters'
import { useMoviesStore } from '@/stores/movies'
import { useUserMoviesStore } from '@/stores/userMovies'

vi.mock('@/lib/supabase', () => ({ supabase: supabaseMock }))
const routerReplace = vi.hoisted(() => vi.fn())
vi.mock('vue-router', () => ({
    useRouter: () => ({ replace: routerReplace }),
    useRoute: () => ({ query: {} }),
}))

function movie(id, title, extra = {}) {
    return {
        id,
        title,
        search_keywords: '',
        genres: ['Horror'],
        mpaa_rating: 'R',
        release_date: '2005-10-28',
        runtime_minutes: 95,
        acquired_at: '2024-01-01T00:00:00Z',
        ...extra,
    }
}

function ignoredRow(movieId, extra = {}) {
    return { movie_id: movieId, ignored: true, watched: false, ...extra }
}

const sawMovies = [
    movie(1, 'Saw'),
    movie(2, 'Saw II'),
    movie(3, 'Saw III'),
    movie(4, 'Saw IV'),
]

describe('ignoredMatchCount', () => {
    beforeEach(() => {
        setActivePinia(createPinia())
    })

    it('counts the member\'s ignored movies that match the search', () => {
        useMoviesStore().movies = sawMovies
        useUserMoviesStore().userMovies = [ignoredRow(2), ignoredRow(3), ignoredRow(4)]
        const filters = useFiltersStore()

        filters.search = 'saw'

        expect(filters.ignoredMatchCount).toBe(3)
    })

    it.each(['', '   '])('is 0 with no search (%j), even when the member has ignored movies', (search) => {
        useMoviesStore().movies = sawMovies
        useUserMoviesStore().userMovies = [ignoredRow(2), ignoredRow(3), ignoredRow(4)]
        const filters = useFiltersStore()

        filters.search = search

        expect(filters.ignoredMatchCount).toBe(0)
    })

    it('is 0 when ignored movies are already shown', () => {
        useMoviesStore().movies = sawMovies
        useUserMoviesStore().userMovies = [ignoredRow(2), ignoredRow(3), ignoredRow(4)]
        const filters = useFiltersStore()

        filters.search = 'saw'
        filters.ignoredMode = 'show'

        expect(filters.ignoredMatchCount).toBe(0)
    })

    it('counts only the signed-in member\'s ignored movies, not another member\'s', () => {
        useMoviesStore().movies = sawMovies
        const userMovies = useUserMoviesStore()
        userMovies.userMovies = [ignoredRow(2, { user_id: 'me' })]
        userMovies.allUserMovies = [
            ignoredRow(2, { user_id: 'me' }),
            ignoredRow(3, { user_id: 'someone-else' }),
            ignoredRow(4, { user_id: 'someone-else' }),
        ]
        const filters = useFiltersStore()

        filters.search = 'saw'

        expect(filters.ignoredMatchCount).toBe(1)
    })

    it('is 0 for a guest, who has no list rows of their own', () => {
        useMoviesStore().movies = sawMovies
        const userMovies = useUserMoviesStore()
        userMovies.userMovies = []
        userMovies.allUserMovies = [ignoredRow(2, { user_id: 'someone-else' })]
        const filters = useFiltersStore()

        filters.search = 'saw'

        expect(filters.ignoredMatchCount).toBe(0)
    })

    it('leaves out ignored movies the active filters rule out', () => {
        useMoviesStore().movies = [
            ...sawMovies,
            movie(5, 'Seesaw Sam', { genres: ['Family'], mpaa_rating: 'PG' }),
        ]
        useUserMoviesStore().userMovies = [ignoredRow(2), ignoredRow(5)]
        const filters = useFiltersStore()

        filters.search = 'saw'
        filters.mpaaGroups = ['mature']

        expect(filters.ignoredMatchCount).toBe(1)
    })

    it('still counts an ignored movie that is also watched when watched movies are hidden', () => {
        useMoviesStore().movies = sawMovies
        useUserMoviesStore().userMovies = [ignoredRow(2, { watched: true }), ignoredRow(3)]
        const filters = useFiltersStore()

        filters.search = 'saw'
        filters.watchedMode = 'hide'

        expect(filters.ignoredMatchCount).toBe(2)
    })
})

describe('ignoredMatchQuery', () => {
    beforeEach(() => {
        setActivePinia(createPinia())
    })

    it('is just the search when nothing else is set', () => {
        const filters = useFiltersStore()

        filters.search = 'saw'

        expect(filters.ignoredMatchQuery).toEqual({ q: 'saw' })
    })

    it('carries the genre, rating group and year filters', () => {
        const filters = useFiltersStore()

        filters.search = 'saw'
        filters.genres = ['Horror', 'Thriller']
        filters.mpaaGroups = ['mature']
        filters.yearMin = 2000
        filters.yearMax = 2010

        expect(filters.ignoredMatchQuery).toEqual({
            q: 'saw',
            genre: 'Horror,Thriller',
            mpaa: 'mature',
            ymin: 2000,
            ymax: 2010,
        })
    })

    it('carries the runtime filters', () => {
        const filters = useFiltersStore()

        filters.search = 'saw'
        filters.runtimeMin = 90
        filters.runtimeMax = 120

        expect(filters.ignoredMatchQuery).toEqual({ q: 'saw', rmin: 90, rmax: 120 })
    })

    it('leaves out the watched, ignored and sort settings', () => {
        const filters = useFiltersStore()

        filters.search = 'saw'
        filters.watchedMode = 'hide'
        filters.ignoredMode = 'show'
        filters.sort = 'title-asc'

        expect(filters.ignoredMatchQuery).toEqual({ q: 'saw' })
    })
})

describe('URL sync', () => {
    beforeEach(() => {
        setActivePinia(createPinia())
        routerReplace.mockClear()
    })

    it('writes every changed filter and setting to the URL query', async () => {
        const filters = useFiltersStore()

        filters.search = 'saw'
        filters.genres = ['Horror', 'Thriller']
        filters.mpaaGroups = ['mature', 'teens']
        filters.yearMin = 2000
        filters.yearMax = 2010
        filters.runtimeMin = 90
        filters.runtimeMax = 120
        filters.watchedMode = 'hide'
        filters.ignoredMode = 'show'
        filters.sort = 'title-asc'
        await nextTick()

        expect(routerReplace).toHaveBeenLastCalledWith({
            query: {
                q: 'saw',
                genre: 'Horror,Thriller',
                mpaa: 'mature,teens',
                ymin: 2000,
                ymax: 2010,
                rmin: 90,
                rmax: 120,
                watched: 'hide',
                ignored: 'show',
                sort: 'title-asc',
            },
        })
    })

    it('leaves settings at the view\'s defaults out of the URL query', async () => {
        const filters = useFiltersStore()
        filters.setDefaults({ watchedMode: 'show', ignoredMode: 'show', defaultSort: 'added-desc' })

        filters.search = 'saw'
        filters.watchedMode = 'show'
        filters.ignoredMode = 'show'
        filters.sort = 'added-desc'
        await nextTick()

        expect(routerReplace).toHaveBeenLastCalledWith({ query: { q: 'saw' } })
    })
})
