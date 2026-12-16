import { defineConfig, devices } from '@playwright/test'
import { loadEnv } from 'vite'

// Playwright runs in plain Node, not through Vite, so reuse Vite's .env loader to expose
// E2E_TEST_EMAIL / E2E_TEST_PASSWORD to the auth setup project below. See docs/testing.md.
Object.assign(process.env, loadEnv('', process.cwd(), ''))

// Holds the Test Account's live session tokens. Git-ignored; never commit it.
const authFile = 'e2e/.auth/test-account.json'

export default defineConfig({
    testDir: './e2e',
    fullyParallel: true,
    forbidOnly: !!process.env.CI,
    retries: process.env.CI ? 2 : 0,
    reporter: [['list'], ['html', { open: 'never' }]],
    use: {
        baseURL: 'http://localhost:5173',
        trace: 'on-first-retry',
    },
    projects: [
        {
            name: 'setup',
            testMatch: /auth\.setup\.js/,
        },
        {
            name: 'logged-out',
            use: { ...devices['Desktop Chrome'] },
            testIgnore: [/auth\.setup\.js/, /e2e[\\/]authenticated[\\/]/],
        },
        {
            name: 'authenticated',
            testMatch: /e2e[\\/]authenticated[\\/].*\.spec\.js/,
            use: { ...devices['Desktop Chrome'], storageState: authFile },
            dependencies: ['setup'],
            // Every file here acts as the same real Test Account against the production database,
            // so run them one at a time to keep one test's writes from colliding with another's.
            workers: 1,
        },
    ],
    webServer: {
        command: 'npm run dev',
        url: 'http://localhost:5173',
        reuseExistingServer: !process.env.CI,
    },
})
