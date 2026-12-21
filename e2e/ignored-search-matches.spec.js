import { test, expect } from '@playwright/test'

// Logged out, read-only. A guest has no Ignored list, so a search never shows the ignored-movies
// tile, and nothing is hidden from their results. See _work/shipped/ignored-search-matches/plan.md, Step 4.

test('a guest searching sees the matching movie and no ignored-movies link', async ({ page }) => {
    await page.goto('/?q=Borderline')

    await expect(page.locator('a[href="/borderline-2025"]').first()).toBeVisible()
    await expect(page.getByRole('link', { name: /ignored movie/ })).toHaveCount(0)
})
