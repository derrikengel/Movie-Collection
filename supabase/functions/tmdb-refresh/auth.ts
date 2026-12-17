// Only the service role (the scheduled job, the backfill script) may start a run. The gateway's
// verify_jwt has already checked the token's signature, so this only reads its role claim.
export function isServiceRoleCaller(authorization: string | null): boolean {
    const token = authorization?.match(/^Bearer (.+)$/)?.[1]
    const payload = token?.split('.')[1]
    if (!payload) return false
    try {
        const base64 = payload.replace(/-/g, '+').replace(/_/g, '/')
        const padded = base64.padEnd(base64.length + (4 - base64.length % 4) % 4, '=')
        return JSON.parse(atob(padded))?.role === 'service_role'
    } catch {
        return false
    }
}
