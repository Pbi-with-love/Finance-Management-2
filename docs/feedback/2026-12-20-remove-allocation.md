# Feedback 2 — Remove allocation (2026-12-20)

Source: customer, relayed by the user.

## Raw
- Remove statuses for now; remove allocation (phân bổ): confusing, the customer does not understand how it works.
- The customer reconciles dead crab with suppliers themselves; no need to manage it in the app.

## Decisions (user, 2026-12-20)
- Remove allocation, dead records (`CC…`), tab 1 "Hàng chết từ khách", create-from-sales and manual-record dialogs.
- Remove only status group (a): allocation and settlement badges (Chưa ghi nhận / Một phần / Đã phân bổ / Đang mở / Đã chốt / Đã quyết toán on dead seafood). Keep statement status (b) and active/inactive (c).
- Dead-seafood tree (spec 006 UI) now reads sale items with dead quantity > 0: supplier -> sale date -> customer.
- Price per crab type per supplier is typed by hand in the tree (empty by default, not saved); totals show once prices are entered.
- Supplier statements stay: created from the tree with the typed prices; the statement stores the prices (statement items keep unit price and amount).
- Customer statements unchanged: (sold − dead) × price.
- Statement periods may not overlap for the same party (spec 008).
