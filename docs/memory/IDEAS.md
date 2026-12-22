# Ideas backlog
Ideas not specced yet; Opus reviews this at every plan step. Owner: Opus (the user may add lines).

- FE, small: invalid text typed in a sale quantity or price cell disappears when supplier blocks merge or split, leaving a red cell that looks empty (saving is still blocked). Cause: `QuantityInput` and `CurrencyInput` keep the raw text locally. Found in the 013 review.
- BE 015, rule B (no new dead quantity in a closed supplier period, 409 `PERIOD_CLOSED`) may be revisited: the user said "sửa sau" (2026-12-22).
- FE wiring to the real API: **on hold until the user says so** (2026-12-22). For that spec: load sales by date range, because `GET /api/sales` without dates returned 23 MB in 0.8 s for 20,000 sales with 4 lines each, while one month was 0.7 MB in 54 ms; send the opened sale's `updatedAt` with `PUT` and `DELETE` (spec 020), and on 409 `SALE_CHANGED` keep the typed data on screen while offering to reload; in the statement form the default period ends today and future dates cannot be chosen (user decision, 2026-12-22).
