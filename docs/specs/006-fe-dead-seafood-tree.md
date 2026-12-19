---
area: fe
depends_on: [003]
parallel_with: []
reads: [docs/memory/CONVENTIONS.md, docs/agents/fe.md, docs/feedback/2026-12-19-dead-seafood.md, docs/feedback/img/feedback.jpeg, docs/feedback/2026-12-19-dead-seafood-mockup.html]
---

# Spec 006: Dead seafood tab 2 as a supplier tree (like the handwritten sheet)

## Goal
On `/dead-seafood`, tab 2 "Phiếu cua chết của xưởng" (`TabsContent value="records"` in `frontend/src/pages/dead-seafood/index.tsx`) loses its `DataTable`. In its place goes a read-only tree, **Xưởng -> Ngày ghi nhận -> Khách -> dòng**, that reads like the customer's handwritten sheet "A Cốt Cua Chết" (`docs/feedback/img/feedback.jpeg`). Each line reads `<SL> <tên hải sản> × <đơn giá> nghìn/kg = <thành tiền>`. Each day has a "Cộng", each supplier a "Tổng", and a grand total card sits above the tree. Tab 1 is not changed.

The mockup `docs/feedback/2026-12-19-dead-seafood-mockup.html` is a layout reference only. Its data and the grade name "tố" are not app data: every seafood name comes from the app catalog (`Cua đơn`, `Cua gạch`, `Cua y`, ...).

## Acceptance criteria
- [ ] A new pure module `frontend/src/pages/dead-seafood/deadTree.ts` exports `buildDeadTree(db, filter)` and `MANUAL_GROUP_LABEL = '(Ghi tay)'`. It uses relative `.ts` imports such as `../../lib/calc.ts`, the way `allocation.ts` does, so `node --test` can import it.
  - `db: Pick<Db, 'seafoodDead' | 'seafoodDeadItems' | 'saleItems' | 'sales' | 'customers' | 'suppliers' | 'seafood'>`
  - `filter: { supplierId: string | null; from: string | null; to: string | null }`, where `from`/`to` are inclusive ISO dates compared against `recordDate`. `null` means no limit.
  - Returns `{ suppliers: DeadTreeSupplier[]; total: number }`, where:
    - `DeadTreeSupplier = { supplierId, name, total, days: DeadTreeDay[] }`
    - `DeadTreeDay = { date, total, customers: DeadTreeCustomer[] }`
    - `DeadTreeCustomer = { customerId: string | null, name, lines: DeadTreeLine[] }`, with `customerId: null` for the manual group
    - `DeadTreeLine = { recordId, seafoodName, quantity, unitPrice, amount }`
- [ ] Line rule: each `SeafoodDeadItem` of a record is one line. The customer is `saleItem -> sale -> customerId`, `quantity = allocatedQuantity`, `unitPrice = record.unitPrice` and `amount = lineAmount(quantity, unitPrice)`. `seafoodName` is the catalog name of `record.seafoodId`, falling back to the id.
- [ ] A record with no allocations (manual) is one line under the customer node `{ customerId: null, name: '(Ghi tay)' }`, with `quantity = record.deadQuantity`.
- [ ] Customers with no line are absent. No node ever shows 0 or "không".
- [ ] Order:
  - suppliers by name
  - days ascending
  - customers by name, with `(Ghi tay)` always last in its day
  - lines by `recordId`, then by allocation id
  - Names compare with `localeCompare(…, 'vi')`.
