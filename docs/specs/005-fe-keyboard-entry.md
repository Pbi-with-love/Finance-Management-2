---
area: fe
depends_on: [002, 003, 004]
parallel_with: []
reads: [docs/memory/CONVENTIONS.md, docs/agents/fe.md, docs/specs/002-fe-pricing-sales.md]
---

# Spec 005: FE keyboard-only data entry

## Goal
Make every manual-entry form usable without a mouse. Enter or ArrowDown moves to the next field, ArrowUp moves back, and Enter on the last field (or Ctrl/Cmd+Enter anywhere) saves through the form's existing save path. One shared helper does this. No page gets its own copy.

Terms used here and in the code:
- **Entry container**: an element marked `data-entry-nav` that has the shared key handler on it.
- **Entry field**: a field that navigation stops on inside an entry container (definition in AC 2).
- **Picker**: an entry field that opens a popover, meaning a combobox, a date picker or a Select trigger.

## Acceptance criteria
Shared helper `frontend/src/lib/entryNav.ts`. It has no runtime imports, only `import type`, so `node --test` can load it.
- [ ] 1. It exports `entryKeyAction(key, field): 'next' | 'prev' | 'save' | null`, where:
  - `key = { key, ctrlKey, metaKey, altKey, shiftKey, isComposing }`
  - `field = { kind: 'text' | 'textarea' | 'picker', empty, caretAtStart, caretAtEnd, isLast }`

  The rules apply in this order:
  - `isComposing` gives `null`. Callers also pass `true` when `keyCode === 229`, which covers the Vietnamese IME.
  - Enter with Ctrl or Meta gives `'save'`, for every kind.
  - Any Alt or Shift combination gives `null`. Shift+Enter keeps inserting a newline in a textarea.
  - `text`:
    - Enter gives `'save'` when `isLast`, otherwise `'next'`.
    - ArrowDown gives `'next'`, or `null` when `isLast`.
    - ArrowUp gives `'prev'`.
  - `textarea`:
    - Enter acts like `text` only when `empty`. Otherwise it gives `null`, which keeps the newline.
    - ArrowDown gives `'next'` only when `caretAtEnd` and not `isLast`.
    - ArrowUp gives `'prev'` only when `caretAtStart`.
    - Everything else gives `null`, so the caret behaves normally.
  - `picker`:
    - Enter gives `null` when `empty`, so the native behaviour opens the popover. Otherwise it acts like `text`.
    - ArrowDown and ArrowUp act like `text`.
  - Any other key gives `null`.
- [ ] 2. It exports `onEntryKeyDown(e: React.KeyboardEvent<HTMLElement>, onSave?: () => void)`. It is used as `onKeyDownCapture` on the entry container (`e.currentTarget`).
  - **Ignored events.** It does nothing when any of these is true:
    - the DOM target is not inside the container. Popover and Select contents are portalled, but React still bubbles their events.
    - the event is already `defaultPrevented`.
    - the target is not an entry field.
  - **What counts as an entry field.** An entry field is any of these, in DOM order inside the container:
    - an `input` that is not checkbox, radio, hidden, button, submit or file;
    - a `textarea`;
    - a `[role=combobox]`;
    - a `[data-entry-picker]`.

    These are excluded:
    - disabled, `readonly` or `aria-disabled="true"` elements;
    - elements inside `[data-entry-skip]`;
    - elements that are not rendered (`getClientRects().length === 0`). This skips the hidden desktop or mobile duplicate.
  - **Field state.** `empty` is true when an input or textarea has an empty value, or when a picker has `data-empty` or Radix's `data-placeholder`. `isLast` is true for the last entry field.
  - **Acting on the result.** On a non-null action it calls `preventDefault()` and `stopPropagation()`. That stops implicit form submit, and it stops a Radix trigger from opening on ArrowDown.
    - `next` and `prev` focus the neighbour field, and call `select()` on it when it is an input. Nothing happens past either end.
    - `save` calls `form.requestSubmit()` when the container is a `<form>`, else `onSave?.()`. On the next animation frame, if the container is still connected and focus is still inside it or on `body`, it focuses the first `[aria-invalid="true"]` inside the container. Focus that a confirm dialog has taken is never pulled back.
