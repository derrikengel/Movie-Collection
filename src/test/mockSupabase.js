import { vi } from 'vitest'

/**
 * Shared mock for the `supabase` export of `@/lib/supabase`. Import `supabaseMock` and
 * point `vi.mock('@/lib/supabase', ...)` at it — see TESTING.md for the full pattern.
 * This works without `vi.hoisted` because `vi.mock` factories run lazily (on first import
 * of the mocked module), by which point this file's own imports have already resolved —
 * but `vi.hoisted` itself can't be used here since it can't export across module boundaries.
 */
export const supabaseMock = { from: vi.fn() }

const queues = new Map()
const inserts = new Map()

function makeChainable(table, response) {
    const chainable = {
        select: () => chainable,
        eq: () => chainable,
        order: () => chainable,
        limit: () => chainable,
        upsert: () => chainable,
        insert: payload => {
            if (!inserts.has(table)) inserts.set(table, [])
            inserts.get(table).push(payload)
            return chainable
        },
        update: () => chainable,
        delete: () => chainable,
        single: () => chainable,
        then: (onFulfilled, onRejected) => Promise.resolve(response).then(onFulfilled, onRejected),
    }
    return chainable
}

/**
 * Queues a `{ data, error }` response for the next `.from(table)` call. Calls to the same
 * table consume queued responses in FIFO order, so a test covering a multi-step flow (e.g.
 * requests.js's insert-request → insert-want → compensating-delete-on-failure) can queue a
 * distinct response per step.
 */
export function queueResponse(table, response) {
    if (!queues.has(table)) queues.set(table, [])
    queues.get(table).push(response)
}

/** Payloads passed to `.from(table).insert(...)`, in call order. */
export function insertedInto(table) {
    return inserts.get(table) ?? []
}

/** Clears queued responses and call history. Call in `beforeEach` for a clean slate per test. */
export function resetSupabaseMock() {
    queues.clear()
    inserts.clear()
    supabaseMock.from.mockReset()
    supabaseMock.from.mockImplementation(table => {
        const queue = queues.get(table)
        const response = queue?.length ? queue.shift() : { data: null, error: null }
        return makeChainable(table, response)
    })
}

resetSupabaseMock()