- [ ] Totals: `day.total` = sum of `lineAmount(record.deadQuantity, record.unitPrice)` over the records of that supplier and day. `supplier.total` = sum of its days, and `total` = sum of its suppliers. So the grand total equals the sum of record amounts in the filter, which is the amount statements use.
- [ ] Filtering by supplier and/or date range drops records outside the filter. Days and suppliers left with no records are absent.
- [ ] Tab 2 UI:
  - **Filters.** Tab 2 gets a `FilterBar` with `SupplierCombobox` (`includeInactive`, placeholder "Tất cả xưởng") and `DateRangePicker` (`presets`), plus reset. Use new tab-2-only state, so tab 1 filters stay independent.
  - **Grand total.** One card above the tree shows "Tổng" = `formatVnd(tree.total)`. Reuse `FinancialSummary`.
  - **Supplier node.** Shows the supplier name and "Tổng <formatVnd>". It is collapsible with `@/components/ui/collapsible` (same import as `pages/statements`) and opens by default.
  - **Day node.** Shows `formatDate(date)` and "Cộng <formatVnd>". Collapsible, open by default.
  - **Customer node.** Shows the customer name (or `(Ghi tay)`) followed by its lines. Not collapsible.
  - **Line.** `formatQuantity(quantity)` `seafoodName` `×` `formatPriceThousands(unitPrice)` `nghìn/kg =` `formatVnd(amount)`, with numbers `tabular-nums`. The record code (`CC0001`) follows as a small muted tag. The line has no click, link, eye icon or expand.
  - **Empty.** An empty tree (no records, or the filter matches nothing) shows the existing `EmptyState` with its "Tạo phiếu thủ công" action.
  - **Mobile (<lg).** Same tree with smaller indentation, no table and no horizontal scroll at 390px. The sticky action bar and the header create buttons stay as they are.
- [ ] Removed from this page along with the table: `tab2Columns`, `renderTab2MobileCard`, `renderDeadRecordExpanded`, the record delete button and its `DeleteDialog`, `deleteTarget` / `handleDeleteConfirm` / `deleteBlockedStmt`, `mobileExpandedIds` / `toggleMobileExpand`, the settlement badge (`SettlementStatusBadge`, `SETTLEMENT_BADGE`) and the linked-orders column. Remove `sortedDeadRecords` / `deadItemsByDeadId` and any import only these used, if nothing else needs them. `deleteSeafoodDead` in the store stays.
- [ ] Tab 1, both create dialogs and `frontend/src/mock/*` are unchanged. `npm test && npm run build` pass, including `fe-001-mock`, `fe-003-*`, and the existing `fe-004`/`fe-005` tests.

## Decisions (Opus's call, override if wrong)
- **No remainder case.** A linked record's allocations always sum to its `deadQuantity`. `createSeafoodDead` in `mock/store.tsx` throws otherwise, and `fe-001-mock` asserts it for the seed. So a record is either fully split across customers or fully manual. Handling a remainder would be code for an impossible state.
- **Totals come from record amounts, not from summed line amounts.** That keeps "Tổng" equal to the statement amount (`buildStatementLines` uses `lineAmount(deadQuantity, unitPrice)`). Per-line rounding can differ from that by under 1 ₫ per line, and only when a price is not a multiple of 1.000 ₫. The seed has none.
- **No mock edit.** `createSeedDb` already gives XU001 one day (CC0001) with two customers (KH004 and KH005, 1,5 kg each) and a manual record (CC0006, XU002). Checked for today = 2026-12-13, 2026-12-19, 2027-01-05 and 2027-03-01.
- **Line seafood comes from the record (`record.seafoodId`).** The store makes every allocation match the record's seafood. One record has one price, so this is the sheet's `qty grade × price`.
- **Tab 2 filters are supplier and date range only.** Tab 2 has no filters today. The plan asks for these two. Customer, seafood and status filters are out.
- **Filter dates match `recordDate`, not sale date.** The tree is grouped by the record's date.
- **No GLOSSARY entry.** `(Ghi tay)` is a display label, so it lives in a constant in `deadTree.ts`.

## Scope
- May edit:
  - `frontend/src/pages/dead-seafood/index.tsx`
  - `frontend/src/pages/dead-seafood/deadTree.ts` (new)
  - `frontend/src/pages/dead-seafood/DeadTree.tsx` (new, optional: the tree component, if the lead wants it out of `index.tsx`)
  - `tests/fe-006-dead-tree.test.mjs` (new)
- Must not touch:
  - `frontend/src/mock/*`
  - `frontend/src/lib/*`
  - `frontend/src/components/**`
  - `frontend/src/pages/dead-seafood/allocation.ts` and `AllocationTable.tsx`
  - any other page
  - existing tests, `package.json`
  - `backend/`, `docs/`

