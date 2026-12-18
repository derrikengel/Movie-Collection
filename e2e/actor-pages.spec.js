import { test, expect } from '@playwright/test'

// Actor pages are addressed by TMDB person ID (/actor/<id>-<name>). Read-only, logged out, against
// production data: Samara Weaving is TMDB person 1372369.
// See _work/shipped/actor-identity-tmdb-refresh/plan.md.

test('an actor address with an outdated name settles on the current one and shows their movies', async ({
    page,
}) => {
    await page.goto('/')
    await page.goto('/actor/1372369-sam-weaving')

    await expect(page).toHaveURL('/actor/1372369-samara-weaving')
    // Each card's overlay carries the bare title (the hover overlay, so present but not always visible).
    await expect(page.getByText('Ready or Not', { exact: true })).toHaveCount(1)
    await expect(page.getByText('Borderline', { exact: true })).toHaveCount(1)

    await page.goBack()

    await expect(page).toHaveURL('/')
})

test('an old headshot-based actor address sends the visitor home', async ({ page }) => {
    await page.goto('/actor/samara-weaving-abc123')

    await expect(page).toHaveURL('/')
})

test('an in-app link with an outdated name goes straight to the current address', async ({ page }) => {
    await page.goto('/')
    // Wait for the collection, so the router guard can see the actor's credits.
    await page.waitForFunction(() =>
        document.querySelector('#app').__vue_app__.config.globalProperties.$pinia.state.value.movies
            ?.movies.length > 0
    )

    // Navigate through the app's own router, as a cast card link does, and record each navigation
    // that moved the page. Correcting the name after landing would move it twice and mount the page
    // twice. Navigations the router refuses as duplicates (the filters syncing the query) don't move it.
    const landed = await page.evaluate(async () => {
        const router = document.querySelector('#app').__vue_app__.config.globalProperties.$router
        const paths = []
        const stop = router.afterEach((to, from, failure) => {
            if (!failure) paths.push(to.fullPath)
        })
        await router.push('/actor/1372369-sam-weaving')
        await new Promise(resolve => setTimeout(resolve, 1000))
        stop()
        return paths
    })

    expect(landed).toEqual(['/actor/1372369-samara-weaving'])

    await page.goBack()

    await expect(page).toHaveURL('/')
})