- [ ] 3. It exports `focusNextField(from: HTMLElement): boolean`. It finds `from.closest('[data-entry-nav]')`, focuses the next entry field and returns `true`. It returns `false` when there is no container or no next field.

Shared pickers and number inputs (`frontend/src/components/shared/`)
- [ ] 4. `EntityCombobox` (used by the Customer, Supplier and Seafood comboboxes):
  - The trigger gets `data-empty` when there is no value.
  - A printable key with no Ctrl, Meta or Alt (Space excluded) on the closed trigger opens the list with that character as the search query.
  - Space and Enter on an empty trigger open the list natively.
  - Choosing an item never clears it: re-selecting the current item keeps it. The current toggle-to-null is removed.
  - After an item is chosen, `onCloseAutoFocus` prevents the default and calls `focusNextField(trigger)`. When that returns `false`, it focuses the trigger.
  - Escape and outside-click keep the default focus return.
  - The `renderCreateItem` path keeps today's focus behaviour.
- [ ] 5. `DatePicker`:
  - The trigger gets `data-entry-picker`, plus `data-empty` when there is no value.
  - The `Calendar` gets `autoFocus`, so arrows move between days as soon as it opens.
  - Choosing a day advances focus the same way as AC 4.
- [ ] 6. `CurrencyInput` and `QuantityInput` call `e.currentTarget.select()` on focus, so typing replaces the value. They still forward `onFocus`. Parsing, formatting and display are unchanged.

Forms wired to the helper. Each one gets `data-entry-nav` and `onKeyDownCapture`.
- [ ] 7. Sale create and edit (`SaleForm` and `DynamicSaleItems`):
  - **Field order:** customer, date, note, then per row seafood, supplier, sold, dead and price.
  - **Skipped:** the bulk "Chọn xưởng áp dụng" combobox's wrapper gets `data-entry-skip`. Row checkboxes and icon buttons are skipped automatically.
  - **Initial focus:** on mount the form focuses `#sale-customer`, in both create and edit.
  - **"Thêm hải sản"** focuses the new row's seafood trigger after render.
  - **Hint:** one muted hint line under the "Thông tin phiếu" heading reads: `Enter: ô kế tiếp · ↑/↓: lên/xuống ô · Ctrl+Enter: lưu phiếu`.
  - **Saving:** Enter on the last price, or Ctrl/Cmd+Enter, runs the same `submitForm('save')` as the submit button. When it is invalid, inline errors show and focus lands on the first invalid field.
  - **Lock rules:** the `saleLockReason` gating in `detail.tsx` is unchanged.
- [ ] 8. Prices (`pages/prices/index.tsx`):
  - The `Tabs` area is the entry container, with `onSave = () => { if (draftCount > 0 && !hasInvalid) setSaveConfirmOpen(true) }`.
  - The per-table Enter handlers and the input-ref arrays they use in `EditablePriceTable` and `CustomerPriceTable` are deleted.
  - Enter still moves to the next row's price with its text selected. ArrowUp and ArrowDown move between rows. Enter on the last row opens the existing "Lưu tất cả" confirmation.
- [ ] 9. Dead seafood (`pages/dead-seafood/index.tsx`):
  - The allocation form and the manual record form are entry containers.
  - The textarea note is the last field. Enter there saves only when it is empty, and Ctrl+Enter always saves.
- [ ] 10. The create and edit dialogs are entry containers:
  - partner name (`partners/index.tsx`, `customer-detail.tsx`, `supplier-detail.tsx`);
  - seafood name and category (`seafood/index.tsx`).

  Enter on the last field submits the form as before.
