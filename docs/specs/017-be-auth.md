---
area: be
depends_on: [012]
parallel_with: [018]
reads: [docs/memory/ARCHITECTURE.md, docs/memory/CONTRACTS.md, docs/memory/CONVENTIONS.md, docs/agents/be.md]
---

# Spec 017: Login, logout and protected API

## Goal
An admin logs in with a username and password and gets a server-side session. Every `/api` route needs that session by default, including routes that specs 014-016 add later. No roles (user, 2026-12-22). Bodies, codes and messages are in `CONTRACTS.md` ("Auth").

## Acceptance criteria

### Tables (`backend/migrations/002_auth.sql`, all columns `NOT NULL`)
- [ ] `users`: `id` uuid default `gen_random_uuid()`, `username` text unique (`users_username_key`), `password_hash` text, `created_at` and `updated_at` timestamptz default `now()`. `users_username_check`: `username ~ '^[a-z0-9._@+-]{3,64}$'`, so only the trimmed lower-case form can be stored.
- [ ] `sessions`: `token_hash` text primary key, `user_id` uuid (foreign key, `ON DELETE CASCADE`), `expires_at` timestamptz, `created_at` default `now()`.

### Login and logout
- [ ] A correct login returns 200 and sets the cookie. ` Admin ` and `admin` are the same user; the password is never trimmed.
- [ ] Each login creates a new token. The database holds only its SHA-256, never the raw token or the password. Two users with the same password have different hashes.
- [ ] Unknown user and wrong password give an identical 401, and each runs exactly one scrypt with the same parameters (a dummy hash when there is no user). Test by counting scrypt calls, not by measuring time.
- [ ] A username that cannot exist (`Đạt`, or one with a NUL character) is an unknown user, not a 500.
- [ ] After 5 failed logins for one username, further logins for it get 429 with `Retry-After` in seconds, even with the right password, until 15 minutes after the first failure. Unknown usernames are limited the same way; other usernames are unaffected. A successful login resets the count.
- [ ] 20 wrong logins sent in parallel run at most 5 password checks: count the attempt before awaiting scrypt.
- [ ] Cookie `fm_session`: `HttpOnly`, `SameSite=Lax`, `Path=/`, `Max-Age` 30 days, and `Secure` unless `NODE_ENV` is `development`.
- [ ] A session ends 7 days after login (`expires_at`, database clock), not extended by use. Login also deletes expired sessions.
- [ ] Logout deletes the session, so the old token stops working, and clears the cookie with 204. It also returns 204 with no cookie or an unknown one.

### Protection for all of `/api`
- [ ] Order in `createApp`: `GET /api/health` (unchanged), cross-site check, login and logout, session check, JSON parser, protected routes, JSON 404, then static files and the page fallback; one error handler for `/api`. A comment marks where protected routes go.
- [ ] Without a session, any other `/api` path or method gives 401, including an unknown path, before its body is parsed. With a session, an unknown path gives the JSON 404, never a page.
- [ ] No cookie gives `UNAUTHENTICATED`; a cookie with an unknown or expired session gives `SESSION_EXPIRED`.
- [ ] A request other than `GET`, `HEAD` or `OPTIONS` whose `Sec-Fetch-Site` is present and not `same-origin` or `none` gives 403 and changes nothing, login and logout included. Without the header it passes.
- [ ] Malformed JSON, invalid fields or a body over 100 kB give 400. Unexpected errors give 500; a database error in the session check never lets a request through.
- [ ] These answers use `Cache-Control: no-store` and the error shape of `ARCHITECTURE.md`.
- [ ] Log only the error code, never an error object or message: body-parser errors carry the raw body, password included. Test with a marker password in malformed JSON and in a failing query.

### Pages of the built app
- [ ] `GET` or `HEAD` outside `/api` that matches no static file, accepts HTML (`req.accepts('html')`) and has no file extension in its path returns `dist/frontend/index.html` with 200, without a session: `/login`, `/sales/123`.
- [ ] `/assets/x.js`, when missing, stays a 404 even with `Accept: text/html`. So do other methods and requests that accept only JSON. Without a build, `/login` is a plain 404 that shows no file path.

### Server and `npm run user:create`
- [ ] `server.ts` listens on `127.0.0.1` only and logs the actual address and port. Test: child process with an explicit `env`, `PORT=0` and no `DATABASE_URL`.
- [ ] The script asks for the username, then the password twice without echoing it (test the prompt function with in-memory streams). It refuses an invalid username, a mismatch, and fewer than 10 or more than 128 characters.
- [ ] One SQL statement creates the user, or replaces the hash of an existing one and deletes all of that user's sessions. The script says which of the two it did.
- [ ] It exits 1 and changes nothing when input is not a terminal or `DATABASE_URL` is missing (`Missing DATABASE_URL`). On a database failure it prints only the error code. Importing the file runs nothing.

