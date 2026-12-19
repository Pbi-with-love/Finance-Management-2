# Feedback 1 — Dead seafood UI (2026-12-19)

Source: customer, relayed by the user. Image: `img/feedback.jpeg` (handwritten sheet "A Cốt Cua Chết").

## Raw
- Dead-crab view grouped by: date -> customer -> supplier (xưởng).
- Rows must be clickable like the sales list: the eye icon opens the record detail.
- List layout should look like the handwritten sheet.

## What the sheet shows
- One sheet per supplier ("A Cốt"), dated entries 18/8 … 31/8.
- Per date: customer name, then one line per crab grade: `qty grade × price = amount`
  (e.g. `0,8 đơn × 120 = 96`, `1,3 tố × 150 = 195`; grades đơn / tố / gạch / y with their own price).
- A customer with nothing dead is still listed with `0` / "không".
- Grand total at the bottom (Tổng: 2448). Amounts are in thousand VND.

## Decisions (user, 2026-12-19)
- Grouping: supplier (xưởng) -> date -> customer, shown as a tree like the sheet.
- No per-row click / eye detail (dropped; earlier "like sales" detail idea superseded).
- Applies to tab 2 "Phiếu cua chết của xưởng" (the sheet is a supplier claim at the settlement price); tab 1 unchanged.
- Tree replaces the tab 2 table entirely (no Tree/Table toggle).
- Customers with 0 dead are not shown.
