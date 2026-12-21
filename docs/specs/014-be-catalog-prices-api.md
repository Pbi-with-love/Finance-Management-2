---
area: be
depends_on: [012, 017]
parallel_with: [018]
reads: [docs/memory/ARCHITECTURE.md, docs/memory/CONTRACTS.md, docs/memory/CONVENTIONS.md, docs/agents/be.md]
---

# Spec 014: Customers, suppliers, seafood and daily prices API

## Goal
Serve the catalog and the daily prices from PostgreSQL with the rules the mock store applies today, and add the shared pieces (transaction, value conversion, constraint errors) that 015 and 016 reuse. Paths, bodies and codes are in `CONTRACTS.md` ("Catalog and daily prices").

## Acceptance criteria

### Catalog (customers, suppliers, seafood)
- [ ] `GET` returns every row, active and inactive, oldest first (`created_at, id`).
- [ ] `POST` creates an active row (201). `PATCH` changes only the fields sent and leaves the others as they were; `defaultSupplierId: null` clears it.
- [ ] Names are converted to NFC, then trimmed. Empty, over 120 characters or containing a control character (NUL included) gives 400.
- [ ] A name equal to another row's, ignoring case and outer spaces, gives 409 `NAME_TAKEN` on both `POST` and `PATCH`; `Đạt` typed in NFD collides with NFC. Renaming a row to its own name with other casing works.
- [ ] An unknown `defaultSupplierId` gives 400; an inactive supplier is accepted, as today.
- [ ] `PATCH` with an unknown id, or one that is not a uuid (`abc`), gives 404, never 500.
- [ ] An empty `PATCH`, an unknown field or a wrong type gives 400.

### Daily prices
- [ ] `GET` requires `from` and `to`, both inclusive. A missing, repeated or impossible date (`2026-02-30`), one before `2000-01-01`, or `from > to` gives 400.
- [ ] `PUT` applies `upserts` and `removals` in one transaction and returns the saved upserts. If one row is refused, nothing changes, removals included.
- [ ] Saving a general price (`customerId: null`) twice keeps one row. A general and a customer price for the same day and seafood are separate rows.
- [ ] Removing a price that does not exist is not an error.
- [ ] `unitPrice` is a safe integer >= 0: `0` is valid; `-1`, `1.5`, `"1000"`, `null` and `9007199254740993` give 400.
- [ ] The same day, seafood and customer twice in one request, within or across the two lists and with ids in any letter case, gives 400. So do 0 rows and more than 5000 rows in total. An unknown seafood or customer in `upserts` gives 400.
- [ ] 5000 rows fit: this route accepts bodies up to 1 MB, parsed after the session check. Every other route keeps 100 kB.

### Shared
- [ ] Without a session every new route gives 401.
- [ ] Every `UPDATE`, including the one in an upsert, sets `updated_at = now()` and leaves `created_at` alone.
- [ ] One function turns database `bigint` and `numeric` values into numbers and throws when the result is not finite or is beyond `Number.MAX_SAFE_INTEGER`. A stored `9007199254740993` gives 500, never a rounded price.
- [ ] Dates come back exactly as sent, in any process time zone.
- [ ] `transaction(run)` in `database.ts` checks out one client, runs `BEGIN`, `run(client)`, `COMMIT` and returns the result. On any error it rolls back, rethrows the original error and always releases the client; if the rollback fails too, it destroys the client (`release(true)`).
- [ ] A connection lost while checked out never crashes the process, and repeated checkouts add no listeners. `checkoutClient` breaks this today: each call adds a `pool.once('connect')` listener that stays when an idle client is reused. Attach one permanent `error` listener per client in `createPool` instead.
- [ ] One map from constraint name to error code answers known constraint violations: the three `<table>_name_key` give `NAME_TAKEN`; `customers_default_supplier_id_fkey`, `daily_prices_seafood_id_fkey` and `daily_prices_customer_id_fkey` give `INVALID_INPUT`. Any other database error stays a logged 500.

### Follow-ups from the 017 review
- [ ] `/login` returns the page when the app path contains a dot-folder (`sendFile` with `root`).
- [ ] A database error during login leaves no limiter entry when its count is back to 0. Test: a database error at 0 min, five wrong logins at 10 min, still 429 at 16 min.
- [ ] `npm start` sets `NODE_ENV=production`.
- [ ] Any parser or router error with a 4xx `status` gives 400 `INVALID_INPUT`; this replaces the list of `type`s in `handleError` and covers a corrupt gzip body and a malformed `%` in the path.

