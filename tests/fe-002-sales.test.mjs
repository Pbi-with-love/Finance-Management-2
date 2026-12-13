import test from 'node:test'
import assert from 'node:assert/strict'
import { createSeedDb } from '../frontend/src/mock/data.ts'
import { activeStatementFor, allocatedQuantity } from '../frontend/src/lib/calc.ts'
import {
  saleTotals,
  validateSale,
  saleLockReason,
} from '../frontend/src/pages/sales/saleLogic.ts'

test('saleTotals sums quantities in integer grams, rounds per line, and treats null price as 0', () => {
  // 0.1 + 0.2 avoids floating-point drift
  const floatCheck = saleTotals([
    { soldQuantity: 0.1, deadQuantity: 0, unitPrice: 100000 },
    { soldQuantity: 0.2, deadQuantity: 0, unitPrice: 100000 },
  ])
  assert.equal(floatCheck.sold, 0.3)
  assert.equal(floatCheck.dead, 0)
  assert.equal(floatCheck.net, 0.3)
  assert.equal(floatCheck.amount, 30000)

  // 0.325 kg * 175500 = 57037.5 -> 57038 (ROUND_HALF_UP)
  const roundingCheck = saleTotals([
    { soldQuantity: 0.325, deadQuantity: 0, unitPrice: 175500 },
  ])
  assert.equal(roundingCheck.amount, 57038)

  // Amount is sum of rounded lines (57038 + 57038 = 114076, not Math.round(0.65 * 175500) = 114075)
  const sumOfRounded = saleTotals([
    { soldQuantity: 0.325, deadQuantity: 0, unitPrice: 175500 },
    { soldQuantity: 0.325, deadQuantity: 0, unitPrice: 175500 },
  ])
  assert.equal(sumOfRounded.sold, 0.65)
  assert.equal(sumOfRounded.net, 0.65)
  assert.equal(sumOfRounded.amount, 114076)

  // Null price counts as 0, dead quantity subtracted cleanly
  const withNullPrice = saleTotals([
    { soldQuantity: 2.5, deadQuantity: 0.5, unitPrice: null },
    { soldQuantity: 1.5, deadQuantity: 0.25, unitPrice: 200000 },
  ])
  assert.equal(withNullPrice.sold, 4)
  assert.equal(withNullPrice.dead, 0.75)
  assert.equal(withNullPrice.net, 3.25)
  assert.equal(withNullPrice.amount, 250000)
})

test('validateSale validates all required fields and business constraints', () => {
  const validItem = {
    seafoodId: 'HS001',
    supplierId: 'XU001',
    soldQuantity: 10,
    deadQuantity: null,
    unitPrice: 420000,
  }

  // Valid sale (null dead counts as 0)
  assert.deepEqual(
    validateSale({
      customerId: 'KH001',
      saleDate: '2026-12-13',
      items: [validItem],
    }),
    {},
  )

  // No items
  const noItems = validateSale({
    customerId: 'KH001',
    saleDate: '2026-12-13',
    items: [],
  })
  assert.ok(typeof noItems.items === 'string' && noItems.items.length > 0)

  // Missing customer
  const noCustomer = validateSale({
    customerId: null,
    saleDate: '2026-12-13',
    items: [validItem],
  })
  assert.ok(typeof noCustomer.customerId === 'string' && noCustomer.customerId.length > 0)

  // Missing date
  const noDate = validateSale({
    customerId: 'KH001',
    saleDate: null,
    items: [validItem],
  })
  assert.ok(typeof noDate.saleDate === 'string' && noDate.saleDate.length > 0)

  // Missing seafood
  const noSeafood = validateSale({
    customerId: 'KH001',
    saleDate: '2026-12-13',
    items: [{ ...validItem, seafoodId: null }],
  })
  assert.ok(
    typeof noSeafood['items.0.seafoodId'] === 'string' &&
      noSeafood['items.0.seafoodId'].length > 0,
  )

  // Missing supplier
  const noSupplier = validateSale({
    customerId: 'KH001',
    saleDate: '2026-12-13',
    items: [{ ...validItem, supplierId: null }],
  })
  assert.ok(
    typeof noSupplier['items.0.supplierId'] === 'string' &&
      noSupplier['items.0.supplierId'].length > 0,
  )

  // Missing price
  const noPrice = validateSale({
    customerId: 'KH001',
    saleDate: '2026-12-13',
    items: [{ ...validItem, unitPrice: null }],
  })
  assert.ok(
    typeof noPrice['items.0.unitPrice'] === 'string' &&
      noPrice['items.0.unitPrice'].length > 0,
  )

  // sold <= 0
  const soldZero = validateSale({
    customerId: 'KH001',
    saleDate: '2026-12-13',
    items: [{ ...validItem, soldQuantity: 0 }],
  })
  assert.ok(
    typeof soldZero['items.0.soldQuantity'] === 'string' &&
      soldZero['items.0.soldQuantity'].length > 0,
  )

  // negative dead
  const negDead = validateSale({
    customerId: 'KH001',
    saleDate: '2026-12-13',
    items: [{ ...validItem, deadQuantity: -0.5 }],
  })
  assert.ok(
    typeof negDead['items.0.deadQuantity'] === 'string' &&
      negDead['items.0.deadQuantity'].length > 0,
  )

  // dead > sold
  const deadGtSold = validateSale({
    customerId: 'KH001',
    saleDate: '2026-12-13',
    items: [{ ...validItem, soldQuantity: 5, deadQuantity: 5.5 }],
  })
  assert.ok(
    typeof deadGtSold['items.0.deadQuantity'] === 'string' &&
      deadGtSold['items.0.deadQuantity'].length > 0,
  )

  // negative price
  const negPrice = validateSale({
    customerId: 'KH001',
    saleDate: '2026-12-13',
    items: [{ ...validItem, unitPrice: -1000 }],
  })
  assert.ok(
    typeof negPrice['items.0.unitPrice'] === 'string' &&
      negPrice['items.0.unitPrice'].length > 0,
  )
})

