---
area: fe
depends_on: [008]
parallel_with: []
reads: [docs/memory/CONVENTIONS.md, docs/agents/fe.md]
---

# Spec 009: Text search in statement history

## Goal
On `/statements`, the "Lịch sử chốt sổ" tab can only filter by type and status today. Add a text search on the partner name or the statement code. It ignores diacritics and case, so "chi lan" finds "Chị Lan chợ Bến Thành" and "bk0002" finds BK0002. The search is ANDed with the existing type and status filters.

It also includes one small fix in the sales list ("phiếu khách"). The "Số dòng" count becomes "Số loại", which counts distinct seafood, because one sale can hold the same seafood from two suppliers.

This spec describes the code as it is on main after 006–008.

## Acceptance criteria

### Pure helpers
- [ ] `normalizeVietnamese` moves, unchanged, from `frontend/src/components/shared/EntityCombobox.tsx` to `frontend/src/lib/format.ts` (exported). `EntityCombobox.tsx` re-exports it (`export { normalizeVietnamese } from '@/lib/format'`), so `pages/sales/index.tsx`, `SeafoodCombobox.tsx` and other importers keep working without edits.
- [ ] `frontend/src/lib/calc.ts` exports
  `matchesStatementFilter(s: Statement, f: { query: string; type: 'ALL' | StatementType; status: 'ALL' | StatementStatus }): boolean`
  - It returns false if `f.type !== 'ALL' && s.type !== f.type`, or if `f.status !== 'ALL' && s.status !== f.status`.
  - With `q = normalizeVietnamese(f.query)`, an empty `q` matches. Otherwise it returns true when `normalizeVietnamese(s.partyName).includes(q)` or `normalizeVietnamese(s.id).includes(q)`.
  - `calc.ts` imports it as `./format.ts`, a relative `.ts` import like its existing `addDays` import, so `node --test` can load it.

### History tab (`frontend/src/pages/statements/index.tsx`)
- [ ] Add `const [search, setSearch] = useState('')`.
- [ ] The `FilterBar` gets `<SearchInput value={search} onChange={setSearch} placeholder="Tìm theo tên đối tác hoặc mã BK…" />` as its first child, used the way `pages/partners/index.tsx` uses it.
- [ ] `filteredStatements` filters with `matchesStatementFilter(s, { query: search, type: typeFilter, status: statusFilter })`, and `search` is added to its `useMemo` deps. Sorting does not change.
- [ ] `FilterBar` `onReset` also calls `setSearch('')`.
- [ ] When nothing matches, the existing `DataTable` empty state shows. No new empty state is added.

### Sales list (`frontend/src/pages/sales/index.tsx`)
- [ ] The `items` column header (line ~270) and the mobile card label `Số dòng: ` (line ~437) become `Số loại` and `Số loại: `.
- [ ] Both values show `new Set(row.items.map((i) => i.seafoodId)).size` in place of `row.items.length`.
- [ ] "Số dòng" in `pages/dead-seafood` and `pages/statements` stays as it is.

## Decisions (Opus's call, override if wrong)
- **`normalizeVietnamese` moves to `lib/format.ts` and is re-exported from `EntityCombobox`.** `EntityCombobox.tsx` imports React and `@/` aliases, so `node --test` cannot import it. Moving the helper keeps a single copy, and the re-export means no caller has to change.
- **The predicate lives in `lib/calc.ts`.** The other statement helpers (`findOverlappingStatement`, `activeStatementFor`) are there and tests already import it. One function holds all three filters, so the AND logic is tested and not only the text match.
- **Only `partyName` and `id` are matched.** That is what the user asked for. Totals and dates are left out.
- **There is no debounce.** The list is a small in-memory mock, and the sales and partners pages do not debounce either.
- **"Số loại" is computed inline in the sales page, with no helper and no test.** It is a one-expression display change. The Playwright flow checks it.
- **No glossary or contract change.** It is a UI-only filter on mock data.

## Scope
- May edit:
  - `frontend/src/lib/format.ts`
  - `frontend/src/lib/calc.ts`
  - `frontend/src/components/shared/EntityCombobox.tsx` (only to replace the function body with the re-export)
  - `frontend/src/pages/statements/index.tsx`
  - `frontend/src/pages/sales/index.tsx` (only the "Số loại" change)
  - `tests/fe-009-statement-history-search.test.mjs` (new)
