# Ideas backlog
Ideas not specced yet; Opus reviews this at every plan step. Owner: Opus (the user may add lines).

- FE, small: invalid text typed in a sale quantity or price cell disappears when supplier blocks merge or split, leaving a red cell that looks empty (saving is still blocked). Cause: `QuantityInput` and `CurrencyInput` keep the raw text locally. Found in the 013 review.
- BE 015, rule B (no new dead quantity in a closed supplier period, 409 `PERIOD_CLOSED`) may be revisited: the user said "sửa sau" (2026-12-22).