## Decisions (Opus's call, override if wrong)
- **`createApp(checkDatabase, db?)`**, where `db` is `{ query(text, params?) }`. Existing tests pass one argument and stay unedited. The default `db` throws on every query, so an app built without it stays closed. `database.ts` exports the matching `query`.
- **Logout is reachable without a session**, like health and login, because it must succeed then.
- **The cookie outlives the session (30 days against 7).** With equal lifetimes the browser drops the cookie as the session ends, and the server could never answer `SESSION_EXPIRED`.
- **Cross-site check uses `Sec-Fetch-Site`.** `SameSite=Lax` treats other ports and sibling subdomains as the same site, and a JSON-only rule leaves bodyless `POST`s open (logout, settle, cancel). Comparing `Origin` with `Host` fails in development because the Vite proxy rewrites `Host`. `GET` routes must therefore never write.
- **Failed logins are counted per username, not per address.** Behind a proxy all requests share an address, and `X-Forwarded-For` can be forged. Known cost: someone who knows the username can block new logins for 15 minutes; open sessions keep working. In memory, inside one `createApp` call, using `Date.now()`; remove expired entries. Mark it `shortcut:` (one process, lost on restart).
- **scrypt `N=32768, r=8, p=3`** (OWASP minimum, 32 MB per login), 16-byte salt, 32-byte key, stored as `scrypt$32768$8$3$<salt>$<hash>` in base64. Set `maxmem` to 64 MB, because Node's default refuses these parameters. Verify with the stored parameters and `timingSafeEqual`.
- **Token: 32 random bytes, base64url.** Read the cookie with a small regex; no cookie package.
- **`Secure` is off only with `NODE_ENV=development`, set in the `dev` script.** Forgetting it fails safe.
- **Default port stays 3000**, because the Vite proxy and README use it.

## Scope
- May edit:
  - `backend/migrations/002_auth.sql`, `backend/auth.ts`, `backend/create-user.ts` (new)
  - `backend/app.ts`, `backend/server.ts`, `backend/database.ts`, `backend/pg.d.ts`
  - `package.json` (only `"user:create"`, with the same env-file flags as `db:check`, and `NODE_ENV=development` in `"dev"`)
  - `README.md` (only a short Vietnamese note on `npm run user:create`)
  - `tests/be-017-*.test.mjs` (new)
- Must not touch: `backend/migrations/001_init.sql`, `backend/migrate.ts`, `frontend/`, `vite.config.ts`, `docs/`, existing tests, `package-lock.json`.
- Out of scope: roles, deactivating users, registration, email reset, change-password screen, remember-me, running migrations or `user:create` on a real database.

## Tests (written test-first by the area worker)
Worker commits `test(017)` red first; tests are read-only after that commit.
- `tests/be-017-auth.test.mjs`: apply the real `backend/migrations/` with `migrate()` on PGlite (adapter and `btree_gist` as in `tests/be-012-schema.test.mjs`), then `app.listen(0, '127.0.0.1')` and `fetch`. Move the limiter's clock with `t.mock.timers.enable({ apis: ['Date'] })`; expire a session by updating its row.
- `tests/be-017-user-create.test.mjs`: saving, prompt, script failures, `server.ts` address.
- `tests/be-017-pages.test.mjs`: start `server.ts` by absolute path as a child process (`PORT=0`, explicit `env`) with `cwd` set to a temporary directory that has its own `dist/frontend/index.html`, and once with an empty one. The static path is relative to `cwd`, so no build is needed.
- Runner setup: none.

## Contract changes
- `POST /api/auth/login`, `POST /api/auth/logout`, `GET /api/auth/me`, plus the rules shared by every `/api` route.

## Boundaries
- Always: run tests before reporting, follow `docs/memory/CONVENTIONS.md`, smallest diff that passes
- Ask first (via `orca orchestration ask`): new dependencies, schema changes, edits outside scope, a test or contract that looks wrong
- Never: connect to Neon; read, copy or print `.env.local`; run `db:migrate`, `db:check`, `user:create`, `test:live`, `dev` or `start`; commit a real password or token; edit or delete tests after the red commit; write docs/memory or docs/specs; push or merge

## Open questions
- none for the worker.

## Commands
- Test: `npm test && npx tsc -p tsconfig.node.json --noEmit`
- Run (no database, so only error answers): `PORT=3901 node backend/server.ts`

## Evidence required in worker_done (one consolidated report)
- Files changed + commit sha
- Per-subtask evidence (implementer, test runner)
- Test-commit SHA; test output re-run by the worker lead (command + pass/fail counts)
- Open issues / assumptions

## Failure semantics
Non-zero test exit or a test changed after the red commit = Task failed (not a deliverable).
