---
area: fe
depends_on: [013]
parallel_with: [017]
reads: [docs/memory/CONTRACTS.md, docs/memory/CONVENTIONS.md, docs/agents/fe.md]
---

# Spec 018: Login page, session guard and logout

## Goal
The app opens only for a logged-in user. Add a very plain login page, a session check in front of every other page, and logout. API answers and messages are in `CONTRACTS.md` ("Auth"). No roles, "design thật đơn giản" (user, 2026-12-22). Business data stays mock data.

## Acceptance criteria

### Login page (`/login`, outside `AppLayout`)
- [ ] One centred card on `--background`: the sidebar's Anchor logo and "Hải Sản SMS", "Tên đăng nhập", "Mật khẩu", button "Đăng nhập". Nothing else. It fits a 375 px screen.
- [ ] Both fields have real labels and are `required`. Username: focused on load, `autocomplete="username"`, `autoCapitalize="none"`, `spellCheck={false}`. Password: `autocomplete="current-password"`, with a `type="button"` toggle labelled "Hiện mật khẩu" / "Ẩn mật khẩu".
- [ ] Enter in either field submits. While submitting, the button is disabled and reads "Đang đăng nhập…"; a second submit is impossible.
- [ ] A failed login shows the error's message above the fields with `role="alert"`: wrong credentials, too many attempts, server unreachable, any other error. Both fields keep their values, and focus goes to the password. The password never appears in the URL or in storage.
- [ ] "Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại." shows only when `/api/auth/me` answered `SESSION_EXPIRED`; a login error replaces it.
- [ ] A logged-in user who opens `/login` goes to the return path.

### Session guard
- [ ] Every route except `/login` (also `/` and unknown paths) waits for `GET /api/auth/me`. Until it answers, only a quiet loading state shows: no sidebar, header or page.
- [ ] `UNAUTHENTICATED` or `SESSION_EXPIRED` leads to `/login?next=<path and query>`. After login the user lands on that page; without a valid `next`, on `/dashboard`.
- [ ] A network error, a 5xx, a non-JSON answer (also with status 200) or a 200 without `user.username` shows `ErrorState` with "Thử lại" and never opens the app. The same applies on `/login`.
- [ ] Moving between pages or changing query parameters does not call `/api/auth/me` again.
- [ ] Browser Back after logout does not show the app.

### Logout
- [ ] Header and sidebar show the real username instead of "Quản trị viên"; long names are truncated.
- [ ] The header's user area is a menu button (accessible name includes the username) with the full username and one item, "Đăng xuất". It works at 375 px, also on `/sales/create`, and by keyboard.
- [ ] "Đăng xuất" calls the API, then opens `/login` without `next`. The menu button is disabled while the call runs.
- [ ] If the call fails, the user stays logged in and sees "Chưa đăng xuất được" with the reason, "Thử lại" and a link "Về tổng quan".
- [ ] With unsaved changes on prices, sale create or sale edit, the existing leave prompt opens **before** the API call. "Cancel" there keeps the page, the changes and the session, and the page still accepts clicks.

### API helper
- [ ] `api()` returns parsed JSON (`undefined` for 204) or throws `ApiError`. A 401 with `UNAUTHENTICATED` or `SESSION_EXPIRED` from any path outside `/api/auth/` also opens `/login?next=<current page>` through the router, so a dirty page still shows its leave prompt. `INVALID_CREDENTIALS` never does this.

## Decisions (Opus's call, override if wrong)
- **Use React Router loaders and actions, no auth context.** The installed version has all of it, and it covers waiting, redirects and errors:
  - A route with `id: 'app'` wraps all current pages, including `/` and `*`: `loader` checks the session, `HydrateFallback` is the loading state, `errorElement` the retry screen, `shouldRevalidate: () => false`. Components read the user with `useRouteLoaderData('app')`.
  - `/login` has its own `loader` (same check), `action` (login), `HydrateFallback`, `errorElement` and `shouldRevalidate: () => false`.
  - Redirect with `replace()` from `react-router`, so Back does not bounce through `/login`.
- **Logout is a POST to a `/logout` route inside `app`** (`submit(null, { method: 'post', action: '/logout' })`). `useBlocker` also blocks form navigations, so the three existing prompts work with no change to those pages. The action returns the error message on failure. Opening `/logout` directly has no action data, so it only redirects to `/dashboard` and logs nobody out.
- **The expired notice is not a URL parameter.** `/login` asks `/api/auth/me` itself; the contract keeps answering `SESSION_EXPIRED` while the old cookie is there. Nobody can fake it with a link.
- **`frontend/src/lib/api.ts`** (no React or router import, so node tests can load it):
  - `api<T>(path, { method, body }?)`: JSON body, `AbortSignal.timeout(60_000)` as documented in the README
  - `ApiError`: `status`, `code`, `message`. Contract errors keep the server's Vietnamese message. Anything else (no answer, timeout, not JSON, other shape) is code `UNREACHABLE`, "Không kết nối được máy chủ. Vui lòng thử lại."
  - `onUnauthenticated(callback)`: set once in `router.tsx` to call `router.navigate(loginPath(...))`; it does nothing when already on `/login`
- **`frontend/src/lib/session.ts`**:
  - `getSession()` -> `{ user }` or `{ user: null, expired }`; throws `ApiError` for everything else
  - `loginPath(path)` -> `/login?next=...`
  - `safeReturnPath(raw)` -> path, query and hash, or `/dashboard`. Parse with `new URL(raw, <fixed base>)`, then require: raw starts with `/`, same origin, the **resulting** path does not start with `//` (`/.//evil.com` parses to `//evil.com`), and it is not `/login` or `/logout` (any case, trailing slash). Never throws.
