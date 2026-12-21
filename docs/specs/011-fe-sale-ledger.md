---
area: fe
depends_on: []
parallel_with: []
reads: [docs/memory/CONVENTIONS.md, docs/memory/GLOSSARY.md, docs/agents/fe.md]
---

# Spec 011: Sale ledger, seafood lines grouped by supplier

## Goal
On wide screens, the sale entry form shows seafood lines as a sale ledger: one block per supplier with one table row per seafood, like the customer's paper sheet. It replaces the large card per line. It applies to create (`/sales/create`) and edit (`/sales/:id`), because both use `SaleForm`.

## Reference (read only)
The user tried and chose variant C on the throwaway branch `prototype/011-sale-table` (commit 7ad191d):
- `git show prototype/011-sale-table:frontend/src/pages/sales/PrototypeSaleItems.tsx` (`SaleItemsLedger`, `onGridKeyDown`, `useIsWide`)
- `git show prototype/011-sale-table:frontend/src/pages/sales/SaleForm.tsx`

Match its look for variant C, but write the code properly. Never merge or cherry-pick the branch. Variants A/B, the switcher, `?variant=` and "Điền mẫu" must not appear in the result. Where the prototype and this spec differ, this spec wins.

## Acceptance criteria

### Layout, viewport >= 1280px
- [ ] One block per supplier, ordered by the supplier's first line in `items`. Rows inside a block keep `items` order.
- [ ] The block header has a supplier combobox and the subtotal "Cộng" (sum of the block's line amounts). Below it is a table: Hải sản | Bán (kg) | Chết (kg) | Tính tiền | Giá (nghìn ₫/kg) | Thành tiền | duplicate and delete buttons. Inputs show no unit suffix of their own.
- [ ] No row checkboxes, no bulk supplier assignment, no "Giá gợi ý" column.
- [ ] Price caption, only for exceptions: "Giá riêng" when `priceSource` is `CUSTOMER`; "Giá ngày: X" when it is `MANUAL`, `suggestedPrice` is not null, and `suggestedPrice !== unitPrice`. Otherwise no caption.
- [ ] Customer, date and note sit in one row.
- [ ] The right-hand summary column is replaced by a sticky bottom bar with the four existing totals and Hủy / Lưu và tạo phiếu mới / Lưu phiếu. It respects `showSaveAndNew`, `submitLabel` and `onCancel`. A focused field is never hidden behind the bar.

### Editing blocks
- [ ] Changing a block's supplier changes every row in it. If that supplier already has a block, the two become one, with no values lost.
- [ ] After a supplier is picked, focus lands on the seafood field of the first row that was in the changed block, merged or not. Focus never falls back to `<body>`.
- [ ] Lines without a supplier form one unassigned block. "Thêm xưởng" adds an empty line without a supplier and focuses the new block's supplier combobox. It is disabled while an unassigned block exists.
- [ ] "Thêm hải sản" in a block adds a line with that supplier and focuses its seafood field.
- [ ] With every line deleted, only "Thêm xưởng" remains, and saving still shows "Phiếu phải có ít nhất 1 dòng hải sản".

### Keyboard
- [ ] Enter goes to the next field, as today.
- [ ] Enter in the last displayed row's price adds a line with **that row's** supplier and focuses its seafood field. It does not save. (The prototype used `items.at(-1)`, which is wrong when lines are interleaved, e.g. suppliers A, B, A.)
- [ ] Up/Down in a seafood, sold, dead or price cell moves to the same column in the previous/next displayed row, across blocks. Down on the last row does nothing. Up on the first row goes to the previous field, as today.
- [ ] Ctrl/Cmd+Enter saves. IME composition and open comboboxes are not intercepted.
- [ ] After any failed validation (Ctrl/Cmd+Enter or either save button), focus goes to the first invalid field in displayed order.
- [ ] The hint reads: `Enter: ô kế tiếp, ở ô giá cuối cùng thì thêm dòng · ↑/↓: lên/xuống dòng · Ctrl+Enter: lưu phiếu`.

### Errors
- [ ] Each error shows on the line it belongs to. `errors` keys (`items.<n>.<field>`) use the position in `items`, not the displayed position. A missing supplier shows once, on the block's combobox.
- [ ] Unparsable dead quantity and price text keep the current messages ("Số lượng chết không hợp lệ", "Đơn giá không hợp lệ") and still block saving. If a merge or resize remounts such an input, the error stays visible until the user types a new value. It must not silently save as 0.

### Below 1280px, and switching
- [ ] Cards, bulk assignment, summary, bars, hint and keyboard behave exactly as they do now.
- [ ] Only one layout is in the DOM at a time, so there are no duplicate ids. Resizing across 1280px, both ways, keeps the entered values.

### Unchanged
- [ ] Saved payload (including item order), validation, price lookup, dirty tracking and `saleLogic.ts` results.

## Decisions (Opus's call, override if wrong)
- **`items` stays a flat array; grouping is derived at render.** Payload, errors and handlers keep working by index, and resizing needs no conversion.
- **Pure logic goes in a new `saleLedger.ts`** (no React, relative `.ts` imports like `saleLogic.ts`), so node tests can load it. Suggested exports, names fixed before the red commit:
  - `groupSaleItems(items)` → `{ supplierId, rows: { item, index }[] }[]`
  - `ledgerKeyAction(key, { col, row, rowCount })` → move to a row, add a line, stay, or `null` (`null` = let `onEntryKeyDown` handle it)
  - `priceCaption(item)` → caption text or `null`
- **"Giá ngày" is hidden when it equals the entered price.** Edit mode loads every line as `MANUAL`, so the prototype's rule would put a caption on every row.
- **`hideUnit?: boolean` on `QuantityInput` and `CurrencyInput`,** default off. It replaces the prototype's CSS selector that hid the suffix.
- **Export the "focus first invalid" step from `entryNav.ts`** and reuse it for the save buttons in the wide layout. `entryKeyAction` does not change.
- **Accessible labels use the displayed row number** ("Số lượng bán dòng 3"), counted across blocks, because that is what the user sees.

## Scope
- May edit:
  - `frontend/src/pages/sales/SaleForm.tsx`
  - `frontend/src/pages/sales/SaleItemsLedger.tsx` (new)
  - `frontend/src/pages/sales/saleLedger.ts` (new)
  - `frontend/src/components/shared/QuantityInput.tsx`, `CurrencyInput.tsx` (only `hideUnit`)
  - `frontend/src/lib/entryNav.ts` (only the export above)
  - `tests/fe-011-*.test.mjs` (new)
- Must not touch: `DynamicSaleItems.tsx`, `saleLogic.ts`, `create.tsx`, `detail.tsx`, `EntityCombobox.tsx`, `frontend/src/mock/**`, other pages, existing tests, `package.json`, `backend/`, `docs/`.
- Out of scope: badge contrast, the "Dashboard" label, other pages.

## Tests (written test-first by the area worker)
Worker commits `test(011)` red first; tests are read-only after that commit.
- `tests/fe-011-sale-ledger.test.mjs`, importing `../frontend/src/pages/sales/saleLedger.ts`:
  - grouping: suppliers A, B, A, null, null give blocks A (indexes 0, 2), B (1), null (3, 4); empty input gives no blocks; changing B to A gives one A block with indexes 0, 1, 2
  - keys: Up/Down in the middle, Down on the last row, Up on the first row, Enter on the last price, Enter on another price, Enter on the last row's sold, Ctrl/Cmd+Enter, Shift/Alt, composing
  - caption: customer price, general price, manual different from daily, manual equal to daily, manual with no daily price
- Focus, layout and error placement are checked by the Playwright flows.
- Runner setup: none.

## Contract changes
- none (FE only, mock data)

## Boundaries
- Always: run tests before reporting, follow `docs/memory/CONVENTIONS.md`, smallest diff that passes, Vietnamese UI text.
- Ask first (via `orca orchestration ask`): new dependencies, edits outside `May edit`, a test that looks wrong.
- Never: edit or delete tests after the red commit, merge the prototype branch, write `docs/memory` or `docs/specs`, commit secrets, push or merge.

## Open questions
- None blocking.
- Known unknown: the prototype never ran in edit mode. Flow 5 covers it; report anything odd there under open issues.

## Commands
- Test: `npm test && npm run build`
- Run: `npm run dev:web` (Vite on `127.0.0.1:5901`). Check first with `lsof -nP -iTCP:5901 -sTCP:LISTEN`. In a fresh worktree, run `npm ci` first.

## Playwright
UI flows to verify with `playwright-cli` at 1440x900 unless stated, after resetting the demo data. Screenshots go to `artifacts/screenshots/011/<flow>-<width>.png`.
1. **Create by keyboard.** `/sales/create` -> pick customer, supplier and seafood, fill sold, dead and price, then Enter on the price -> a second row appears in the same block with its seafood focused. Fill it -> "Cộng" and the bottom bar totals match the rows. Up/Down stays in the column. Ctrl+Enter -> navigates to `/sales/<new id>` with the same lines.
2. **Blocks and merge.** "Thêm xưởng" -> new block, its supplier focused, button disabled. Pick a second supplier, fill a row, add another line to the first block, then press Enter on the last displayed price -> the new line belongs to the second supplier. Change the second block to the first supplier -> one block, all values kept, `document.activeElement` is the seafood field of the first moved row.
3. **Errors on the right line.** With interleaved lines (suppliers A, B, A), clear the sold quantity of the third line, then click "Lưu phiếu" -> the message is on that line only and its field has focus. Repeat with Ctrl+Enter. Type `abc` in a dead cell -> error shown and save blocked.
4. **Breakpoint.** With values entered, resize 1440 -> 1279 -> 1280 -> values kept each time, exactly one layout and no duplicate ids. At 1279 the cards and bulk assignment work. Take screenshots at 1280, 1279 and 390.
5. **Edit.** Open an unlocked sale that has lines from two suppliers (create one if needed) -> "Sửa" -> blocks match the saved lines, no "Giá ngày" caption where the price equals the daily price, no "Lưu và tạo phiếu mới". Change a quantity and one block's supplier, save -> the detail page shows the new values. Open edit again and press Hủy without changes -> no discard prompt.
6. **Leftovers.** `grep -rnE "Prototype|variant=|Điền mẫu" frontend/src/pages/sales` finds nothing from the prototype (paste the output).

## Evidence required in worker_done (one consolidated report)
- Files changed + commit sha
- Per-subtask evidence (each implementer, tester)
- Test-commit SHA; test output re-run by the worker lead (command + pass/fail counts)
- Playwright screenshots/paths
- Open issues / assumptions

## Failure semantics
Non-zero test exit, a build failure, or a test changed after the red commit = Task failed (not a deliverable).
