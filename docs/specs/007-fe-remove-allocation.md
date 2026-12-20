---
area: fe
depends_on: [006]
parallel_with: []
reads: [docs/memory/CONVENTIONS.md, docs/memory/GLOSSARY.md, docs/agents/fe.md, docs/feedback/2026-12-20-remove-allocation.md]
---

# Spec 007: Remove allocation; the dead-seafood tree reads sale items and creates supplier statements

## Goal
Allocation goes away completely: dead records (`CC…`), their allocations, tab 1 "Hàng chết từ khách", both create dialogs, and every allocation or settlement badge. The code is deleted, not hidden. `/dead-seafood` becomes only the 006 tree (**Xưởng → Ngày bán → Khách → dòng**), and it now reads sale items with dead quantity > 0. In each supplier node the user types a dead price per seafood type. The price is not saved. Totals show only when every line is priced, and from there the user creates a supplier statement that stores those prices. Customer statements stay as they are: (sold − dead) × price.

## Acceptance criteria

### Data model and lib
- [ ] Removed from `frontend/src/mock/types.ts`:
  - the types `AllocationState`, `SettlementState`, `SeafoodDead` and `SeafoodDeadItem`
  - `Db.seafoodDead` and `Db.seafoodDeadItems`
  - `StatementItem.seafoodDeadId`
- [ ] `frontend/src/lib/calc.ts`:
  - Removed: `allocatedQuantity`, `allocationState`, `saleSettlementState` and `deadSettlementState`.
  - New signature: `activeStatementFor(db, target: { saleItemId: string; type?: StatementType })`. Without `type` it matches an active (not released, not CANCELLED) statement of any type, as today. With `type`, it matches only statements of that type.
  - `buildStatementLines(db, params)`:
    - `db` becomes `Pick<Db, 'sales' | 'saleItems' | 'seafood' | 'statements' | 'statementItems'>`.
    - `params` gains `prices?: Record<string, number>`, a map of seafoodId to VND/kg.
    - **CUSTOMER:** output is unchanged. The exclusion check becomes `activeStatementFor(db, { saleItemId, type: 'CUSTOMER' })`.
    - **SUPPLIER:** the lines are the sale items with `supplierId === partyId`, `deadQuantity > 0`, sale date in `[startDate, endDate]`, and no active **SUPPLIER** statement (`type: 'SUPPLIER'`). They are sorted by sale date, then by item id. Each line is `{ saleItemId: item.id, transactionDate: saleDate, seafoodName: <catalog name>, quantity: item.deadQuantity, deadQuantity: 0, unitPrice: prices[item.seafoodId], amount: lineAmount(quantity, unitPrice) }`. If any eligible line has no price (`> 0`), it throws `Error('Chưa nhập đủ giá cua chết')`.
- [ ] `frontend/src/lib/format.ts`: remove `labels.allocation`, `labels.settlement` and `labels.manualDeadRecord`. Keep `statementStatus`, `statementType`, `category` and `priceSource`.
- [ ] `frontend/src/pages/sales/saleLogic.ts`: `saleLockReason` drops the allocation branch and takes `Pick<Db, 'saleItems' | 'statements' | 'statementItems'>`. A sale whose item is in an active statement of **either** type returns `'Phiếu đã chốt bảng kê'`.
- [ ] `frontend/src/pages/dashboard/metrics.ts`:
  - Removed: `deadCompensation`, `unallocated`, `unallocatedBySupplier` and `totalUnallocated`.
  - `supplierStats(db: Pick<Db, 'sales' | 'saleItems'>, supplierId)` returns `{ customersServed, deadRecorded }`. `deadRecorded` is the sum of `deadQuantity` over that supplier's sale items, summed in integer grams.
- [ ] Deleted:
  - `frontend/src/pages/dead-seafood/allocation.ts`
  - `frontend/src/pages/dead-seafood/AllocationTable.tsx`
  - `frontend/src/pages/statements/statement.ts` (holds `lateLines` and `unallocatedKg`)

### Store and seed
- [ ] `frontend/src/mock/store.tsx`:
  - Removed: `SeafoodDeadInput`, `createSeafoodDead`, `deleteSeafoodDead`, the `seafoodDeadItems` checks in `updateSale`/`deleteSale`, and the `seafoodDead*` keys in `importData`.
  - `closeStatement` input gains `prices?: Record<string, number>` and passes it to `buildStatementLines`. The items it writes have no `seafoodDeadId`.
