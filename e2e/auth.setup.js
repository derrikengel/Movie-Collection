import { test as setup, expect } from '@playwright/test'

const authFile = 'e2e/.auth/test-account.json'

setup('sign in as the Test Account', async ({ page }) => {
    const email = process.env.E2E_TEST_EMAIL
    const password = process.env.E2E_TEST_PASSWORD
    if (!email || !password) {
        throw new Error('E2E_TEST_EMAIL / E2E_TEST_PASSWORD are not set. Add them to .env (see docs/testing.md).')
    }

    await page.goto('/login')
    await page.locator('#email').fill(email)
    await page.locator('#password').fill(password)
    await page.getByRole('button', { name: 'Sign in' }).click()

    // A successful login leaves /login; a failed one stays and shows an error.
    await expect(page).not.toHaveURL(/\/login/)

    await page.context().storageState({ path: authFile })
})
