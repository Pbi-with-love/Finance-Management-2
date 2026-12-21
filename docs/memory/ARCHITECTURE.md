# Architecture

## FE (spec 001)
- React 19 + TypeScript + Vite (`root: frontend`), Tailwind 4, shadcn/ui, React Router; `@` -> `frontend/src`.
- `app/` router and layout; `pages/` per route; `components/ui/` (shadcn), `components/shared/`; `lib/` calc, format and keyboard entry navigation (`entryNav.ts`); `mock/` types, data, store.
- Data flow: pages read the in-memory mock store; no API calls or auth yet.

## BE (approved direction 2026-12-22; built by specs 012, 014-016)
- Express 5 + `pg` with plain SQL, zod for input. No ORM: the schema relies on an exclusion constraint, partial unique indexes and `NULLS NOT DISTINCT`, which Prisma cannot express. This replaces Prisma in the product brief.
- Schema: `docs/erd.md`. Migrations are numbered SQL files in `backend/migrations/`, applied by `npm run db:migrate`. Never edit a migration that is merged; add a new one.
- `backend/`: `app.ts` (routes wired from injected dependencies), `database.ts` (pool, transaction helper), one file per resource. Tests run against PGlite, never against Neon.
- JSON is camelCase. Ids are uuid; sales and statements also return `code` (`PK0044`, `BK0001`). Dates are `YYYY-MM-DD` strings, money is integer VND, quantity is a number in kg with at most 3 decimals. `pg` returns `bigint` and `numeric` as strings, so convert in one place.
- The server computes every amount and total; it never trusts amounts from the client. Line amount = `round(net kg * price)`, half up, same as `lineAmount` in the frontend.
- Errors: `{ "error": { "code": "...", "message": "<Vietnamese text>" } }`. 400 invalid input, 404 not found, 409 conflict (duplicate name, locked sale, overlapping period).
- Every write that touches sales or statements runs in one transaction that first takes the same advisory lock, so a sale cannot change while a statement is being closed. One admin uses the app, so serial writes are fine.
- No login (user, 2026-12-13): the server listens on `127.0.0.1` only. Do not deploy the API publicly before access control exists.

### Planned API
| Spec | Resource | Endpoints |
|---|---|---|
| 014 | customers, suppliers, seafood | `GET`, `POST /api/<resource>`; `PATCH /api/<resource>/:id` (name, category, default supplier, active) |
| 014 | daily prices | `GET /api/daily-prices?from&to`; `PUT /api/daily-prices` (batch upsert and delete, all or nothing) |
| 015 | sales | `GET /api/sales?from&to&customerId&supplierId`; `GET`, `PUT`, `DELETE /api/sales/:id`; `POST /api/sales` |
| 016 | statements | `GET /api/statements`; `GET /api/statements/:id`; `POST /api/statements/preview`; `POST /api/statements`; `POST /api/statements/:id/settle`; `POST /api/statements/:id/cancel` |

The dead-seafood tree and the dashboard are derived from sales and statements, so they need no endpoints of their own. Backup and import are not planned yet.
