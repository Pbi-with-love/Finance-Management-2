# Glossary

One term per line: `Term` — meaning. Same names in specs, tests and code.

- `Dead quantity` (`deadQuantity`, "SL chết") — kg of a sale item that died; entered on the sale, deducted from the customer amount: (sold − dead) × price.
- `Dead-seafood tree` (`buildDeadTree`) — `/dead-seafood` view of sale items with dead quantity > 0: supplier → sale date → customer → line.
- `Dead price` (`DeadTreePrices`) — VND/kg typed per supplier + seafood in the tree to value dead crab; not persisted.
- `Supplier statement` (SUPPLIER `Statement`) — closed claim to a supplier for dead quantity × dead price over a period, created from the dead-seafood tree; stores the prices in its items.
- Removed (spec 007): allocation, dead record (`SeafoodDead`, `CC…`), allocation/settlement states. Do not reintroduce these names.
