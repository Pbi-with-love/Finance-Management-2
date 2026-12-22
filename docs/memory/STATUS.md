# Status

Topic: TBD

## Done
- 001 fe-foundation (FE only, mock data): app shell, routes, shared components, mock store, calc/format libs. Merged 910decd; e2e verification not run yet.
- 002 fe-pricing-sales (FE only, mock data): /prices, /sales, /sales/create, /sales/:id. Merged 8e9530f; e2e verification not run yet.
- 003 fe-deadfood-statements (FE only, mock data): /dead-seafood and /statements. Merged 18095ae; e2e verification not run yet. Follow-up: late items widen the statement period (needs a closeStatement option).
- 004 fe-overview-catalog (FE only, mock data): /dashboard, /partners with both detail views, /seafood, /backup (import/export/restore visual only). Merged bcbb130; e2e verification not run yet.
- 005 fe-keyboard-entry (FE only): keyboard-first data entry (`lib/entryNav.ts`) across forms and price tables. Merged ab398d7; e2e verification not run yet.
- 006 fe-dead-seafood-tree (FE only): /dead-seafood reworked as a tree view (`DeadTree.tsx`, `deadTree.ts`). Merged 5018e75; e2e verification not run yet.
- 007 fe-remove-allocation (FE only): allocation, CC dead records and related badges removed (customer feedback 2); dead-seafood page is the tree built straight from sold items with dead qty. Merged 6651829; e2e not run.
- 008 fe-statement-no-overlap (FE only): statements of the same partner may not overlap in period; dead-seafood tree adjusted. Merged 536b533; e2e not run.
- 009 fe-statement-history-search (FE only): text search (name/BK code, diacritic-insensitive) in statement history; sales list "Số dòng" -> "Số loại". Merged 975a0e9; e2e not run.
- 010 fe-statement-preview-so-loai (FE only): "Số dòng" -> "Số loại" in statement previews (dead-seafood and statements pages). Merged 1423284; e2e not run.
- 011 fe-sale-ledger (FE only): sale form at >= 1280px is a ledger grouped by supplier (`SaleItemsLedger.tsx`, `saleLedger.ts`); cards unchanged below. Merged cab5758; e2e not run.
- 012 be-db-schema (BE only): `backend/migrations/001_init.sql` (schema of `docs/erd.md`) and the runner `npm run db:migrate`, tested on PGlite. Merged 4521525.
- 013 fe-default-supplier (FE only, mock data): optional default supplier per customer, prefilled on new sales. Merged 3751021; e2e not run.
- 017 be-auth (BE only): login, logout, `/api/auth/me`, a session check on every `/api` route, `npm run user:create` (`backend/migrations/002_auth.sql`). Merged 7bf7af9.
- 018 fe-login (FE only): `/login`, session guard and logout on top of the 017 auth API; business data is still mock. Merged 366e6c2. Integrate passed on 2026-12-22 against the real `createApp` on PGlite in a browser, NOT on Neon (login, reload, logout, Back, expired session, lockout, API down and retry). Pushing `main` makes the static Vercel site show only the server-unreachable screen until the API is deployed.
- 014 be-catalog-prices-api (BE only): customers, suppliers, seafood and daily-prices endpoints, plus the four 017 review follow-ups. Merged f97127f; after the merge `npm test` 131/131, `tsc` and build pass. Tested without Neon.
- 015 be-sales-api (BE only): sales list, detail, create, replace and delete, with statement locks, the closed customer period and rule B (no added dead quantity in a closed supplier period; user decision 2026-12-22, may change later). Merged eb271d3; after the merge `npm test` 145/145, `tsc` and build pass. Tested without Neon.
- 016 be-statements-api (BE only): statement list, detail, close, settle and cancel (`backend/statements.ts`). Merged b646e2f; after the merge `npm test` 154/154, `tsc` and build pass. Tested without Neon.
- 019 be-price-lock (BE only): all price writes take one advisory lock (`12003`), so overlapping `PUT /api/daily-prices` no longer deadlock; fixed "xưởng Xưởng" in the supplier `PERIOD_CLOSED` message. Merged 5b940b5; after the merge `npm test` 158/158, `tsc` and build pass. The orchestrator's parallel check on a local PostgreSQL 17 passed on 1fb820c (160/160 overlapping saves returned 200; before the fix 89/160 failed).
- 020 be-sale-conflict (BE only): `PUT` and `DELETE /api/sales/:id` require the sale's `updatedAt`; a sale changed since it was opened is refused with 409 `SALE_CHANGED`. No migration was needed. Merged c13ec30; after the merge `npm test` 165/165, `tsc` and build pass. The orchestrator's parallel check on a local PostgreSQL 17 passed on 8f6abb7 (60 rounds of 8 parallel saves and 60 rounds of save against delete: exactly one succeeded every time). Tested without Neon. Frontend wiring is still on hold.
- 2026-12-22: the whole backend was checked end to end through the real server on a local PostgreSQL 17 (not Neon).

## Database
- `001_init.sql` and `002_auth.sql` were applied to the real Neon database on 2026-12-22 by the orchestrator with the user's approval (it was empty before; PostgreSQL 18.7; `lower()` handles Vietnamese capitals). No account has been created yet as far as we know.

## In progress
-

## On hold
- Frontend wiring to the backend APIs is on hold by the user's decision (2026-12-22).

## Blockers
-

## Factory
- 2026-12-13: factory roles: BE Codex Astra (decides) + Terra (tests), FE Neon (design) + Hydrogen (UI), Opus plan/spec/review, Sonnet ship/integrate. Not yet smoke-tested.
