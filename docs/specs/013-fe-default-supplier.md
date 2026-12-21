---
area: fe
depends_on: []
parallel_with: [012]
reads: [docs/memory/CONVENTIONS.md, docs/memory/GLOSSARY.md, docs/agents/fe.md]
---

# Spec 013: Default supplier for a customer

## Goal
A customer can have one optional default supplier ("Xưởng mặc định"). On a new sale it is filled in for the user to save typing. It is only a suggestion: a sale can still have lines from several suppliers. (Confirmed by the user on 2026-12-22; this replaces any statement in `docs/product-brief.md` that customers have no default supplier.)

## Acceptance criteria

### Data (mock)
- [ ] `Customer.defaultSupplierId: string | null`. Seed: KH001 -> XU001, KH002 -> XU002, KH004 -> XU004 (an inactive supplier, on purpose), KH005 -> XU003, all others `null`. Nothing else in the seed changes.
- [ ] `addCustomer(name, defaultSupplierId)` and `updateCustomer(id, { name, defaultSupplierId })` save it. Neither touches sales.
- [ ] `importData` and `restoreData` accept customers without the field and store `null` for them.

### Customer forms and detail page
- [ ] The add and edit dialogs on `/partners` (customers only, not suppliers) and the edit dialog on `/partners/customers/:id` have an optional "Xưởng mặc định" field using `SupplierCombobox`. Edit dialogs show the saved value.
- [ ] While a value is set, a "Bỏ chọn" button clears it and moves focus to the combobox.
- [ ] Editing only the name keeps the saved default, even when that supplier is inactive.
- [ ] The detail page shows "Xưởng mặc định: <tên>", with "(ngừng hoạt động)" after an inactive supplier's name, or "Chưa có" when there is none.

### New sale (`mode="create"`)
- [ ] Picking a customer fills their default supplier into every line without a supplier. It never overwrites a supplier the user chose.
- [ ] When the customer is changed, auto-filled lines follow the new customer's default, or become empty if there is none. Lines whose supplier the user set stay. Setting by hand includes the card combobox, bulk assignment and the ledger block combobox, even when the same supplier is picked again.
- [ ] An inactive or unknown default supplier counts as no default.
- [ ] Cards: "add line" fills in the current customer's default. Ledger: "Thêm xưởng" still adds an unassigned block, and "Thêm hải sản" or Enter on the last price still uses that block's supplier.
- [ ] A line added inside a ledger block is auto-filled or set by hand like that block's last row. A duplicated line copies its source.
- [ ] "Lưu và tạo phiếu mới" keeps the customer, and its fresh row already has the default supplier.
- [ ] Quantities, prices, notes and visible input errors survive a customer change, also when ledger blocks merge or split. Resizing across 1280px keeps which lines are auto-filled.
- [ ] After picking a customer, focus still goes to the date field, as today.
- [ ] No discard prompt on an untouched blank form, or right after "Lưu và tạo phiếu mới". Picking a customer makes the form dirty, as today.

### Edit sale (`mode="edit"`)
- [ ] No prefill of any kind. Changing the customer never changes a line's supplier.

## Decisions (Opus's call, override if wrong)
- **Track auto-fill with one optional flag, `supplierAuto?: boolean`, on `SaleDraftItem`.** It is cheap: comparing with the old customer's default instead would wrongly change a line where the user picked that same supplier by hand. The flag is not in the saved payload or the dirty snapshot.
- **The rule lives in a new `frontend/src/pages/sales/defaultSupplier.ts`** (no React, relative `.ts` imports), names fixed before the red commit:
  - `activeDefaultSupplierId(customerId, customers, suppliers)` -> `string | null`
  - `applyDefaultSupplier(items, defaultSupplierId)` -> new items: lines with no supplier or with `supplierAuto` get the default and `supplierAuto: defaultSupplierId !== null`; other lines are unchanged
- **`normalizeCustomer(customer)` in `mock/data.ts`** turns a missing field into `null`. Call it after the import merge and in restore. It is there because node tests cannot load `store.tsx`.
- **"Bỏ chọn" is a button beside the combobox; `EntityCombobox` does not change.** The combobox cannot clear today, and changing it would affect every page. Both dialogs share one small `DefaultSupplierField`.
- **Dialog keyboard follows the existing rule.** Enter in the name now goes to the new field instead of saving; Ctrl+Enter saves from either field.
- **"Thêm xưởng" is not prefilled,** because the user clicks it to enter another supplier. If the customer is changed while that block is still empty, it is filled like any other empty line.
- **The store does not check that the supplier id exists.** Suppliers cannot be deleted, and an unknown id already counts as no default.