- [ ] 11. Buttons, checkboxes, toggles, links and tabs keep their native Enter and Space. Filter bars, the statement builder and backup are not entry containers.
- [ ] 12. `npm test` and `npm run build` pass. No new dependencies.

## Decisions (Opus's call, override if wrong)
- **One handler, attached in the capture phase on the container.** The alternative was a handler per input. Capture is the only way to beat the Radix trigger's own Enter and ArrowDown handling and to stop the form's implicit submit, in one place.
- **Field order is DOM order, filtered by visibility.** This needs no per-page index bookkeeping and handles the hidden desktop and mobile duplicates for free.
- **Opening a closed picker:**
  - Space always opens it.
  - Enter opens it only when it is empty. When it has a value, Enter moves on, so editing an existing sale is just Enter, Enter.
  - Typing a letter opens it with that letter as the search.

  ArrowDown stays "next field", as the user asked, so it does not open the list.
- **Re-selecting the current combobox item keeps it.** Today's toggle-to-null would clear the value whenever Enter lands on it. Filters already have "Xóa lọc" for clearing.
- **Textarea rules:**
  - Enter moves on only when the textarea is empty. This keeps newlines and still lets the empty note in the sale header be skipped with Enter.
  - Arrows leave the field only at the caret's ends.
- **No auto-advance after choosing from a Radix `Select`.** The only one is the seafood category, which is also the last field in its dialog. After choosing, Enter saves. This leaves `components/ui/select.tsx` untouched.
- **Picking an item never saves on its own.** Saving always needs Enter or Ctrl+Enter on a field.
- **Statement builder is out.** It has no typed fields, only a toggle, a combobox and a range picker. It still benefits from the combobox changes in AC 4.
- **Code placement.**
  - The key-mapping logic is pure, in `lib/entryNav.ts`, and is unit tested.
  - The DOM half lives in the same file with no runtime imports, which matches how 002's logic modules are tested.

## Scope
- May edit:
  - `frontend/src/lib/entryNav.ts` (new);
  - in `frontend/src/components/shared/`: `EntityCombobox.tsx`, `DatePicker.tsx`, `CurrencyInput.tsx`, `QuantityInput.tsx`;
  - in `frontend/src/pages/sales/`: `SaleForm.tsx`, `DynamicSaleItems.tsx`;
  - in `frontend/src/pages/prices/`: `index.tsx`, `EditablePriceTable.tsx`, `CustomerPriceTable.tsx`;
  - `frontend/src/pages/dead-seafood/index.tsx`;
  - in `frontend/src/pages/partners/`: `index.tsx`, `customer-detail.tsx`, `supplier-detail.tsx`;
  - `frontend/src/pages/seafood/index.tsx`;
  - `tests/fe-005-*`.
- Must not touch:
  - `frontend/src/lib/format.ts`, `frontend/src/lib/calc.ts`, `frontend/src/pages/sales/saleLogic.ts`;
  - `frontend/src/mock/`, `frontend/src/components/ui/`, `frontend/src/app/`;
  - `package.json`, `package-lock.json`, `vite.config.ts`, `tsconfig*.json`;
  - `backend/`, `docs/`.

## Tests (written test-first by the area worker)
Worker commits `test(005)` red first; tests are read-only after that commit.
- `tests/fe-005-entry-nav.test.mjs` imports `../frontend/src/lib/entryNav.ts` and checks `entryKeyAction` with one case per rule in AC 1:
  - composing and IME (keyCode 229) give null;
  - Ctrl+Enter and Meta+Enter give save, for each kind;
  - Shift+Enter and Alt+ArrowDown give null;
  - text: Enter gives next, Enter on the last field gives save, ArrowDown on the last field gives null, ArrowUp gives prev;
  - textarea: non-empty Enter gives null, empty Enter gives next, empty Enter on the last field gives save, ArrowDown mid-text gives null, ArrowDown at the end gives next, ArrowUp at the start gives prev;
  - picker: empty Enter gives null, filled Enter gives next, filled Enter on the last field gives save, ArrowDown gives next;
  - Tab and letters give null.
