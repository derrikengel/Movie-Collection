// Only a caller holding the project's secret key (the scheduled job, the backfill script) may start
// a run. Supabase's new API keys are not JWTs, so the platform's verify_jwt is off for this
// function and the key is checked here instead, sent on the `apikey` header.

// SUPABASE_SECRET_KEYS is a JSON object of the project's secret keys keyed by name; use `default`.
export function readSecretKey(secretKeysJson: string | undefined): string | null {
    if (!secretKeysJson) return null
    try {
        const key = JSON.parse(secretKeysJson)?.default
        return typeof key === 'string' && key !== '' ? key : null
    } catch {
        return null
    }
}

// Compares every byte whatever the first mismatch, so the time taken doesn't hint at the key.
export function isSecretKeyCaller(apikey: string | null, secretKey: string | null): boolean {
    if (!apikey || !secretKey) return false
    const given = new TextEncoder().encode(apikey)
    const expected = new TextEncoder().encode(secretKey)
    let difference = given.length ^ expected.length
    for (let i = 0; i < expected.length; i++) {
        difference |= (given[i] ?? 0) ^ expected[i]
    }
    return difference === 0
}

// Who gets in, and in what order the checks run. Without the secret key nobody could be let in, so
// that alone is reported as misconfigured; otherwise a caller without the key hears only 401, and
// just the key holder learns that some other secret is missing.
export function admitCaller(
    apikey: string | null,
    secretKey: string | null,
    missing: string[],
): 'allowed' | 'unauthorized' | 'misconfigured' {
    if (!secretKey) return 'misconfigured'
    if (!isSecretKeyCaller(apikey, secretKey)) return 'unauthorized'
    return missing.length > 0 ? 'misconfigured' : 'allowed'
}
