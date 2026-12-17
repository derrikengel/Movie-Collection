import { test, expect } from '@playwright/test'

// Runs as the Test Account (is_admin). Read-only: the form is opened but never submitted.
// Cast and TMDB rating belong to the monthly TMDB refresh, so the edit form must not let an admin
// change them.
// Depends on the live collection: Ready or Not (2019) must exist at this slug.

test('the edit form has no cast editor and a read-only TMDB rating', async ({ page }) => {
    await page.goto('/admin/edit/ready-or-not-2019')

    await expect(page.getByLabel('Description')).toBeEditable()

    await expect(page.getByLabel('Actor')).toHaveCount(0)
    await expect(page.getByRole('button', { name: 'Add Cast Member' })).toHaveCount(0)

    const rating = page.getByLabel('TMDB Rating')
    await expect(rating).toBeVisible()
    await expect(rating).toHaveAttribute('readonly')
    await expect(rating).not.toBeEditable()
    await expect(rating).toHaveAccessibleName(/^TMDB Rating \((Refreshed \w{3} \d{1,2}, \d{4}|Not refreshed yet)\)$/)
})
