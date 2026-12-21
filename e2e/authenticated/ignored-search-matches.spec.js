import { test, expect } from '@playwright/test'

// Runs as the Test Account and writes data: it ignores Borderline (2025), then always un-ignores it.
// The Test Account ignores nothing else, so a search for the title finds exactly one ignored movie.
// See _work/shipped/ignored-search-matches/plan.md, Step 4.

const movie = { title: 'Borderline', slug: 'borderline-2025' }
// "e2e-test" is slugifyName() of the Test Account's display name ("E2E Test"); update it if that changes
const ignoredList = '/user/e2e-test/ignored'

async function openSignedIn(page, path) {
    // Wait until the collection, the profile and the member's own lists have loaded.
    const listsLoaded = page.waitForResponse(response =>
        response.url().includes('/rest/v1/user_movies') && response.url().includes('user_id=eq.'))
    await page.goto(path)
    await listsLoaded
    await page.waitForFunction(() => {
        const state = document.querySelector('#app')?.__vue_app__?.config.globalProperties.$pinia.state.value
        return state?.auth?.profile != null && state?.movies?.movies.length > 0
    })
}

// Whether the member's saved lists, as loaded from the database, have the movie ignored.
function isIgnored(page) {
    return page.evaluate((slug) => {
        const state = document.querySelector('#app').__vue_app__.config.globalProperties.$pinia.state.value
        const id = state.movies.movies.find(m => m.slug === slug)?.id
        return state.userMovies.userMovies.some(row => row.movie_id === id && row.ignored)
    }, movie.slug)
}

// Press the detail page's Ignore toggle and wait for the change to be saved.
async function toggleIgnore(page) {
    const saved = page.waitForResponse(response =>
        response.url().includes('/rest/v1/user_movies') && response.request().method() === 'POST')
    await page.getByRole('button', { name: 'Ignore', exact: true }).click()
    expect((await saved).ok()).toBe(true)
}

test.afterEach(async ({ page }) => {
    await openSignedIn(page, `/${movie.slug}`)
    if (await isIgnored(page)) await toggleIgnore(page)

    // The toggle is back to off, read fresh from the database.
    await openSignedIn(page, `/${movie.slug}`)
    expect(await isIgnored(page)).toBe(false)
})

test('a search that matches an ignored movie links to the Ignored list with that search', async ({ page }) => {
    await openSignedIn(page, `/${movie.slug}`)
    expect(await isIgnored(page)).toBe(false)
    await toggleIgnore(page)

    await openSignedIn(page, `/?q=${movie.title}`)
    // Borderline is the only match, so the tile is the only result: no plus, no "No movies match" message
    const tile = page.getByRole('link', { name: '1 ignored movie', exact: true })
    await expect(tile).toBeVisible()
    await expect(page.getByText('No movies match your filters.')).toHaveCount(0)

    await tile.click()

    await expect(page).toHaveURL(`${ignoredList}?q=${movie.title}`)
    await expect(page.locator(`a[href="/${movie.slug}"]`).first()).toBeVisible()
})
