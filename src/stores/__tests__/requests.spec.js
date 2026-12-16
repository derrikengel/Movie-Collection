import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { supabaseMock, queueResponse, resetSupabaseMock, insertedInto } from '@/test/mockSupabase'
import { useAuthStore } from '@/stores/auth'
import { useRequestsStore } from '@/stores/requests'

vi.mock('@/lib/supabase', () => ({ supabase: supabaseMock }))

describe('addRequest', () => {
    beforeEach(() => {
        resetSupabaseMock()
        setActivePinia(createPinia())
        vi.useFakeTimers({ toFake: ['Date'] })
        vi.setSystemTime(new Date('2026-12-16T12:00:00.000Z'))
    })

    afterEach(() => {
        vi.useRealTimers()
    })

    it('counts creating a request as a refresh, keeping cast person ids', async () => {
        const auth = useAuthStore()
        auth.user = { id: 'mary-id' }
        const requests = useRequestsStore()
        queueResponse('movie_requests', { data: { id: 42, title: 'Sinners' }, error: null })
        queueResponse('request_wants', { data: null, error: null })

        await requests.addRequest({
            tmdb_id: 1233413,
            title: 'Sinners',
            release_date: '2025-04-18',
            cast_members: [
                {
                    id: 135651,
                    name: 'Michael B. Jordan',
                    character: 'Smoke / Stack',
                    profile_path: '/mbj.jpg',
                },
                { id: 1981314, name: 'Hailee Steinfeld', character: 'Mary', profile_path: '' },
            ],
        })

        const [row] = insertedInto('movie_requests')
        expect(row.tmdb_refreshed_at).toBe('2026-12-16T12:00:00.000Z')
        expect(row.tmdb_refresh_attempted_at).toBe('2026-12-16T12:00:00.000Z')
        expect(row.cast_members.map(m => m.id)).toEqual([135651, 1981314])
    })
})