- **`errorElement` also catches page crashes.** Show the message only for an `ApiError`; otherwise "Có lỗi xảy ra". Retry is `window.location.reload()`.
- **`Retry-After` is not shown.** The server's message is enough.
- **A logout in another tab is noticed at the next API call or reload.** No cross-tab sync while the data is mock data.
- **No README change and no bypass flag.** `npm run dev:web` alone now shows the server-unreachable state. The README already tells developers to run `npm run dev` beside it, and 017 adds the `user:create` note.
- **Merge after 017.** Building in parallel is fine, but without 017 nobody can log in.

## Scope
- May edit:
  - `frontend/src/lib/api.ts`, `frontend/src/lib/session.ts` (new)
  - `frontend/src/pages/login/index.tsx`, `frontend/src/app/session.tsx` (new; the latter for the loading, error and logout elements)
  - `frontend/src/app/router.tsx`
  - `frontend/src/components/shared/AppHeader.tsx`, `AppSidebar.tsx`
  - `tests/fe-018-*.test.mjs` (new)
- Must not touch: `frontend/src/mock/`, other pages, `components/ui/`, `ErrorState.tsx`, `main.tsx`, `AppLayout.tsx`, existing tests, `package.json`, `vite.config.ts`, `vercel.json`, `README.md`, `backend/`, `docs/`.
- Out of scope: roles, registration, change or forgotten password, remember-me, moving business data to the API, backend.

## Tests (written test-first by the area worker)
Worker commits `test(018)` red first; tests are read-only after that commit. Stub `globalThis.fetch` with real `Response` objects; use relative `.ts` imports in both `lib` files.
- `tests/fe-018-api.test.mjs`: 200, 204, contract error, 200 with HTML, 500 with plain text, JSON of another shape, rejected fetch; the callback runs for both 401 codes on `/api/sales`, but not for `/api/auth/*`, `INVALID_CREDENTIALS` or other statuses
- `tests/fe-018-session.test.mjs`:
  - `getSession`: user, `UNAUTHENTICATED`, `SESSION_EXPIRED`, 500, HTML, `{}`
  - `safeReturnPath` keeps `/sales/1?tab=a#b`; rejects `null`, empty, `sales`, `https://evil.com`, `//evil.com`, `/\evil.com`, `/<tab>/evil.com`, `/.//evil.com`, `/%2e//evil.com`, `//`, `javascript:alert(1)`, `/login`, `/LOGIN/?next=/x`, `/logout`
  - `loginPath` and `safeReturnPath` round-trip a path with `?`, `&` and Vietnamese text
- Runner setup: none.

## Contract changes
- none (uses "Auth" as agreed in spec 017)

## Boundaries
- Always: run tests before reporting, follow `docs/memory/CONVENTIONS.md`, smallest diff that passes, Vietnamese UI text, existing `components/ui` and tokens
- Ask first (via `orca orchestration ask`): new dependencies, edits outside `May edit`, a test or contract that looks wrong
- Never: start the backend, connect to a database or read `.env.local`; add a way to skip login; edit or delete tests after the red commit; write `docs/memory` or `docs/specs`; commit secrets; push or merge

## Open questions
- For the user, does not block the worker: the static Vercel site has no API, so after this merge it shows only the server-unreachable screen. Default: accept, until the API is deployed.

## Commands
- Test: `npm test && npm run build`
- Run: `npm run dev:web` (Vite on `127.0.0.1:5901`). Check first with `lsof -nP -iTCP:5901 -sTCP:LISTEN`. In a fresh worktree, run `npm ci` first.

## Playwright
Mock every `**/api/auth/*` answer with `playwright-cli route` (or `run-code` with `page.route` for delays and call counts); `unroute` before changing an answer. Use invented credentials. Screenshots go to `artifacts/screenshots/018/<flow>-<width>.png`. The check against the real API happens at the Integrate step.
1. **Guard and login (1440, 375).** Delay `me` -> open `/sales?state=empty` -> only the loading state. `me` 401 `UNAUTHENTICATED` -> `/login`, no notice, username focused. Login 401 -> alert, values kept, password focused. Login 429 -> its message. Delayed login 200 and `me` 200 -> button disabled, one request, then `/sales?state=empty`. Submit once with Enter; toggle the password.
2. **Expired and safe return.** `me` 401 `SESSION_EXPIRED` -> notice. Open `/login?next=/.//evil.com` and log in -> `/dashboard`. With `me` 200, open `/login` -> `/dashboard`.
3. **Unreachable.** `me` as 200 HTML, 500 text and an aborted request -> error screen, no app content; fix the mock -> "Thử lại" opens the app. Login as 200 HTML -> alert on the form.
4. **Logout (1440, 375).** Username in header and sidebar; long name truncated. Log out from `/sales/create` with the keyboard -> `/login`; Back -> still `/login`. Logout 500 -> "Chưa đăng xuất được"; "Về tổng quan" -> the app works. Open `/logout` directly -> `/dashboard`, no logout request.
5. **Unsaved changes (1440).** On `/prices`, `/sales/create` and an unlocked sale in edit mode: change a value -> "Đăng xuất" -> prompt, no request yet. Cancel -> value kept, page clickable. Again and confirm -> one logout request, `/login`.
6. **No extra checks.** Visit three pages and change a filter -> one `me` request in total.

## Evidence required in worker_done (one consolidated report)
- Files changed + commit sha
- Per-subtask evidence (each implementer, tester)
- Test-commit SHA; test output re-run by the worker lead (command + pass/fail counts)
- Playwright screenshots/paths
- Open issues / assumptions

## Failure semantics
Non-zero test exit, a build failure, or a test changed after the red commit = Task failed (not a deliverable).
