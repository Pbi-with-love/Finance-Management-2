# Glossary

One term per line: `Term` — meaning. Same names in specs, tests and code.

- `Sale ledger` (`SaleItemsLedger`) — wide-screen (>= 1280px) layout of a sale's lines in the entry form: one supplier block per supplier, one row per seafood.
- `Supplier block` — the lines of one sale that share a supplier, shown with a subtotal ("Cộng"); lines without a supplier form the unassigned block. Display only, not stored.
- `Default supplier` (`defaultSupplierId`, "Xưởng mặc định") — optional supplier of a customer, used only to prefill lines of a new sale; a line may use another supplier, and changing it never changes existing sales.
- `Dead quantity` (`deadQuantity`, "SL chết") — kg of a sale item that died; entered on the sale, deducted from the customer amount: (sold − dead) × price.
- `Dead-seafood tree` (`buildDeadTree`) — `/dead-seafood` view of sale items with dead quantity > 0: supplier → sale date → customer → line.
- `Dead price` (`DeadTreePrices`) — VND/kg typed per supplier + seafood in the tree to value dead crab; not persisted.
- `Supplier statement` (SUPPLIER `Statement`) — closed claim to a supplier for dead quantity × dead price over a period, created from the dead-seafood tree; stores the prices in its items.
- Removed (spec 007): allocation, dead record (`SeafoodDead`, `CC…`), allocation/settlement states. Do not reintroduce these names.
- `User` (`users`) — an admin account that can log in, no roles; `username` is stored trimmed and in lower case. Not a customer.
- `Session` (`sessions`) — one login of a user, valid for 7 days or until logout; the browser holds its token in the `fm_session` cookie, the database only a hash.
- `Daily price` (`DailyPrice`, `daily_prices`) — VND/kg of one seafood on one day: the general price ("Giá bán chung", `customerId` null) or a customer price ("Giá riêng"), which wins over the general one for that customer.
- `Locked sale` (`isLocked`) — a sale with a line in a closed or settled statement, customer or supplier; it cannot be edited or deleted until that statement is cancelled.
- `Sale version` (`updatedAt` of a sale) — the state of the sale a user opened; sent back on save and delete, and refused with `SALE_CHANGED` when the sale was saved since.
- `Closed period` (`PERIOD_CLOSED`) — the days of a closed or settled statement, both ends included. Customer: no sale of that customer can be created on or moved to them. Supplier: no dead quantity of that supplier can be added on them.
- `Expected total` (`expectedTotal`) — the total the user saw and confirmed when closing a statement; the server only compares it with its own total and refuses with `STATEMENT_CHANGED` when they differ.