- [ ] `frontend/src/mock/data.ts`:
  - **Dead records.** All dead-record seeding goes.
  - **Extra sale.** After the sales loop, add one sale `PK0043`:
    - Take the **latest** existing sale item with `deadQuantity > 0` (largest sale date, then the largest item id). Call it the source.
    - `PK0043` gets the same sale date as the source and the first active customer by id that differs from the source sale's customer.
    - It has one item `PK0043-1` with the same `supplierId` and `seafoodId` as the source, `soldQuantity: 3`, `deadQuantity: 0.5`, and a price from `findDailyPrice`, falling back to the seafood base price, as the loop does.
    - The result: one supplier and day has ≥2 customers with dead quantity. That date is after every seeded statement's end date for `today = 2026-12-13` and `2026-12-19`.
  - **Supplier statement.** `BK0003` (SUPPLIER, XU001, CLOSED) is rebuilt on the new SUPPLIER rule with `prices` = each seafood's seed base price. It must still have ≥1 line. All statements keep using `buildStatementLines`, so totals equal the sum of their items.

### Dead-seafood page
- [ ] `frontend/src/pages/dead-seafood/deadTree.ts`:
  - Signature: `buildDeadTree(db: Pick<Db, 'saleItems' | 'sales' | 'customers' | 'suppliers' | 'seafood'>, filter: DeadTreeFilter, prices: DeadTreePrices = {})`. `MANUAL_GROUP_LABEL` is removed.
  - Types:
    - `DeadTreePrices = Record<string /*supplierId*/, Record<string /*seafoodId*/, number | null>>`
    - `DeadTreeLine = { saleItemId, saleId, seafoodId, seafoodName, quantity, unitPrice: number | null, amount: number | null }`
    - `DeadTreeDay = { date, total: number | null, customers: DeadTreeCustomer[] }`
    - `DeadTreeCustomer = { customerId: string, name, lines }`
    - `DeadTreeSupplier = { supplierId, name, seafood: { seafoodId, name }[], total: number | null, days }`
    - `DeadTree = { suppliers, total: number | null }`
  - **Source.** One line per sale item with `deadQuantity > 0`. The supplier is `item.supplierId`, the day is `sale.saleDate`, the customer is `sale.customerId`, `quantity = deadQuantity`, and `seafoodName` is the catalog name, falling back to the id. `filter.from`/`to` (inclusive) compare against `saleDate`, and `filter.supplierId` against `item.supplierId`.
  - **Order.** Suppliers by name, days ascending, customers by name (`localeCompare(…, 'vi')`), lines by `saleItemId`. `supplier.seafood` holds the distinct seafood types in that supplier's lines that pass the filter, sorted by name with `'vi'`.
  - **Price rule.**
    - A line is priced when `prices[supplierId]?.[seafoodId]` is a finite number `> 0`. A priced line has `unitPrice` set to that price and `amount = lineAmount(quantity, unitPrice)`. Otherwise both are `null`.
    - `day.total` is the sum of its line amounts, or `null` if any of its lines is unpriced. `supplier.total` and `tree.total` follow the same rule over their children.
    - An empty tree has `total: 0`.
- [ ] `/dead-seafood` (`index.tsx` and `DeadTree.tsx`):
  - **Removed.** The page `Tabs`, tab 1 and all of its state, filters, grouping and selection; both create dialogs; the header create buttons; and the sticky mobile action bar.
  - **Layout.** The page is `PageHeader`, then the 006 `FilterBar` (supplier and date range, plus reset), then the `FinancialSummary` "Tổng" card, then the tree. The card shows `formatVnd(total)`, or "Chưa đủ giá" when `total` is `null`.
  - **Price row.** At the top of each supplier node's content sits one price row. It has one `CurrencyInput` (unit `thousand`, as on the prices page) per `supplier.seafood` entry, labelled with the seafood name and suffixed "nghìn/kg". Inputs start empty. Prices live in page state (`useState<DeadTreePrices>`), are kept when filters change, and are lost on reload.
  - **Node totals.** Supplier "Tổng" and day "Cộng" show `formatVnd`, or "Chưa đủ giá".
  - **Line.** A priced line shows `formatQuantity(qty) seafoodName × formatPriceThousands(price) nghìn/kg = formatVnd(amount)`. An unpriced line shows `formatQuantity(qty) seafoodName` and `= —`. The muted tag is `line.saleId` (e.g. `PK0007`), not a `CC` code.
  - **"Tạo bảng kê xưởng" button.** One per supplier node, in the price row.
    - Enabled only when the date range filter has both `from` and `to` and `supplier.total !== null`. When disabled, a muted hint reads "Chọn khoảng ngày và nhập đủ giá để tạo bảng kê".
    - A click opens the existing `ConfirmDialog`. It shows the supplier, the period and the total from `buildStatementLines(store, { type: 'SUPPLIER', partyId, startDate: from, endDate: to, prices: prices[supplierId] })`.
    - Confirm calls `store.closeStatement({ type: 'SUPPLIER', partyId, startDate: from, endDate: to, prices })`, then shows `toast.success('Đã chốt bảng kê <id>')`. On an error, it shows `toast.error(message)`.
  - **Empty.** An empty tree shows `EmptyState` with no action.

