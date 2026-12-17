import { assertEquals } from 'jsr:@std/assert@1'
import { isServiceRoleCaller } from './auth.ts'

// Unsigned test tokens: the gateway (verify_jwt) checks the signature before the function runs,
// so the function only reads the role claim. Payloads are base64url of the JSON shown.
const token = (payload: object) => {
    const encode = (value: object) => btoa(JSON.stringify(value))
        .replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
    return `${encode({ alg: 'HS256', typ: 'JWT' })}.${encode(payload)}.signature`
}

Deno.test('a service-role bearer token may trigger a run', () => {
    const header = `Bearer ${token({ iss: 'supabase', role: 'service_role' })}`

    assertEquals(isServiceRoleCaller(header), true)
})

Deno.test('the public anon key may not trigger a run', () => {
    const header = `Bearer ${token({ iss: 'supabase', role: 'anon' })}`

    assertEquals(isServiceRoleCaller(header), false)
})

Deno.test('a signed-in user may not trigger a run', () => {
    const header = `Bearer ${token({ sub: 'user-1', role: 'authenticated' })}`

    assertEquals(isServiceRoleCaller(header), false)
})

Deno.test('a missing or malformed Authorization header may not trigger a run', () => {
    assertEquals(isServiceRoleCaller(null), false)
    assertEquals(isServiceRoleCaller('Bearer not-a-jwt'), false)
    assertEquals(isServiceRoleCaller('Basic abc'), false)
})

Deno.test('a payload with characters that differ in base64url still decodes (role read correctly)', () => {
    // '~~~' encodes to '?' / '>' bytes in base64, so the url-safe alphabet is exercised.
    const header = `Bearer ${token({ note: '~~~???>>>', role: 'service_role' })}`

    assertEquals(isServiceRoleCaller(header), true)
})
