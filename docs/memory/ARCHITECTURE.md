# Architecture

## FE (spec 001)
- React 19 + TypeScript + Vite (`root: frontend`), Tailwind 4, shadcn/ui, React Router; `@` -> `frontend/src`.
- `app/` router and layout; `pages/` per route; `components/ui/` (shadcn), `components/shared/`; `lib/` calc, format and keyboard entry navigation (`entryNav.ts`); `mock/` types, data, store.
- Data flow: pages read the in-memory mock store; no API calls or auth yet.

## BE
TBD.