### Other pages (remove allocation and settlement UI only)
- [ ] `pages/statements/index.tsx`:
  - The "Tạo bảng kê" tab is **customer only**:
    - Removed: the type `ToggleGroup`, the supplier combobox branch, the late-lines checkbox, list and confirm (`lateLines`, `includeLate`, `lateOpen`, `lateConfirmOpen`, `earliestLateDate`), `supplierUnallocated` and its alert, and `renderSupplierTrace`.
    - Added: one muted line with a `Link` to `/dead-seafood`: "Bảng kê xưởng được tạo từ trang Cua chết".
  - The history tab (type and status filters, detail, settle, cancel) is unchanged.
- [ ] `pages/statements/StatementPreview.tsx`:
  - `getLineKey` no longer uses `seafoodDeadId`.
  - The `renderTrace` prop and its expand UI are removed.
  - The supplier line date label reads "Ngày bán". Supplier lines show quantity × unit price = amount, as now.
- [ ] `pages/sales/index.tsx`, `pages/sales/detail.tsx` and `pages/partners/customer-detail.tsx`: remove the settlement badge column, badge and filter (`SETTLEMENT_TONE` and `SETTLEMENT_ICON`). The lock message from `saleLockReason` stays.
- [ ] `pages/partners/index.tsx`: remove the "Cua chết chưa phân bổ" column and its mobile row. "Cua chết đã ghi nhận" now uses the new `deadRecorded`.
- [ ] `pages/partners/supplier-detail.tsx`:
  - Removed: the allocation column and badge, section 3 "Phiếu cua chết đã ghi nhận", section 4 "Cua chết chưa phân bổ theo dòng bán", and the "Cua chết chưa phân bổ" KPI.
  - The "Cua chết đã ghi nhận" hint becomes "Tổng SL chết trên phiếu bán", and the date-filter label drops "& phiếu cua chết".
- [ ] `pages/dashboard/index.tsx`:
  - Removed: the "Tiền đối soát cua chết trong kỳ" KPI, the "Cua chết chưa phân bổ" KPI, the "Phiếu cua chết gần đây" card, the "Xưởng có cua chết chưa phân bổ" card, the "Tạo phiếu cua chết" quick action, and the settlement badge in recent sales.
  - Kept: the statement status and active/inactive badges.
- [ ] `pages/backup/index.tsx`: drop "Phiếu cua chết" from the demo preview rows and from the restore description text.
- [ ] Afterwards, `grep -rnE "seafoodDead|SeafoodDead|allocat|Allocation|Settlement|settlement|unallocated|lateLines|phân bổ" frontend/src` returns nothing. `npm test && npm run build` pass.

## Decisions (Opus's call, override if wrong)
- **Supplier statements are created only from the tree.** The statements page keeps a customer-only create flow plus a link. A second supplier flow there would need its own price inputs, which is duplicate UI.
- **Missing price throws in `buildStatementLines` (SUPPLIER).** A silent 0-price line would understate the statement. The UI enables the button only when every price is entered, so the throw guards only `closeStatement`.
- **The "already in a statement" check is scoped by type when building lines.** A sale item belongs to one CUSTOMER and one SUPPLIER statement at once. The sale lock (`saleLockReason`, `updateSale`, `deleteSale`) stays type-agnostic, because editing dead quantity would silently change a supplier statement.
- **The tree shows every dead line,** including lines already in a supplier statement. It is the sheet view. The confirm dialog shows the real statement total, which leaves out locked lines. If nothing is eligible, `closeStatement` throws its existing message and a toast shows it.
- **Price `0` or empty counts as unpriced.** A dead crab is never free, and a 0 would hide a missing entry.
- **Prices are keyed by supplier and seafood,** one price for the whole filtered range, like the handwritten sheet. They are not reset when filters change, because retyping them is annoying and they are not saved anyway.
- **`supplierStats.deadRecorded` comes from sale items.** The partners page keeps a meaningful number without dead records.
- **No dead-money KPI on the dashboard.** Prices are not saved, so the app has no money figure to show.
- **The seed gets one extra sale instead of a new sale-date formula.** The formula gives one sale per day, so no day has 2 customers. Changing the formula would shift every seed-based test.
- **`lateLines` goes too, for customers as well.** The user listed "chưa phân bổ / giao trễ" for removal. Late items can still be covered by picking a wider range.
- **Delete, do not hide.** Git history keeps the old code.

