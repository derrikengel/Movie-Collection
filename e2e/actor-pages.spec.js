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