- Must not touch:
  - other `frontend/src/components/**` (including `SearchInput`, `FilterBar`)
  - other pages (including the "Số dòng" text in `pages/dead-seafood`)
  - `frontend/src/mock/**`
  - existing tests
  - `package.json`
  - `backend/`, `docs/`

## Tests (written test-first by the area worker)
Worker commits `test(009)` red first; tests are read-only after that commit. No existing test changes.
- New `tests/fe-009-statement-history-search.test.mjs` (`node:test`), importing `matchesStatementFilter` from `../frontend/src/lib/calc.ts` and `normalizeVietnamese` from `../frontend/src/lib/format.ts`. Use inline `Statement` fixtures, e.g. `{ id: 'BK0002', type: 'CUSTOMER', status: 'CLOSED', partyName: 'Chị Lan chợ Bến Thành', … }` and `{ id: 'BK0003', type: 'SUPPLIER', status: 'SETTLED', partyName: 'Xưởng Đông Hải', … }`.
  1. **Name without diacritics.** `'chi lan'`, `'CHỢ BẾN'` and `'ben thanh'` match BK0002. `'dong hai'` matches the supplier fixture (đ→d). `'chi lam'` does not match.
  2. **Code.** `'bk0002'`, `'BK0002'` and `'0002'` match BK0002. `'bk0003'` does not match BK0002.
  3. **AND with filters.** `query 'chi lan'` with `type 'SUPPLIER'` gives false. `query 'chi lan'` with `status 'SETTLED'` gives false. `query 'chi lan'` with `type 'CUSTOMER'` and `status 'CLOSED'` gives true.
  4. **Empty query.** `''` and `'   '` with `'ALL'`/`'ALL'` match every fixture. An empty query with `type 'SUPPLIER'` keeps only the supplier fixture.
  5. **Helper moved.** `normalizeVietnamese('  Đông Hải ')` returns `'dong hai'`.
- Runner setup: none (`npm test` runs `tests/*.test.mjs`).

## Contract changes
- none (FE only, mock data)

## Boundaries
- Always: run tests before reporting, follow `docs/memory/CONVENTIONS.md`, smallest diff that passes, Vietnamese UI text, the existing `SearchInput`/`FilterBar` components.
- Ask first (via `orca orchestration ask`): new dependencies, edits outside `May edit`, a test that looks wrong.
- Never:
  - edit tests after the red commit, or edit existing tests
  - change `normalizeVietnamese`'s behavior
  - change the sort order or the columns of the history table
  - write `docs/memory` or `docs/specs`
  - commit secrets, push or merge

## Open questions
- None blocking. Default taken: the search matches only partner name and statement code. Adding totals or dates later is a one-line change in the predicate.

## Commands
- Test: `npm test && npm run build`
- Run: `npm run dev:web` (Vite on `127.0.0.1:5901`). Check first with `lsof -nP -iTCP:5901 -sTCP:LISTEN`. In a fresh worktree, run `npm ci` first.

## Playwright
UI flows to verify with `playwright-cli` at 1440x900 and 390x844, after resetting the demo data. Screenshots go to `artifacts/screenshots/009/<flow>-<width>.png`.
1. **Name search.** Open `http://127.0.0.1:5901/statements` → "Lịch sử chốt sổ" → type `chi lan`. Only the statements of "Chị Lan chợ Bến Thành" are listed.
2. **Code search.** Clear the box and type `bk0002`. Only BK0002 is listed.
3. **AND with filters.** With `chi lan` typed, set the type to "Xưởng" (supplier). The empty state shows. Set the type back to all, and the customer's rows return.
4. **Reset.** Click the FilterBar reset button. The search box is empty, both selects show "Tất cả…", and every statement is listed.
5. **Other searches still work.** On `/sales`, the existing search still finds a customer typed without diacritics (proves the re-export).
6. **Số loại.** On `/sales`, the column header reads "Số loại". For a sale that has the same seafood from two suppliers (create one if the seed has none), the number is lower than its item row count. At 390 px, the mobile card reads "Số loại: N".

## Evidence required in worker_done (one consolidated report)
- Files changed + commit sha
- Per-subtask evidence (each implementer, tester)
- Test-commit SHA; test output re-run by the worker lead (command + pass/fail counts)
- Playwright screenshots/paths (if UI)
- Open issues / assumptions

## Failure semantics
Non-zero test exit or a test changed after the red commit = Task failed (not a deliverable).
