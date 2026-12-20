import test from 'node:test'
import assert from 'node:assert/strict'
import { createSeedDb } from '../frontend/src/mock/data.ts'
import { lineAmount } from '../frontend/src/lib/calc.ts'

test('createSeedDb is deterministic and produces expected entity counts and readable IDs', () => {
  const db1 = createSeedDb('2026-12-13')
  const db2 = createSeedDb('2026-12-13')
  assert.deepEqual(db1, db2)

  assert.equal(db1.customers.length, 8)
  assert.equal(db1.customers.filter((c) => !c.isActive).length, 1)
  assert.ok(db1.customers.every((c) => /^KH\d{3}$/.test(c.id)))

  assert.equal(db1.suppliers.length, 4)
  assert.equal(db1.suppliers.filter((s) => !s.isActive).length, 1)
  assert.ok(db1.suppliers.every((s) => /^XU\d{3}$/.test(s.id)))

  assert.equal(db1.seafood.length, 8)
  assert.equal(db1.seafood.filter((s) => !s.isActive).length, 1)
  assert.ok(db1.seafood.every((s) => /^HS\d{3}$/.test(s.id)))

  assert.ok(db1.sales.length >= 35 && db1.sales.length <= 50, `expected ~40 sales, got ${db1.sales.length}`)
  assert.ok(db1.sales.every((s) => /^PK\d{4}$/.test(s.id)))
  assert.ok(db1.saleItems.every((i) => /^PK\d{4}-\d+$/.test(i.id)))

  assert.equal('seafoodDead' in db1, false)
  assert.equal('seafoodDeadItems' in db1, false)

  assert.ok(db1.statements.length >= 4)
  assert.ok(db1.statements.every((s) => /^BK\d{4}$/.test(s.id)))
  assert.ok(db1.statements.some((s) => s.type === 'CUSTOMER' && s.status === 'CLOSED'))
  assert.ok(db1.statements.some((s) => s.type === 'CUSTOMER' && s.status === 'SETTLED'))
  assert.ok(db1.statements.some((s) => s.type === 'SUPPLIER' && s.status === 'CLOSED'))
  assert.ok(db1.statements.some((s) => s.status === 'CANCELLED'))

  assert.equal(db1.backups.length, 2)
  assert.ok(db1.backups.every((b) => /^SL\d{4}$/.test(b.id)))
})

test('createSeedDb satisfies all business invariants', () => {
  const today = '2026-12-13'
  const db = createSeedDb(today)

  // Daily prices: 2 seafood missing today's general price, some customer-specific prices exist
  const todayGeneral = new Set(
    db.dailyPrices
      .filter((p) => p.priceDate === today && p.customerId === null)
      .map((p) => p.seafoodId),
  )
  const activeSeafood = db.seafood.filter((s) => s.isActive)
  const missingToday = activeSeafood.filter((s) => !todayGeneral.has(s.id))
  assert.equal(missingToday.length, 2, `expected 2 active seafood missing today's general price, got ${missingToday.length}`)
  assert.ok(db.dailyPrices.some((p) => p.customerId !== null), 'expected customer-specific prices')

  // Sale items: dead <= sold, sold > 0, every sale has 1-4 items
  const itemsBySale = new Map()
  for (const item of db.saleItems) {
    assert.ok(item.soldQuantity > 0, `soldQuantity must be > 0 for ${item.id}`)
    assert.ok(item.deadQuantity >= 0 && item.deadQuantity <= item.soldQuantity, `dead <= sold for ${item.id}`)
    itemsBySale.set(item.saleId, (itemsBySale.get(item.saleId) ?? 0) + 1)
  }
  for (const sale of db.sales) {
    const count = itemsBySale.get(sale.id) ?? 0
    assert.ok(count >= 1 && count <= 4, `sale ${sale.id} must have 1-4 items, got ${count}`)
  }

  // No dead records / allocations; seed has a supplier+date with >= 2 distinct customers having deadQuantity > 0
  assert.equal('seafoodDead' in db, false)
  assert.equal('seafoodDeadItems' in db, false)

  const saleMap = new Map(db.sales.map((s) => [s.id, s]))
  const saleItemMap = new Map(db.saleItems.map((i) => [i.id, i]))
  const customersBySupplierDate = new Map()
  for (const item of db.saleItems) {
    if (item.deadQuantity <= 0) continue
    const sale = saleMap.get(item.saleId)
    assert.ok(sale, `missing sale ${item.saleId}`)
    const key = `${item.supplierId}:${sale.saleDate}`
    let set = customersBySupplierDate.get(key)
    if (!set) {
      set = new Set()
      customersBySupplierDate.set(key, set)
    }
    set.add(sale.customerId)
  }
  assert.ok(
    Array.from(customersBySupplierDate.values()).some((set) => set.size >= 2),
    'expected a supplier+date with >= 2 distinct customers having deadQuantity > 0',
  )

  // Statements: no transaction in two active statements of the same type; cancelled items released; totalAmount === sum(items)
  const stmtMap = new Map(db.statements.map((s) => [s.id, s]))
  const activeByTypeAndSaleItem = new Set()
  const sumByStmt = new Map()

  for (const si of db.statementItems) {
    const stmt = stmtMap.get(si.statementId)
    assert.ok(stmt, `missing statement ${si.statementId}`)
    sumByStmt.set(stmt.id, (sumByStmt.get(stmt.id) ?? 0) + si.amount)

    if (stmt.status === 'CANCELLED') {
      assert.notEqual(si.releasedAt, null, `cancelled statement item ${si.id} must have releasedAt`)
    } else {
      assert.equal(si.releasedAt, null, `active statement item ${si.id} must have releasedAt === null`)
      if (si.saleItemId) {
        const key = `${stmt.type}:${si.saleItemId}`
        assert.ok(!activeByTypeAndSaleItem.has(key), `saleItem ${si.saleItemId} in two active ${stmt.type} statements`)
        activeByTypeAndSaleItem.add(key)
      }
    }

    if (stmt.type === 'SUPPLIER') {
      assert.ok(si.saleItemId, `SUPPLIER statement item ${si.id} must have saleItemId`)
      const item = saleItemMap.get(si.saleItemId)
      assert.ok(item, `missing saleItem ${si.saleItemId}`)
      assert.equal(item.supplierId, stmt.supplierId, `supplier mismatch on ${si.id}`)
      assert.equal(si.quantity, item.deadQuantity, `quantity must equal deadQuantity on ${si.id}`)
      assert.equal(si.deadQuantity, 0, `deadQuantity must be 0 on SUPPLIER statement item ${si.id}`)
      assert.equal(si.amount, lineAmount(si.quantity, si.unitPrice), `amount mismatch on ${si.id}`)
    }
  }

  for (const stmt of db.statements) {
    assert.equal(stmt.totalAmount, sumByStmt.get(stmt.id) ?? 0, `totalAmount mismatch for ${stmt.id}`)
  }
})