## Scope
- May edit:
  - `frontend/src/mock/{types.ts,data.ts,store.tsx}`
  - `frontend/src/lib/{calc.ts,format.ts}`
  - `frontend/src/pages/dead-seafood/{index.tsx,DeadTree.tsx,deadTree.ts}`; delete `allocation.ts` and `AllocationTable.tsx`
  - `frontend/src/pages/statements/{index.tsx,StatementPreview.tsx}`; delete `statement.ts`
  - `frontend/src/pages/sales/{index.tsx,detail.tsx,saleLogic.ts}`
  - `frontend/src/pages/partners/{index.tsx,customer-detail.tsx,supplier-detail.tsx}`
  - `frontend/src/pages/dashboard/{index.tsx,metrics.ts}`
  - `frontend/src/pages/backup/index.tsx`
  - tests listed below
- Must not touch:
  - `frontend/src/components/**`
  - `frontend/src/pages/{prices,seafood}/**`
  - `frontend/src/pages/sales/{SaleForm,DynamicSaleItems,create}.tsx` (dead-quantity entry is unchanged)
  - `frontend/src/lib/entryNav.ts`
  - router and sidebar
  - `package.json`
  - `backend/`, `docs/`
  - statement overlap rules (spec 008)

## Tests (written test-first by the area worker)
Worker commits `test(007)` red first; tests are read-only after that commit. Changes to existing tests (all in the red commit, so the reviewer can check them):
- **Deleted:**
  - `tests/fe-003-allocation.test.mjs` (tests the removed `allocation.ts`)
  - `tests/fe-006-dead-tree.test.mjs` (replaced by fe-007)
- **`tests/fe-003-statements.test.mjs`:**
  - Delete the `lateLines` and `unallocatedKg` tests and the `statement.ts` import.
  - In the fixture, drop `seafoodDead`, `seafoodDeadItems`, the CC statement item and every `seafoodDeadId` key.
  - Keep "customer lines … have no supplier key".
- **`tests/fe-001-calc.test.mjs`:**
  - Delete the `allocatedQuantity and allocationState` test.
  - In the `activeStatementFor…` test, drop the dead fixtures and `seafoodDeadId` keys, the `{ seafoodDeadId }` asserts, the `saleSettlementState`/`deadSettlementState` asserts, BK0003 and its item, and the SUPPLIER preview block. The CUSTOMER asserts stay as they are. Fix the imports.
- **`tests/fe-001-format.test.mjs`:** in the labels test, replace the `allocation`, `settlement` and `manualDeadRecord` asserts with `assert.equal(labels.allocation, undefined)` (the same for `settlement`).
- **`tests/fe-001-mock.test.mjs`:**
  - Replace the CC id asserts and the whole "Dead seafood allocations" block with:
    - `'seafoodDead' in db === false`
    - the seed has a supplier+date with ≥2 distinct customers having `deadQuantity > 0`
  - The "no transaction in two active statements" check becomes per `(statement type, saleItemId)`.
  - Every SUPPLIER statement item has a `saleItemId` whose item has the statement's `supplierId`, `quantity === item.deadQuantity`, `deadQuantity === 0`, and `amount === lineAmount(quantity, unitPrice)`.
  - Drop the `seafoodDeadId` checks.
- **`tests/fe-002-sales.test.mjs`:** in `saleLockReason…`, delete case 2 (allocation lock), and drop `hasAlloc` and the `allocatedQuantity` import from cases 3 and 4.
- **`tests/fe-004-metrics.test.mjs`:**
  - Delete the `deadCompensation` and `unallocated…` tests and their imports, and drop the dead fixtures.
  - `supplierStats` expects `{ customersServed, deadRecorded }`, with `deadRecorded` = the fixture's supplier sum of sale-item `deadQuantity`.
