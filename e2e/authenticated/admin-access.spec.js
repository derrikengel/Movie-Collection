import { test, expect } from '@playwright/test'

// Runs as the Test Account. Read-only: nothing is submitted, so no cleanup is needed.
// fixme: CONTEXT.md says the Test Account is permanently is_admin, but its profiles row has
// is_admin = false, so the admin guard sends it home. Remove .fixme once that row is corrected.

test.fixme('the Test Account can open the add-movie form', async ({ page }) => {
    await page.goto('/admin/add')

    await expect(page).toHaveURL('/admin/add')
    await expect(page.getByLabel('Search The Movie Database')).toBeVisible()
    await expect(page.getByLabel(/^Title/)).toBeVisible()
})