## Tests (written test-first by the area worker)
Worker commits `test(006)` red first; tests are read-only after that commit.
- `tests/fe-006-dead-tree.test.mjs` (`node:test` plus `node:assert/strict`, pattern of `tests/fe-003-allocation.test.mjs`, with an inline fixture db). Cover:
  1. **Grouping and order.** Two suppliers given in reverse name order. One supplier has two days given in descending order. One day has 3 customers out of name order plus a manual record. Expect suppliers by name, days ascending, customers by name, then `(Ghi tay)` last.
  2. **Lines.** A record allocated to 2 customers gives 2 lines, each with `allocatedQuantity`, the record `unitPrice`, `lineAmount` and the catalog `seafoodName` (for example `Cua đơn`).
  3. **Manual record.** It gives one line under `customerId: null`, name `(Ghi tay)`, with `quantity = deadQuantity`.
  4. **Totals.** `day.total`, `supplier.total` and `total` equal the sum of `lineAmount(deadQuantity, unitPrice)` per record. Include one price that is not a multiple of 1000 to pin the record-based rule.
  5. **Filter.** `supplierId` and inclusive `from`/`to` remove records. Empty days and suppliers disappear, and an all-excluding filter returns `{ suppliers: [], total: 0 }`.
  6. **Seed.** `buildDeadTree(createSeedDb('2026-12-19'), no filter)` has a day with ≥2 customers and a `(Ghi tay)` group, and its `total` equals the sum of record amounts.
- Runner setup: none (`npm test` already runs `tests/*.test.mjs`).

## Contract changes
- none (FE only, mock store)

## Boundaries
- Always: run tests before reporting, follow `docs/memory/CONVENTIONS.md`, smallest diff that passes, Vietnamese UI text, existing formatters and components only.
- Ask first (via `orca orchestration ask`): new dependencies, edits outside `May edit`, any change to mock data or store, a test or contract that looks wrong.
- Never:
  - edit or delete tests after the red commit
  - write `docs/memory` or `docs/specs`
  - invent seafood/grade names such as "tố"
  - add a Tree/Table toggle, row click, detail view or delete back
  - commit secrets, push or merge

## Open questions
- None blocking. Default taken: deleting a dead record is no longer possible from the UI, which the user accepted. If it is wanted later, it becomes a new spec.

## Commands
- Test: `npm test && npm run build`
- Run: `npm run dev:web` (Vite on `127.0.0.1:5901`). Check first with `lsof -nP -iTCP:5901 -sTCP:LISTEN`. In a fresh worktree, run `npm ci` first.

## Playwright
UI flows to verify with `playwright-cli` at 1440x900 and 390x844. Screenshots go to `artifacts/screenshots/006/<flow>-<width>.png`.
1. **Tree.**
   - Open `http://127.0.0.1:5901/dead-seafood` and click the tab "Phiếu cua chết của xưởng".
   - The page shows a "Tổng" card, then supplier nodes in name order, each with "Tổng". Days are ascending, each with "Cộng".
   - The XU001 day of CC0001 lists 2 customers, each with a line such as `1,5 kg Cua gạch × 195 nghìn/kg = 292.500 ₫` plus a `CC0001` tag.
   - The XU002 day of CC0006 shows `(Ghi tay)`.
   - There is no table, no delete button and no status badge. At 390px there is no horizontal scroll.
2. **Collapse.** Click a supplier header: its days hide. Click again: they show. Do the same with a day header.
3. **Filter.**
   - Choose supplier XU002: only XU002 remains, and the "Tổng" card equals XU002's "Tổng".
   - Set a date range that excludes everything: the empty state with "Tạo phiếu thủ công" shows.
   - Reset: the full tree returns.
4. **Create still works.** "Tạo phiếu thủ công": create a manual record for today. It appears under today's day in `(Ghi tay)`, and the totals grow by its amount.
5. **Tab 1 unchanged.** The "Hàng chết từ khách" tab still shows its table and filters.

## Evidence required in worker_done (one consolidated report)
- Files changed + commit sha
- Per-subtask evidence (each implementer, tester)
- Test-commit SHA; test output re-run by the worker lead (command + pass/fail counts)
- Playwright screenshots/paths (if UI)
- Open issues / assumptions

## Failure semantics
Non-zero test exit or a test changed after the red commit = Task failed (not a deliverable).
