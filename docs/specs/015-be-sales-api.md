---
area: be
depends_on: [014]
parallel_with: []
reads: [docs/memory/ARCHITECTURE.md, docs/memory/CONTRACTS.md, docs/memory/CONVENTIONS.md, docs/agents/be.md]
---

# Spec 015: Sales API

## Goal
Serve sales with their items from PostgreSQL, with the rules the mock store applies today plus one new rule: a sale cannot be dated inside a closed customer statement period. Paths, bodies, codes and messages are in `CONTRACTS.md` ("Sales"). Reuse from 014, do not redefine: `transaction`, `fail` and the error table, the constraint map, `dbNumber`, and the `id` and `date` schemas.

## Acceptance criteria

### Read
- [ ] `GET /api/sales` returns sales with all their items, newest first (`sale_date`, then `sale_no`, both descending). Items are in `position` order.
- [ ] `from`, `to`, `customerId` and `supplierId` are each optional and combine with AND. `from` and `to` are inclusive. `supplierId` keeps sales with at least one line of that supplier and still returns all their lines. An unknown id gives an empty list.
- [ ] An invalid or repeated parameter, an unknown one, or `from > to` gives 400.
- [ ] `GET /api/sales/:id` returns one sale. On `GET`, `PUT` and `DELETE`, an unknown id or one that is not a uuid gives 404.
- [ ] `code` is `PK` plus `sale_no` padded to at least 4 digits: 44 is `PK0044`, 12345 is `PK12345`.
- [ ] Line `amount` = `round((sold - dead) * price)`, half up, exact: 0.5 kg at 1 VND is 1, 1.005 kg at 1000 VND is 1005. `totalAmount` is the sum of the line amounts.
- [ ] `isLocked` is true when any line is in an active statement (`statement_items.released_at IS NULL`), CUSTOMER or SUPPLIER, closed or settled. A cancelled statement does not lock.

### Create and update
- [ ] `POST` creates the sale and its items (201). `PUT` replaces customer, date, note and all items, keeps `id`, `code` and `createdAt`, and sets `updated_at = now()`. Both are all or nothing and return the saved sale.
- [ ] `items` has at least one line. The order sent is the order returned. The same seafood may appear twice.
- [ ] `soldQuantity` > 0 and at most 999999999.999; `0 <= deadQuantity <= soldQuantity`; both at most 3 decimals. `0.001` and `0.3` pass; `0.0004`, `1.2345`, `"1"` and `null` give 400. `unitPrice` is a safe integer >= 0.
- [ ] A sale whose sum of `soldQuantity * unitPrice` is above `Number.MAX_SAFE_INTEGER` gives 400 and saves nothing, so a saved sale never breaks the list.
- [ ] `note` is trimmed and an empty one becomes `null`. Line breaks are kept; a NUL character gives 400.
- [ ] A field the contract does not list, such as `amount` or `code`, gives 400.
- [ ] An unknown customer, supplier or seafood gives 400. Inactive ones are accepted, as today.

### Lock and closed period
- [ ] `PUT` and `DELETE` on a locked sale give 409 `SALE_LOCKED`, each with its own message, and change nothing. This check comes before the closed-period check.
- [ ] `DELETE` removes an unlocked sale and its items (204). A sale whose only statement was cancelled can be edited and deleted, and the cancelled statement keeps its lines.
- [ ] `POST` gives 409 `PERIOD_CLOSED` when `saleDate` is inside a CLOSED or SETTLED customer statement of that customer, first and last day included, even if that statement holds none of the sale's lines. The day after, another customer, and a CANCELLED statement are fine.
- [ ] `PUT` applies the same check to the new customer and date, but only when one of them changes. An unlocked sale already inside a closed period can still have its lines and note edited.
- [ ] The message names the date and the statement: `Ngày 05/12/2026 đã nằm trong bảng kê BK0001. Vui lòng chọn ngày thuộc kỳ sau.`
- [ ] A closed supplier statement does not block a sale or a dead quantity in its period (see Open questions).

