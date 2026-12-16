// Pure notification-building logic, kept free of Deno.env, fetch and web-push so it can be
// unit-tested with `deno test` (see message.test.ts and docs/testing.md).

export interface RequestRow {
    title: string
    release_date: string | null
    slug: string
    poster_path: string | null
    backdrop_path: string | null
}

export function buildRequestNotification(request: RequestRow, wantCount: number, requesterName: string) {
    const isNewRequest = wantCount <= 1
    const year = request.release_date ? new Date(request.release_date).getFullYear() : null
    const titleWithYear = year ? `${request.title} (${year})` : request.title

    const posterUrl = request.poster_path
        ? `https://image.tmdb.org/t/p/w300${request.poster_path}`
        : null
    const backdropUrl = request.backdrop_path
        ? `https://image.tmdb.org/t/p/w1280${request.backdrop_path}`
        : null

    return {
        title: isNewRequest ? 'New Request' : 'Request Update',
        body: isNewRequest
            ? `${requesterName} requested ${titleWithYear}`
            : `${requesterName} also wants ${titleWithYear}`,
        icon: posterUrl ?? undefined,
        badge: 'https://movies.derrikengel.com/notification-badge.png',
        image: backdropUrl ?? posterUrl ?? undefined,
        data: { url: `/requests/${request.slug}` },
    }
}