- DOM behaviour is verified with the `playwright-cli` flows below, not with unit tests.
- Runner: the existing `npm test`. No setup is needed.

## Contract changes
- none (FE-only, no endpoint).

## Boundaries
- Always: run tests before reporting, follow `docs/memory/CONVENTIONS.md`, smallest diff that passes. Keep price parsing and display byte-for-byte unchanged. Design any visible change (the hint line, focus rings) per `docs/agents/fe.md`.
- Ask first (via `orca orchestration ask`): new dependencies, schema changes, edits outside scope, a test or contract that looks wrong, or a reason to touch `components/ui/`.
- Never: edit or delete tests after the red commit, write docs/memory or docs/specs, commit secrets, push or merge. Never let a keyboard path bypass validation, a `ConfirmDialog` or `saleLockReason`. Never auto-save on picker selection.

## Open questions
- Enter on the last row's price saves the sale, as agreed in the plan. A user adding many rows may prefer Enter there to add a new row, with Ctrl+Enter to save. Default: save. To add a row, the user tabs to "Thêm hải sản" and presses Enter.

## Commands
- Test: `npm test && npm run build`
- Run: `npm run dev:web` (Vite on `127.0.0.1:5901`, strictPort). Check first with `lsof -nP -iTCP:5901 -sTCP:LISTEN`. In a fresh worktree, run `npm ci` first.

## Playwright
UI flows to verify with `playwright-cli` at 1440x900; flow 1 is also run at 390x844. Use only key presses after the page loads, with no clicks. Screenshots go to `artifacts/screenshots/005/<flow>-<width>.png`.
1. **Create with errors, then fix.**
   - `http://127.0.0.1:5901/sales/create`: the customer trigger is focused.
   - Ctrl+Enter: inline errors show and focus is on the customer trigger.
   - Type the first letter of a seed customer: the list opens, filtered. Enter picks it and focus moves to the date. Enter moves to the note. Enter (note empty) moves to row 1 seafood.
   - Space, then ArrowDown and Enter: the seafood is chosen and focus is on the supplier. Pick a supplier the same way: focus is on sold.
   - Type `2,5` and press Enter: focus is on dead. ArrowUp returns to sold. ArrowDown, then Enter: focus is on price, with its text selected when it is prefilled.
   - Type a price and press Enter: the page navigates to `/sales/<new id>`.
2. **Add a row.** On `/sales/create`, from row 1's price press Tab to reach "Thêm hải sản", then Enter. Row 2's seafood trigger is focused.
3. **Edit.**
   - On `/sales/<id from flow 1>`, Tab to "Sửa" and press Enter: the form opens with the customer focused.
   - Enter, Enter, Enter, Enter: focus passes through the filled customer, the date, the empty note and the filled seafood, and lands on the supplier.
   - Enter twice more reaches sold. Type a new quantity and press Ctrl+Enter: read-only detail shows the updated total.
   - A sale in the CLOSED statement still shows no "Sửa".
4. **Prices.** On `http://127.0.0.1:5901/prices`, Tab into the first price input and type a price. Enter: the next row's input is focused with its text selected. ArrowUp goes back. On the last row, Enter opens the "Lưu tất cả" confirmation.
5. **Seafood dialog.** On `http://127.0.0.1:5901/seafood`, open "Thêm" with the keyboard and type a name. Enter moves to the category, and Enter again saves. A success toast appears.

## Evidence required in worker_done (one consolidated report)
- Files changed + commit sha
- Per-subtask evidence (each implementer, tester)
- Test-commit SHA; test output re-run by the worker lead (command + pass/fail counts)
- Playwright screenshots/paths (if UI)
- Open issues / assumptions

## Failure semantics
Non-zero test exit or a test changed after the red commit = Task failed (not a deliverable).
