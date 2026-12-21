# Ideas backlog
Ideas not specced yet; Opus reviews this at every plan step. Owner: Opus (the user may add lines).

- FE, small: invalid text typed in a sale quantity or price cell disappears when supplier blocks merge or split, leaving a red cell that looks empty (saving is still blocked). Cause: `QuantityInput` and `CurrencyInput` keep the raw text locally. Found in the 013 review.
- BE 015, decided by the user (2026-12-22): a sale cannot be created on, or moved to, a date inside a customer statement period that is CLOSED or SETTLED for that customer. Answer 409 naming the statement (`Ngày 05/12/2026 đã nằm trong bảng kê BK0001`) and tell the user to use a date in the next period. Decide in the spec whether dead quantity needs the same rule for a closed supplier statement. The frontend shows the message when it moves to the API.
