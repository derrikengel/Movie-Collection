import { test, expect } from '@playwright/test'

// Runs as the Test Account. Read-only: the request form is opened but nothing is submitted.

test('the signed-in Test Account reaches the requests page and can start a request', async ({ page }) => {
    await page.goto('/requests')

    await expect(page).toHaveURL('/requests')
    await page.getByRole('button', { name: 'Add a Request' }).click()
    await expect(page.getByRole('heading', { name: 'Request a Movie' })).toBeVisible()
})
