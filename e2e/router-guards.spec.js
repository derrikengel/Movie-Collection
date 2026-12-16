import { test, expect } from '@playwright/test'

// Logged-out guard paths in src/router/index.js. Each test starts from a fresh browser context
// with no session. The logged-in non-admin case is deliberately not covered (CONTEXT.md, Test Account).

test('a signed-in-only page sends a visitor to login, remembering where they were going', async ({ page }) => {
    await page.goto('/requests')

    await expect(page).toHaveURL(/\/login\?/)
    expect(new URL(page.url()).searchParams.get('redirect')).toBe('/requests')
})

test('an admin page sends a visitor home, not to login', async ({ page }) => {
    await page.goto('/admin/add')

    await expect(page).toHaveURL('/')
})

test('a visitor can browse the collection without signing in', async ({ page }) => {
    await page.goto('/')

    await expect(page).toHaveURL('/')
    await expect(page.getByText('Loading…')).toHaveCount(0)
    await expect(page.locator('img[loading="lazy"]').first()).toBeVisible()
})
