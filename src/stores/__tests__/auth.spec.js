import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createPinia, setActivePinia } from 'pinia'
import { supabaseMock, queueResponse, resetSupabaseMock } from '@/test/mockSupabase'
import { useAuthStore } from '@/stores/auth'

vi.mock('@/lib/supabase', () => ({ supabase: supabaseMock }))

const TEST_ACCOUNT_ID = 'test-account-id'

const profiles = [
    { id: 'mary-id', display_name: 'Mary', avatar: null },
    { id: TEST_ACCOUNT_ID, display_name: 'Test Account', avatar: null },
    { id: 'derrik-id', display_name: 'Derrik', avatar: null },
]

describe('fetchAllProfiles', () => {
    beforeEach(() => {
        resetSupabaseMock()
        setActivePinia(createPinia())
        vi.stubEnv('VITE_TEST_PROFILE_ID', TEST_ACCOUNT_ID)
    })

    afterEach(() => {
        vi.unstubAllEnvs()
    })

    it('hides the Test Account from other signed-in users', async () => {
        const auth = useAuthStore()
        auth.user = { id: 'mary-id' }
        queueResponse('profiles', { data: profiles, error: null })

        await auth.fetchAllProfiles()

        expect(auth.allProfiles.map(p => p.display_name)).toEqual(['Derrik', 'Mary'])
    })

    it('still shows the Test Account to itself', async () => {
        const auth = useAuthStore()
        auth.user = { id: TEST_ACCOUNT_ID }
        queueResponse('profiles', { data: profiles, error: null })

        await auth.fetchAllProfiles()

        expect(auth.allProfiles.map(p => p.id)).toContain(TEST_ACCOUNT_ID)
    })
})
