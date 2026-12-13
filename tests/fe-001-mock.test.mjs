import test from 'node:test'
import assert from 'node:assert/strict'
import { createSeedDb } from '../frontend/src/mock/data.ts'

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

  assert.ok(db1.seafoodDead.length >= 5, `expected ~6 dead records, got ${db1.seafoodDead.length}`)
  assert.ok(db1.seafoodDead.every((d) => /^CC\d{4}$/.test(d.id)))
  assert.ok(db1.seafoodDeadItems.every((i) => /^CC\d{4}-\d+$/.test(i.id)))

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

  // Dead seafood allocations:
  // - allocations <= dead per saleItem
  // - sum of allocations === record.deadQuantity for linked records
  // - supplier & seafood match
  // - at least 1 manual unlinked record exists
  const saleItemMap = new Map(db.saleItems.map((i) => [i.id, i]))
  const deadMap = new Map(db.seafoodDead.map((d) => [d.id, d]))
  const allocBySaleItem = new Map()
  const allocByDead = new Map()

  for (const di of db.seafoodDeadItems) {
    const si = saleItemMap.get(di.saleItemId)
    const rec = deadMap.get(di.seafoodDeadId)
    assert.ok(si, `missing saleItem ${di.saleItemId}`)
    assert.ok(rec, `missing seafoodDead ${di.seafoodDeadId}`)
    assert.equal(si.supplierId, rec.supplierId, `supplier mismatch on ${di.id}`)
    assert.equal(si.seafoodId, rec.seafoodId, `seafood mismatch on ${di.id}`)
    assert.ok(di.allocatedQuantity > 0)
    allocBySaleItem.set(si.id, (allocBySaleItem.get(si.id) ?? 0) + di.allocatedQuantity)
    allocByDead.set(rec.id, (allocByDead.get(rec.id) ?? 0) + di.allocatedQuantity)
  }

  for (const [saleItemId, totalAlloc] of allocBySaleItem.entries()) {
    const si = saleItemMap.get(saleItemId)
    assert.ok(totalAlloc <= si.deadQuantity + 1e-9, `over-allocated ${saleItemId}: ${totalAlloc} > ${si.deadQuantity}`)
  }

  let unlinkedCount = 0
  for (const rec of db.seafoodDead) {
    const totalAlloc = allocByDead.get(rec.id) ?? 0
    if (totalAlloc === 0) {
      unlinkedCount++
    } else {
      assert.ok(Math.abs(totalAlloc - rec.deadQuantity) < 1e-6, `linked record ${rec.id} alloc ${totalAlloc} != ${rec.deadQuantity}`)
    }
  }
  assert.ok(unlinkedCount >= 1, 'expected at least 1 manual unlinked dead record')

  // Statements: no transaction in two active statements; cancelled items released; totalAmount === sum(items)
  const stmtMap = new Map(db.statements.map((s) => [s.id, s]))
  const activeSaleItems = new Set()
  const activeDead = new Set()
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
        assert.ok(!activeSaleItems.has(si.saleItemId), `saleItem ${si.saleItemId} in two active statements`)
        activeSaleItems.add(si.saleItemId)
      }
      if (si.seafoodDeadId) {
        assert.ok(!activeDead.has(si.seafoodDeadId), `seafoodDead ${si.seafoodDeadId} in two active statements`)
        activeDead.add(si.seafoodDeadId)
      }
    }
  }

  for (const stmt of db.statements) {
    assert.equal(stmt.totalAmount, sumByStmt.get(stmt.id) ?? 0, `totalAmount mismatch for ${stmt.id}`)
  }
})