## Decisions (Opus's call, override if wrong)
- **No maximum range on `GET /api/daily-prices`.** Price history needs 14 days and copying needs 1, but the "previous price" column looks back without limit and the customer page filters prices by any period the user picks. A cap would change behaviour. Mark it `shortcut:` (whole range in memory; page it when the response gets slow).
- **`upserts` and `removals` are separate lists**, not `unitPrice: null` for a removal: `JSON.stringify(NaN)` is `null`, so a frontend bug would delete prices.
- **1 MB and 5000 rows for the price batch.** Copying a day can touch every seafood for every customer, and 100 kB holds only about 600 rows.
- **Select dates with `to_char(..., 'YYYY-MM-DD')` and `bigint` as `text`.** `pg` returns a local-midnight `Date` and a string, PGlite a UTC `Date` and a number. Text is the same in both. Do not change global type parsers.
- **Pass only strings, numbers, booleans and `null` as query parameters**; send the batch as one `JSON.stringify` string read with `jsonb_to_recordset`. `pg` turns a JavaScript array into a Postgres array and PGlite does not, so tests would hide the bug.
- **`createApp(checkDatabase, db)` keeps its signature**; `db` gains `transaction(run)`. `server.ts` passes `{ query, transaction }`, and the default `db` still refuses everything. `transaction` takes an optional second argument, the checkout function, so tests can run the real helper on PGlite.
- **One factory for the three catalog resources** (`catalog.ts`): they differ only by columns and input schema. Column names come from a fixed map, never from the request.
- **`shared.ts` holds the error table, `fail`, the constraint map, number conversion and the id and date schemas.** `fail` moves out of `auth.ts`, since 015 and 016 need it too.
- **Strict zod objects**, so a mistyped field is a 400 and not a silent no-op. Use zod for input only; a failed conversion of stored data is a 500.

## Scope
- May edit:
  - `backend/shared.ts`, `backend/catalog.ts`, `backend/prices.ts` (new)
  - `backend/app.ts`, `backend/auth.ts`, `backend/database.ts`, `backend/server.ts`, `backend/pg.d.ts`
  - `package.json` (only `NODE_ENV=production` in `"start"`)
  - `tests/be-014-*.test.mjs` (new)
- Must not touch: `backend/migrations/`, `backend/migrate.ts`, `backend/create-user.ts`, `frontend/`, `docs/`, existing tests, `package-lock.json`.
- Out of scope: sales, statements, frontend wiring, seed data, backup and import, audit log, deleting catalog rows.

## Tests (written test-first by the area worker)
Worker commits `test(014)` red first; tests are read-only after that commit.
- `tests/be-014-catalog.test.mjs`, `tests/be-014-prices.test.mjs`: real migrations on PGlite and a real session, as in `tests/be-017-auth.test.mjs`, through `app.listen(0, '127.0.0.1')` and `fetch`. `db.transaction` is the real helper with a checkout function that returns the PGlite connection.
- In both files set `process.env.TZ = 'Asia/Ho_Chi_Minh'` first and create PGlite with `pg`'s own parsers: `parsers: { [oid]: pg.types.getTypeParser(oid) }` for 20, 1082, 1184 and 1700. Values then arrive as they do from `pg`, and a shifted date or string price fails the test.
- `tests/be-014-shared.test.mjs`: number conversion, `transaction` (commit, rollback, failed rollback, release) and the four follow-ups. Cover the checkout listeners without a real database, for example by mocking `Pool.prototype.connect` and emitting events.
- Runner setup: none.

## Contract changes
- `GET`, `POST /api/customers`, `/api/suppliers`, `/api/seafood`; `PATCH /api/<resource>/:id`; `GET`, `PUT /api/daily-prices`; shared code `NAME_TAKEN`.

## Boundaries
- Always: run tests before reporting, follow `docs/memory/CONVENTIONS.md`, smallest diff that passes
- Ask first (via `orca orchestration ask`): new dependencies, schema changes, edits outside scope, a test or contract that looks wrong
- Never: connect to Neon; read, copy or print `.env.local`; run `db:migrate`, `db:check`, `user:create`, `test:live`, `dev` or `start`; log an error object, message or request body; edit or delete tests after the red commit; write docs/memory or docs/specs; push or merge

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
