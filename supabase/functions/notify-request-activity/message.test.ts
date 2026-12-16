import { assertEquals } from 'jsr:@std/assert@1'
import { buildRequestNotification } from './message.ts'

const sinners = {
    title: 'Sinners',
    release_date: '2025-04-18',
    slug: 'sinners-2025',
    poster_path: '/poster.jpg',
    backdrop_path: '/backdrop.jpg',
}

Deno.test('the first want on a request is announced as a new request', () => {
    const message = buildRequestNotification(sinners, 1, 'Mary')

    assertEquals(message.title, 'New Request')
    assertEquals(message.body, 'Mary requested Sinners (2025)')
})

Deno.test('a later want on the same request is announced as an update', () => {
    const message = buildRequestNotification(sinners, 3, 'Grayce')

    assertEquals(message.title, 'Request Update')
    assertEquals(message.body, 'Grayce also wants Sinners (2025)')
})

Deno.test('tapping the notification opens the request detail page', () => {
    assertEquals(buildRequestNotification(sinners, 1, 'Mary').data.url, '/requests/sinners-2025')
})

Deno.test('a request with no backdrop falls back to the poster for the large image', () => {
    const message = buildRequestNotification({ ...sinners, backdrop_path: null }, 1, 'Mary')

    assertEquals(message.image, 'https://image.tmdb.org/t/p/w300/poster.jpg')
})