### Shared
- [ ] `lockSalesAndStatements(client)` in `shared.ts` runs `SELECT pg_advisory_xact_lock($1)` with one fixed key other than the migration's `12001`. `POST`, `PUT` and `DELETE` call it as the first query after `BEGIN`, before any read. 016 reuses it.
- [ ] A refusal found inside a transaction is thrown, so it rolls back, and `handleError` answers it with its code and message. 016 reuses this too.
- [ ] Without a session every new route gives 401.

## Decisions (Opus's call, override if wrong)
- **The list returns full items and has no required range or paging.** The sales page, the dead-seafood tree and the partner pages show all dates by default and read the lines. Mark it `shortcut:` (everything in memory; page it when the response gets slow).
- **Text and seafood filters, kg totals and dashboard sums stay in the frontend**, which already computes them from the items.
- **Read a sale and its items in one SQL statement**, so a list never mixes two states. If it uses `json_agg`, cast `bigint` and `numeric` to text inside the JSON: `JSON.parse` would round them before `dbNumber` can refuse them.
- **Compute amounts in SQL `numeric`.** Exact, and `round` matches `lineAmount` for values >= 0.
- **`PUT` deletes the old lines and inserts the new ones**, so line ids change. Only released statement lines can point at them, and the schema sets those to `NULL`.
- **Pad codes in JavaScript.** SQL `lpad` cuts `12345` to 4 digits. One helper serves `PK` here and `BK` in 016.
- **`fail` takes an optional message** for the texts that hold a date and a statement code; codes and statuses stay in the one table.
- **`sale_no` may skip numbers and never reuses one** after a delete. This comes from the identity column of 012.

## Scope
- May edit:
  - `backend/sales.ts` (new)
  - `backend/shared.ts` (lock, thrown refusal, code helper, two error codes, three foreign keys: `sales_customer_id_fkey`, `sale_items_supplier_id_fkey`, `sale_items_seafood_id_fkey` -> `INVALID_INPUT`)
  - `backend/app.ts` (routes and `handleError`)
  - `tests/be-015-*.test.mjs` (new)
- Must not touch: `backend/migrations/`, other `backend/` files, `frontend/`, `docs/`, existing tests, `package.json`, `package-lock.json`.
- Out of scope: statement endpoints (016), frontend wiring, dashboard endpoint, import and backup, audit log.

## Tests (written test-first by the area worker)
Worker commits `test(015)` red first; tests are read-only after that commit.
- `tests/be-015-sales.test.mjs`: set up as `tests/be-014-prices.test.mjs` does (time zone, `pg` parsers, migrations on PGlite, real session, real `transaction`). Insert statements and their items by SQL. Send requests one at a time, since PGlite has one connection.
- PGlite cannot show two writers waiting. Record the queries the transaction client receives and assert that the lock comes first for all three writes.
- Runner setup: none.

## Contract changes
- `GET`, `POST /api/sales`; `GET`, `PUT`, `DELETE /api/sales/:id`; codes `SALE_LOCKED` and `PERIOD_CLOSED`.

## Boundaries
- Always: run tests before reporting, follow `docs/memory/CONVENTIONS.md`, smallest diff that passes
- Ask first (via `orca orchestration ask`): new dependencies, schema changes, edits outside scope, a test or contract that looks wrong
- Never: connect to Neon; read, copy or print `.env.local`; run `db:migrate`, `db:check`, `user:create`, `test:live`, `dev` or `start`; log an error object, message or request body; edit or delete tests after the red commit; write docs/memory or docs/specs; push or merge

## Open questions
- **For the user, does not block the worker: should a closed supplier statement also block new dead quantity in its period?** Default: no, as today. The gap: dead crab entered late in that period is still deducted from the customer, but it cannot be claimed from the supplier unless the statement is cancelled and closed again, which is impossible once it is settled. Blocking would close the gap, but the user could then not save a sale with its real date and dead quantity, even when the customer's period is open.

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