- **New `tests/fe-007-remove-allocation.test.mjs`** (`node:test`, inline fixtures, plus the seed). It covers:
  1. **Tree grouping.** Items with dead 0 are absent. Suppliers, days, customers and lines are in the specified order. A day has ≥2 customers. The catalog name is used. Supplier and inclusive date filters apply to `saleDate`. An all-excluding filter returns `{ suppliers: [], total: 0 }`.
  2. **Prices.** With no prices, line `unitPrice`/`amount` and all totals are `null`. With one of the two seafood types priced, the priced lines have amounts and the totals are still `null`. A price of `0` counts as unpriced. With all priced, the totals equal the sums of `lineAmount`. A price for supplier A does not price supplier B. `supplier.seafood` is distinct and sorted.
  3. **SUPPLIER lines.**
     - The line shape and order follow the rule above, and no line has a `seafoodDeadId` key.
     - An item in an active CUSTOMER statement is **still included**. An item in an active SUPPLIER statement is excluded. An item in a CANCELLED SUPPLIER statement is included.
     - A missing price throws `'Chưa nhập đủ giá cua chết'`.
     - The CUSTOMER build still includes an item that sits only in an active SUPPLIER statement.
  4. **`activeStatementFor` with `type`.** It matches only that type. Without `type`, it matches any type.
  5. **`saleLockReason`.** A sale whose item is only in an active SUPPLIER statement returns `'Phiếu đã chốt bảng kê'`.
  6. **Seed.** For `createSeedDb('2026-12-13')` and `createSeedDb('2026-12-19')`:
     - `buildDeadTree(db, { supplierId: null, from: null, to: null })` has a day with ≥2 customers.
     - Some SUPPLIER statement exists, and its items all have a `saleItemId`.
- Runner setup: none (`npm test` runs `tests/*.test.mjs`).

## Contract changes
- none (FE only, mock store)

## Boundaries
- Always: run tests before reporting, follow `docs/memory/CONVENTIONS.md`, smallest diff that passes, Vietnamese UI text, existing components and formatters only (`CurrencyInput`, `ConfirmDialog`, `FinancialSummary`, `EmptyState`).
- Ask first (via `orca orchestration ask`): new dependencies, edits outside `May edit`, a test or contract that looks wrong.
- Never:
  - edit tests after the red commit
  - persist the typed prices
  - add allocation back under another name
  - touch the statement status badges (CLOSED/SETTLED/CANCELLED) or the active/inactive badges
  - implement overlap rules (008)
  - write `docs/memory` or `docs/specs`
  - commit secrets, push or merge

## Open questions
- None blocking. Defaults taken: supplier statements are created only from the tree; prices reset on reload; the dashboard has no dead-money KPI; the customer "giao trễ" option goes away.

## Commands
- Test: `npm test && npm run build`
- Run: `npm run dev:web` (Vite on `127.0.0.1:5901`). Check first with `lsof -nP -iTCP:5901 -sTCP:LISTEN`. In a fresh worktree, run `npm ci` first.

## Playwright
UI flows to verify with `playwright-cli` at 1440x900 and 390x844. Screenshots go to `artifacts/screenshots/007/<flow>-<width>.png`.
1. **Tree.**
   - Open `http://127.0.0.1:5901/dead-seafood`.
   - There are no tabs and no create buttons. There is a "Tổng" card showing "Chưa đủ giá".
   - Supplier nodes show a price row with one input per seafood type. Lines show `<SL> <tên> = —` with a `PK…` tag.
   - One day lists ≥2 customers (the `PK0043` day).
   - At 390px there is no horizontal scroll.
2. **Prices.**
   - In one supplier node, type a price for every seafood type, e.g. `150`.
   - The lines show `× 150 nghìn/kg = <amount>`, and that supplier's "Tổng" and "Cộng" show money.
   - The grand "Tổng" still reads "Chưa đủ giá" while another supplier is unpriced.
   - Choose only that supplier in the filter: the grand total now equals the supplier total.
3. **Create supplier statement.**
   - With no date range, the button is disabled and the hint shows.
   - Set a date range covering that supplier's lines and click "Tạo bảng kê xưởng". The confirm dialog shows the total. Confirm.
   - A toast "Đã chốt bảng kê BK…" shows.
   - On `/statements` → history, the new SUPPLIER statement's detail shows dead quantity × the typed price lines.
   - Reload `/dead-seafood`: the price inputs are empty again.
4. **Removed UI.**
   - `/sales`, `/sales/<id>`, `/partners` (both details) and `/` show no "phân bổ", "Chưa chốt" or settlement badges.
   - `/statements` "Tạo bảng kê" has no type toggle and no late-items checkbox, and shows the link to `/dead-seafood`.
   - Statement status badges in history are still present.

## Evidence required in worker_done (one consolidated report)
- Files changed + commit sha
- Per-subtask evidence (each implementer, tester)
- Test-commit SHA; test output re-run by the worker lead (command + pass/fail counts)
- Playwright screenshots/paths (if UI)
- Open issues / assumptions

## Failure semantics
Non-zero test exit or a test changed after the red commit = Task failed (not a deliverable).
