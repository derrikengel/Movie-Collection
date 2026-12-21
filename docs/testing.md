# Testing

Three test layers, each with its own runner. None of them run in CI; Cloudflare Pages only builds.

| Layer | Runner | Command | Where tests live |
|---|---|---|---|
| Unit: stores, `lib/` helpers, composables, local tools | Vitest | `npm test` (`npm run test:watch` while working) | `src/**/__tests__/*.spec.js`, `scripts/**/__tests__/*.spec.js` |
| Edge Functions | Deno | `npm run test:functions` | `supabase/functions/<name>/*.test.ts` |
| End-to-end | Playwright | `npm run test:e2e` (`npm run test:e2e:ui` to debug) | `e2e/`, signed-in flows in `e2e/authenticated/` |

`npm run test:all` runs all three in that order and stops at the first failure.

## First-time setup

1. `npm install`. This also installs Deno as a dev dependency, so no global Deno is needed.
2. `npx playwright install chromium` to download the browser Playwright drives.
3. For signed-in E2E tests, add the Test Account to `.env` (see below).

## Unit tests (Vitest)

- Configured in the `test` block of `vite.config.js`, so the `@/` alias works as it does in the app.
- The default environment is Node. A test that needs a DOM adds `// @vitest-environment jsdom` as its
  first line (jsdom is installed).
- Unit tests never touch Supabase. `VITE_SUPABASE_URL` is pointed at a dead local address during
  tests, so a test that forgets to mock fails instead of reaching the production database.
- Mock the client with the shared helper in `src/test/mockSupabase.js`:

```js
import { supabaseMock, queueResponse, resetSupabaseMock } from '@/test/mockSupabase'

vi.mock('@/lib/supabase', () => ({ supabase: supabaseMock }))

beforeEach(() => resetSupabaseMock())

it('...', async () => {
    queueResponse('profiles', { data: [/* rows */], error: null })
    // call the store action, assert on store state
})
```

  `queueResponse(table, response)` answers the next `.from(table)` call; several calls to the same
  table take queued responses in order. `src/stores/__tests__/auth.spec.js` is the reference example,
  including `vi.stubEnv` for `import.meta.env` values.
  `insertedInto(table)` returns the payloads passed to `.from(table).insert(...)`, in call order, so a
  test can assert on what was written (see `src/stores/__tests__/requests.spec.js`).

## Edge Function tests (Deno)

`index.ts` reads secrets and calls `Deno.serve` as soon as it loads, so tests never import it. Put the
logic worth testing in a sibling module that takes plain inputs and returns plain outputs, import that
from `index.ts`, and test the module. `notify-request-activity/message.ts` and `message.test.ts` are
the reference example. Assertions come from `jsr:@std/assert`, which Deno downloads on first run.

The script passes `--node-modules-dir=none` so Deno resolves `npm:` imports from its own cache
instead of the project's `node_modules`.

## End-to-end tests (Playwright)

- Playwright starts `npm run dev` itself, or reuses a dev server already running on port 5173.
- **E2E runs against the production Supabase project**, because the dev server reads the real `.env`.
  Keep tests read-only where possible. A test that writes data must act only as the Test Account and
  undo its own changes.
- Projects in `playwright.config.js`:
  - `logged-out`: every spec outside `e2e/authenticated/`, in a fresh browser with no session.
  - `setup`: `e2e/auth.setup.js` signs in as the Test Account and saves the session to
    `e2e/.auth/test-account.json`.
  - `authenticated`: specs in `e2e/authenticated/`, run one at a time with that saved session.
- CSS Modules hash class names, so select by role, label, text or native attributes, never by class.
- Reports go to `playwright-report/` and traces to `test-results/`. Both are git-ignored.

## The Test Account

One real Supabase Auth user with a `profiles` row (display name "E2E Test"). Signed-in E2E tests run
as this account. See CONTEXT.md, Accounts, for the rules around it.

Local `.env` entries (git-ignored, never commit them):

```
E2E_TEST_EMAIL=        # the Test Account's login
E2E_TEST_PASSWORD=
VITE_TEST_PROFILE_ID=  # its profiles.id, which hides it from other users
```

- `VITE_TEST_PROFILE_ID` is also needed in the Cloudflare Pages environment, or production shows the
  Test Account to the household.
- The Test Account has `is_admin = true`, so admin flows can be tested as it. If the admin test starts
  getting sent home from `/admin/add`, check that flag first.
- `e2e/.auth/test-account.json` holds a live session token. It is git-ignored; delete it to force a
  fresh sign-in.

## When tests get written

Tests are written first, as part of new work: each increment's spec lists what to test under
**Testing Guidelines**, and each step writes a failing test before the code that makes it pass.
Existing code is not backfilled with tests after the fact. A test written to match code that already
exists tends to lock in what the code does, bugs included, rather than what it should do. Existing
code gets tests when new work changes it.

The few tests here at the start exist only to prove each layer of the harness runs. An earlier
backfilled suite from July 2026 sits in `git stash` as "tests setup". It was set aside for this
reason, and it is not a source of tests to restore.
