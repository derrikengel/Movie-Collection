import { assertEquals } from 'jsr:@std/assert@1'
import { admitCaller, isSecretKeyCaller, readSecretKey } from './auth.ts'

// Shaped like Supabase's SUPABASE_SECRET_KEYS: a JSON object of secret keys keyed by name.
const secretKeys = JSON.stringify({ default: 'sb_secret_abc123', billing: 'sb_secret_zzz999' })

Deno.test('the default secret key is read from the SUPABASE_SECRET_KEYS object', () => {
    assertEquals(readSecretKey(secretKeys), 'sb_secret_abc123')
})

Deno.test('a missing, malformed or default-less SUPABASE_SECRET_KEYS gives no key', () => {
    assertEquals(readSecretKey(undefined), null)
    assertEquals(readSecretKey('not json'), null)
    assertEquals(readSecretKey(JSON.stringify({ billing: 'sb_secret_zzz999' })), null)
})

Deno.test('a caller sending the project\'s secret key may trigger a run', () => {
    assertEquals(isSecretKeyCaller('sb_secret_abc123', 'sb_secret_abc123'), true)
})

Deno.test('the public publishable key may not trigger a run', () => {
    assertEquals(isSecretKeyCaller('sb_publishable_test', 'sb_secret_abc123'), false)
})

Deno.test('a different secret key, or one off by its last character, may not trigger a run', () => {
    assertEquals(isSecretKeyCaller('sb_secret_zzz999', 'sb_secret_abc123'), false)
    assertEquals(isSecretKeyCaller('sb_secret_abc124', 'sb_secret_abc123'), false)
    assertEquals(isSecretKeyCaller('sb_secret_abc12', 'sb_secret_abc123'), false)
})

Deno.test('no apikey header, or no configured secret key, never lets a caller in', () => {
    assertEquals(isSecretKeyCaller(null, 'sb_secret_abc123'), false)
    assertEquals(isSecretKeyCaller('', ''), false)
    assertEquals(isSecretKeyCaller('sb_secret_abc123', null), false)
})

Deno.test('a caller without the key is turned away even when another secret is missing', () => {
    assertEquals(admitCaller('sb_publishable_test', 'sb_secret_abc123', ['TMDB_TOKEN']), 'unauthorized')
    assertEquals(admitCaller(null, 'sb_secret_abc123', []), 'unauthorized')
})

Deno.test('a missing secret key reports the function as misconfigured, since no caller could get in', () => {
    assertEquals(admitCaller('sb_secret_abc123', null, ['SUPABASE_SECRET_KEY']), 'misconfigured')
    assertEquals(admitCaller(null, null, ['SUPABASE_SECRET_KEY']), 'misconfigured')
})

Deno.test('the key holder learns of any other missing secret', () => {
    assertEquals(admitCaller('sb_secret_abc123', 'sb_secret_abc123', ['TMDB_TOKEN']), 'misconfigured')
})

Deno.test('the key holder is let in when nothing is missing', () => {
    assertEquals(admitCaller('sb_secret_abc123', 'sb_secret_abc123', []), 'allowed')
})