test('saleLockReason identifies closed-statement, allocated, open, and cancelled-released sales on seed data', () => {
  const db = createSeedDb('2026-12-13')

  // 1. Sale in a CLOSED customer statement
  const closedStmt = db.statements.find(
    (s) => s.type === 'CUSTOMER' && s.status === 'CLOSED',
  )
  assert.ok(closedStmt, 'seed must have a CLOSED customer statement')
  const closedStmtItem = db.statementItems.find(
    (si) => si.statementId === closedStmt.id && si.saleItemId !== null && si.releasedAt === null,
  )
  assert.ok(closedStmtItem?.saleItemId)
  const closedSaleId = db.saleItems.find((i) => i.id === closedStmtItem.saleItemId)?.saleId
  assert.ok(closedSaleId)
  assert.equal(saleLockReason(db, closedSaleId), 'Phiếu đã chốt bảng kê')

  // 2. Sale with an allocated dead item (and not in an active statement)
  const allocatedSale = db.sales.find((sale) => {
    const items = db.saleItems.filter((i) => i.saleId === sale.id)
    const hasActiveStmt = items.some(
      (i) => activeStatementFor(db, { saleItemId: i.id }) !== null,
    )
    const hasAlloc = items.some(
      (i) => allocatedQuantity(i.id, db.seafoodDeadItems) > 0,
    )
    return !hasActiveStmt && hasAlloc
  })
  assert.ok(allocatedSale, 'seed must have a sale locked solely by allocation')
  assert.equal(
    saleLockReason(db, allocatedSale.id),
    'Phiếu đã có hàng chết được phân bổ',
  )

  // 3. Open sale (neither in active statement nor allocated)
  const openSale = db.sales.find((sale) => {
    const items = db.saleItems.filter((i) => i.saleId === sale.id)
    const hasActiveStmt = items.some(
      (i) => activeStatementFor(db, { saleItemId: i.id }) !== null,
    )
    const hasAlloc = items.some(
      (i) => allocatedQuantity(i.id, db.seafoodDeadItems) > 0,
    )
    return !hasActiveStmt && !hasAlloc
  })
  assert.ok(openSale, 'seed must have an open sale')
  assert.equal(saleLockReason(db, openSale.id), null)

  // 4. Sale whose items were released by the CANCELLED statement (and not allocated)
  const cancelledStmt = db.statements.find(
    (s) => s.type === 'CUSTOMER' && s.status === 'CANCELLED',
  )
  assert.ok(cancelledStmt, 'seed must have a CANCELLED customer statement')
  const releasedSaleItemIds = new Set(
    db.statementItems
      .filter((si) => si.statementId === cancelledStmt.id && si.saleItemId !== null)
      .map((si) => si.saleItemId),
  )
  const releasedSale = db.sales.find((sale) => {
    const items = db.saleItems.filter((i) => i.saleId === sale.id)
    const wasInCancelled = items.some((i) => releasedSaleItemIds.has(i.id))
    const hasActiveStmt = items.some(
      (i) => activeStatementFor(db, { saleItemId: i.id }) !== null,
    )
    const hasAlloc = items.some(
      (i) => allocatedQuantity(i.id, db.seafoodDeadItems) > 0,
    )
    return wasInCancelled && !hasActiveStmt && !hasAlloc
  })
  assert.ok(releasedSale, 'seed must have a sale released by CANCELLED statement')
  assert.equal(saleLockReason(db, releasedSale.id), null)
})