## Scope
- May edit:
  - `frontend/src/mock/types.ts`, `data.ts`, `store.tsx`
  - `frontend/src/pages/partners/index.tsx`, `customer-detail.tsx`, `DefaultSupplierField.tsx` (new)
  - `frontend/src/pages/sales/SaleForm.tsx`, `defaultSupplier.ts` (new)
  - `frontend/src/pages/sales/DynamicSaleItems.tsx` (only the flag on the type and the card's supplier change)
  - `tests/fe-013-*.test.mjs` (new)
- Must not touch: `SaleItemsLedger.tsx`, `saleLedger.ts`, `saleLogic.ts`, `create.tsx`, `detail.tsx`, `EntityCombobox.tsx`, `SupplierCombobox.tsx`, `entryNav.ts`, other pages, existing tests (none needs the new field), `package.json`, `backend/`, `docs/`.
- Out of scope: backend, database, a default supplier column in the customer list, prefill in edit mode.

## Tests (written test-first by the area worker)
Worker commits `test(013)` red first; tests are read-only after that commit.
- `tests/fe-013-default-supplier.test.mjs`:
  - `activeDefaultSupplierId`: active, inactive, unknown supplier, field missing, `null` default, no customer
  - `applyDefaultSupplier`: fills empty lines; keeps hand-set lines, including one equal to the old default; auto lines go A -> B -> none -> C; other fields and line order are kept; input is not mutated
  - `normalizeCustomer`: missing field becomes `null`, an existing value is kept
  - seed: the defaults listed above
- Forms, focus, both layouts and the dirty check are covered by the Playwright flows.
- Runner setup: none.

## Contract changes
- none (FE only, mock data)

## Boundaries
- Always: run tests before reporting, follow `docs/memory/CONVENTIONS.md`, smallest diff that passes, Vietnamese UI text.
- Ask first (via `orca orchestration ask`): new dependencies, edits outside `May edit`, a test that looks wrong.
- Never: edit or delete tests after the red commit, write `docs/memory` or `docs/specs`, commit secrets, push or merge.

## Open questions
- None.

## Commands
- Test: `npm test && npm run build`
- Run: `npm run dev:web` (Vite on `127.0.0.1:5901`). Check first with `lsof -nP -iTCP:5901 -sTCP:LISTEN`. In a fresh worktree, run `npm ci` first.

## Playwright
UI flows to verify with `playwright-cli`. The store is in memory, so reload to reset it and use in-app links to keep changes. Screenshots go to `artifacts/screenshots/013/<flow>-<width>.png`.
1. **Customer forms (1440).** `/partners` -> add a customer with default "Xưởng Cà Mau" using the keyboard only -> its detail page shows it. Edit there -> "Bỏ chọn" -> focus is on the combobox; save -> "Chưa có". Open "Quán Ốc Đêm Sài Gòn" -> "Xưởng Cần Giờ (ngừng hoạt động)"; change only its name -> the default is kept. The add-supplier dialog has no such field.
2. **Prefill and customer change (1440, then again at 1279).** `/sales/create` -> pick "Nhà hàng Biển Xanh" -> the line has "Xưởng Cà Mau" and focus is on the date. Fill the line, add one line with "Xưởng Bạc Liêu" by hand -> change to "Chị Lan chợ Bến Thành" -> the first line becomes "Xưởng Năm Căn" with its values kept, the second stays. Change to "Quán Ốc Đêm Sài Gòn" -> the first line is empty, the second stays.
3. **Hand-set lines (1440).** Pick "Nhà hàng Biển Xanh", then choose "Xưởng Cà Mau" again in the block -> change the customer -> the line keeps "Xưởng Cà Mau". Separately: "Thêm hải sản" in an auto-filled block, then change the customer -> both rows move together. "Thêm xưởng" -> an unassigned block with its supplier focused.
4. **Save and new (1440 and 1279).** Save with "Lưu và tạo phiếu mới" -> customer kept, fresh row has the default. "Hủy" -> no discard prompt. A blank form also cancels without a prompt.
5. **Edit (1440).** Open an unlocked sale -> "Sửa" -> change the customer -> every line keeps its supplier.
6. **Breakpoint.** Pick "Nhà hàng Biển Xanh" at 1440, resize to 1279, change to "Chị Lan chợ Bến Thành" -> the line becomes "Xưởng Năm Căn". "Add line" in the cards -> the new line has "Xưởng Năm Căn".

## Evidence required in worker_done (one consolidated report)
- Files changed + commit sha
- Per-subtask evidence (each implementer, tester)
- Test-commit SHA; test output re-run by the worker lead (command + pass/fail counts)
- Playwright screenshots/paths
- Open issues / assumptions

## Failure semantics
Non-zero test exit, a build failure, or a test changed after the red commit = Task failed (not a deliverable).
