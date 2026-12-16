import { test, expect } from '@playwright/test'

// Runs as the Test Account (is_admin). Read-only: nothing is submitted, so no cleanup is needed.

test('the Test Account can open the add-movie form', async ({ page }) => {
    await page.goto('/admin/add')

    await expect(page).toHaveURL('/admin/add')
    // Add mode shows only TMDB search until a movie is picked; the rest of the form appears after.
    await expect(page.getByLabel('Search The Movie Database')).toBeVisible()
})
