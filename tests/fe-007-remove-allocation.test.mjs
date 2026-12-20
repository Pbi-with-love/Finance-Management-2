import test from 'node:test'
import assert from 'node:assert/strict'
import { buildDeadTree } from '../frontend/src/pages/dead-seafood/deadTree.ts'
import {
  activeStatementFor,
  buildStatementLines,
  lineAmount,
} from '../frontend/src/lib/calc.ts'
import { saleLockReason } from '../frontend/src/pages/sales/saleLogic.ts'
import { createSeedDb } from '../frontend/src/mock/data.ts'

const ts = '2026-12-10T01:00:00Z'
const NO_FILTER = { supplierId: null, from: null, to: null }

function buildTreeFixture() {
  return {
    suppliers: [
      { id: 'XU002', name: 'Xưởng Năm Căn', isActive: true, createdAt: ts, updatedAt: ts },
      { id: 'XU001', name: 'Xưởng A Cốt', isActive: true, createdAt: ts, updatedAt: ts },
    ],
    customers: [
      { id: 'KH003', name: 'Thu', isActive: true, createdAt: ts, updatedAt: ts },
      { id: 'KH001', name: 'An', isActive: true, createdAt: ts, updatedAt: ts },
      { id: 'KH002', name: 'Hoa', isActive: true, createdAt: ts, updatedAt: ts },
      { id: 'KH004', name: 'Bình', isActive: true, createdAt: ts, updatedAt: ts },
    ],
    seafood: [
      { id: 'HS002', name: 'Cua gạch', category: 'CRAB', isActive: true, createdAt: ts, updatedAt: ts },
      { id: 'HS001', name: 'Cua đơn', category: 'CRAB', isActive: true, createdAt: ts, updatedAt: ts },
    ],
    sales: [
      { id: 'PK0004', customerId: 'KH002', saleDate: '2026-12-12', note: null, createdAt: ts, updatedAt: ts },
      { id: 'PK0001', customerId: 'KH003', saleDate: '2026-12-10', note: null, createdAt: ts, updatedAt: ts },
      { id: 'PK0002', customerId: 'KH001', saleDate: '2026-12-10', note: null, createdAt: ts, updatedAt: ts },
      { id: 'PK0003', customerId: 'KH004', saleDate: '2026-12-10', note: null, createdAt: ts, updatedAt: ts },
      { id: 'PK0005', customerId: 'KH001', saleDate: '2026-12-11', note: null, createdAt: ts, updatedAt: ts },
    ],
    saleItems: [
      // XU001 on 2026-12-10: two customers (KH003 Thu, KH001 An), two lines for KH001 out of id order
      { id: 'PK0001-1', saleId: 'PK0001', supplierId: 'XU001', seafoodId: 'HS002', soldQuantity: 10, deadQuantity: 1.2, unitPrice: 400000, createdAt: ts, updatedAt: ts },
      { id: 'PK0002-2', saleId: 'PK0002', supplierId: 'XU001', seafoodId: 'HS002', soldQuantity: 6, deadQuantity: 0.5, unitPrice: 400000, createdAt: ts, updatedAt: ts },
      { id: 'PK0002-1', saleId: 'PK0002', supplierId: 'XU001', seafoodId: 'HS001', soldQuantity: 8, deadQuantity: 1.5, unitPrice: 200000, createdAt: ts, updatedAt: ts },
      // Zero dead -> must be absent (so KH004 Bình is absent)
      { id: 'PK0003-1', saleId: 'PK0003', supplierId: 'XU001', seafoodId: 'HS001', soldQuantity: 5, deadQuantity: 0, unitPrice: 200000, createdAt: ts, updatedAt: ts },
      // XU001 on 2026-12-12
      { id: 'PK0004-1', saleId: 'PK0004', supplierId: 'XU001', seafoodId: 'HS001', soldQuantity: 4, deadQuantity: 1, unitPrice: 200000, createdAt: ts, updatedAt: ts },
      // XU002 on 2026-12-11
      { id: 'PK0005-1', saleId: 'PK0005', supplierId: 'XU002', seafoodId: 'HS001', soldQuantity: 7, deadQuantity: 2, unitPrice: 210000, createdAt: ts, updatedAt: ts },
    ],
  }
}

test('tree grouping: dead=0 absent, specified order, >=2 customers on a day, catalog name, and filters', () => {
  const db = buildTreeFixture()
  const tree = buildDeadTree(db, NO_FILTER)

  // Suppliers ordered by name (vi): Xưởng A Cốt before Xưởng Năm Căn
  assert.deepEqual(
    tree.suppliers.map((s) => ({ id: s.supplierId, name: s.name })),
    [
      { id: 'XU001', name: 'Xưởng A Cốt' },
      { id: 'XU002', name: 'Xưởng Năm Căn' },
    ],
  )

  const xu1 = tree.suppliers[0]
  // Days ascending
  assert.deepEqual(
    xu1.days.map((d) => d.date),
    ['2026-12-10', '2026-12-12'],
  )

  // Day 2026-12-10 has >= 2 customers ordered by name (An before Thu), Bình (dead=0) absent
  const day1 = xu1.days[0]
  assert.deepEqual(
    day1.customers.map((c) => ({ id: c.customerId, name: c.name })),
    [
      { id: 'KH001', name: 'An' },
      { id: 'KH003', name: 'Thu' },
    ],
  )

  // Lines ordered by saleItemId, with catalog seafoodName
  assert.deepEqual(
    day1.customers[0].lines.map((l) => ({
      saleItemId: l.saleItemId,
      saleId: l.saleId,
      seafoodId: l.seafoodId,
      seafoodName: l.seafoodName,
      quantity: l.quantity,
    })),
    [
      { saleItemId: 'PK0002-1', saleId: 'PK0002', seafoodId: 'HS001', seafoodName: 'Cua đơn', quantity: 1.5 },
      { saleItemId: 'PK0002-2', saleId: 'PK0002', seafoodId: 'HS002', seafoodName: 'Cua gạch', quantity: 0.5 },
    ],
  )

  // Filter by supplierId
  const onlyXu2 = buildDeadTree(db, { supplierId: 'XU002', from: null, to: null })
  assert.deepEqual(onlyXu2.suppliers.map((s) => s.supplierId), ['XU002'])
  assert.deepEqual(onlyXu2.suppliers[0].days.map((d) => d.date), ['2026-12-11'])

  // Inclusive date range [2026-12-11, 2026-12-12] drops 2026-12-10
  const byRange = buildDeadTree(db, { supplierId: null, from: '2026-12-11', to: '2026-12-12' })
  assert.deepEqual(byRange.suppliers.map((s) => s.supplierId), ['XU001', 'XU002'])
  assert.deepEqual(byRange.suppliers[0].days.map((d) => d.date), ['2026-12-12'])
  assert.deepEqual(byRange.suppliers[1].days.map((d) => d.date), ['2026-12-11'])

  // All-excluding filter returns empty tree with total: 0
  const empty = buildDeadTree(db, { supplierId: null, from: '2027-01-01', to: '2027-01-31' })
  assert.deepEqual(empty, { suppliers: [], total: 0 })
})

test('prices: null when missing or 0, partial leaves totals null, full computes sums, scoped per supplier, seafood distinct & sorted', () => {
  const db = buildTreeFixture()

  // 1. No prices -> all unitPrice, amount, and totals are null
  const unpriced = buildDeadTree(db, NO_FILTER)
  assert.equal(unpriced.total, null)
  for (const sup of unpriced.suppliers) {
    assert.equal(sup.total, null)
    for (const day of sup.days) {
      assert.equal(day.total, null)
      for (const cust of day.customers) {
        for (const line of cust.lines) {
          assert.equal(line.unitPrice, null)
          assert.equal(line.amount, null)
        }
      }
    }
  }

  // supplier.seafood is distinct and sorted by Vietnamese name
  assert.deepEqual(unpriced.suppliers[0].seafood, [
    { seafoodId: 'HS001', name: 'Cua đơn' },
    { seafoodId: 'HS002', name: 'Cua gạch' },
  ])
  assert.deepEqual(unpriced.suppliers[1].seafood, [
    { seafoodId: 'HS001', name: 'Cua đơn' },
  ])

  // 2. Partial pricing for XU001 (only HS001 priced) + price 0 for HS002 counts as unpriced
  const partial = buildDeadTree(db, NO_FILTER, {
    XU001: { HS001: 120000, HS002: 0 },
  })
  const xu1Partial = partial.suppliers[0]
  const day1Partial = xu1Partial.days[0] // 2026-12-10 has HS001 and HS002
  const day2Partial = xu1Partial.days[1] // 2026-12-12 has only HS001

  const anLines = day1Partial.customers[0].lines
  assert.equal(anLines[0].seafoodId, 'HS001')
  assert.equal(anLines[0].unitPrice, 120000)
  assert.equal(anLines[0].amount, lineAmount(1.5, 120000))
  assert.equal(anLines[1].seafoodId, 'HS002')
  assert.equal(anLines[1].unitPrice, null)
  assert.equal(anLines[1].amount, null)

  assert.equal(day1Partial.total, null)
  assert.equal(day2Partial.total, lineAmount(1, 120000))
  assert.equal(xu1Partial.total, null)
  assert.equal(partial.total, null)

  // Price for XU001 does NOT price XU002
  const xu2Partial = partial.suppliers[1]
  assert.equal(xu2Partial.total, null)
  assert.equal(xu2Partial.days[0].customers[0].lines[0].unitPrice, null)
  assert.equal(xu2Partial.days[0].customers[0].lines[0].amount, null)

  // 3. All priced -> totals equal sums of lineAmount
  const full = buildDeadTree(db, NO_FILTER, {
    XU001: { HS001: 120000, HS002: 250000 },
    XU002: { HS001: 150000 },
  })
  const xu1Day1Expected =
    lineAmount(1.5, 120000) + lineAmount(0.5, 250000) + lineAmount(1.2, 250000)
  const xu1Day2Expected = lineAmount(1, 120000)
  const xu1Expected = xu1Day1Expected + xu1Day2Expected
  const xu2Expected = lineAmount(2, 150000)

  assert.equal(full.suppliers[0].days[0].total, xu1Day1Expected)
  assert.equal(full.suppliers[0].days[1].total, xu1Day2Expected)
  assert.equal(full.suppliers[0].total, xu1Expected)
  assert.equal(full.suppliers[1].total, xu2Expected)
  assert.equal(full.total, xu1Expected + xu2Expected)
})

test('SUPPLIER statement lines, activeStatementFor with type, and saleLockReason', () => {
  const db = {
    seafood: [
      { id: 'HS001', name: 'Cua đơn', category: 'CRAB', isActive: true, createdAt: ts, updatedAt: ts },
      { id: 'HS002', name: 'Cua gạch', category: 'CRAB', isActive: true, createdAt: ts, updatedAt: ts },
    ],
    sales: [
      { id: 'PK0001', customerId: 'KH001', saleDate: '2026-12-10', note: null, createdAt: ts, updatedAt: ts },
      { id: 'PK0002', customerId: 'KH001', saleDate: '2026-12-11', note: null, createdAt: ts, updatedAt: ts },
      { id: 'PK0003', customerId: 'KH001', saleDate: '2026-12-12', note: null, createdAt: ts, updatedAt: ts },
      { id: 'PK0004', customerId: 'KH001', saleDate: '2026-12-13', note: null, createdAt: ts, updatedAt: ts },
    ],
    saleItems: [
      // In active CUSTOMER statement -> STILL included in SUPPLIER statement
      { id: 'PK0001-1', saleId: 'PK0001', supplierId: 'XU001', seafoodId: 'HS001', soldQuantity: 10, deadQuantity: 1.5, unitPrice: 200000, createdAt: ts, updatedAt: ts },
      // In active SUPPLIER statement -> excluded from SUPPLIER, STILL included in CUSTOMER
      { id: 'PK0002-1', saleId: 'PK0002', supplierId: 'XU001', seafoodId: 'HS001', soldQuantity: 8, deadQuantity: 1, unitPrice: 200000, createdAt: ts, updatedAt: ts },
      // In CANCELLED SUPPLIER statement -> re-included in SUPPLIER
      { id: 'PK0003-2', saleId: 'PK0003', supplierId: 'XU001', seafoodId: 'HS002', soldQuantity: 5, deadQuantity: 0.5, unitPrice: 400000, createdAt: ts, updatedAt: ts },
      // Same day as PK0003-2, earlier item id -> must sort before PK0003-2
      { id: 'PK0003-1', saleId: 'PK0003', supplierId: 'XU001', seafoodId: 'HS001', soldQuantity: 5, deadQuantity: 0.25, unitPrice: 200000, createdAt: ts, updatedAt: ts },
      // deadQuantity === 0 -> never in SUPPLIER
      { id: 'PK0004-1', saleId: 'PK0004', supplierId: 'XU001', seafoodId: 'HS001', soldQuantity: 6, deadQuantity: 0, unitPrice: 200000, createdAt: ts, updatedAt: ts },
    ],
    statements: [
      { id: 'BK0001', type: 'CUSTOMER', customerId: 'KH001', supplierId: null, partyName: 'An', startDate: '2026-12-01', endDate: '2026-12-10', totalAmount: 1700000, status: 'CLOSED', closedAt: ts, settledAt: null, createdAt: ts, updatedAt: ts },
      { id: 'BK0002', type: 'SUPPLIER', customerId: null, supplierId: 'XU001', partyName: 'Xưởng 1', startDate: '2026-12-11', endDate: '2026-12-11', totalAmount: 120000, status: 'CLOSED', closedAt: ts, settledAt: null, createdAt: ts, updatedAt: ts },
      { id: 'BK0003', type: 'SUPPLIER', customerId: null, supplierId: 'XU001', partyName: 'Xưởng 1', startDate: '2026-12-12', endDate: '2026-12-12', totalAmount: 125000, status: 'CANCELLED', closedAt: ts, settledAt: null, createdAt: ts, updatedAt: ts },
    ],
    statementItems: [
      { id: 'BK0001-1', statementId: 'BK0001', saleItemId: 'PK0001-1', transactionDate: '2026-12-10', seafoodName: 'Cua đơn', quantity: 10, deadQuantity: 1.5, unitPrice: 200000, amount: 1700000, releasedAt: null },
      { id: 'BK0002-1', statementId: 'BK0002', saleItemId: 'PK0002-1', transactionDate: '2026-12-11', seafoodName: 'Cua đơn', quantity: 1, deadQuantity: 0, unitPrice: 120000, amount: 120000, releasedAt: null },
      { id: 'BK0003-1', statementId: 'BK0003', saleItemId: 'PK0003-2', transactionDate: '2026-12-12', seafoodName: 'Cua gạch', quantity: 0.5, deadQuantity: 0, unitPrice: 250000, amount: 125000, releasedAt: ts },
    ],
  }

  // activeStatementFor with and without type
  assert.equal(activeStatementFor(db, { saleItemId: 'PK0001-1' })?.id, 'BK0001')
  assert.equal(activeStatementFor(db, { saleItemId: 'PK0001-1', type: 'CUSTOMER' })?.id, 'BK0001')
  assert.equal(activeStatementFor(db, { saleItemId: 'PK0001-1', type: 'SUPPLIER' }), null)

  assert.equal(activeStatementFor(db, { saleItemId: 'PK0002-1' })?.id, 'BK0002')
  assert.equal(activeStatementFor(db, { saleItemId: 'PK0002-1', type: 'SUPPLIER' })?.id, 'BK0002')
  assert.equal(activeStatementFor(db, { saleItemId: 'PK0002-1', type: 'CUSTOMER' }), null)

  assert.equal(activeStatementFor(db, { saleItemId: 'PK0003-2' }), null)
  assert.equal(activeStatementFor(db, { saleItemId: 'PK0003-2', type: 'SUPPLIER' }), null)

  // saleLockReason locks a sale whose item is only in an active SUPPLIER statement
  assert.equal(saleLockReason(db, 'PK0002'), 'Phiếu đã chốt bảng kê')
  assert.equal(saleLockReason(db, 'PK0003'), null)

  // SUPPLIER buildStatementLines: includes PK0001-1 (active CUSTOMER), PK0003-1, PK0003-2 (cancelled SUPPLIER); excludes PK0002-1 (active SUPPLIER) and PK0004-1 (dead 0)
  const sup = buildStatementLines(db, {
    type: 'SUPPLIER',
    partyId: 'XU001',
    startDate: '2026-12-10',
    endDate: '2026-12-13',
    prices: { HS001: 120000, HS002: 250000 },
  })
  assert.deepEqual(sup.lines, [
    {
      saleItemId: 'PK0001-1',
      transactionDate: '2026-12-10',
      seafoodName: 'Cua đơn',
      quantity: 1.5,
      deadQuantity: 0,
      unitPrice: 120000,
      amount: lineAmount(1.5, 120000),
    },
    {
      saleItemId: 'PK0003-1',
      transactionDate: '2026-12-12',
      seafoodName: 'Cua đơn',
      quantity: 0.25,
      deadQuantity: 0,
      unitPrice: 120000,
      amount: lineAmount(0.25, 120000),
    },
    {
      saleItemId: 'PK0003-2',
      transactionDate: '2026-12-12',
      seafoodName: 'Cua gạch',
      quantity: 0.5,
      deadQuantity: 0,
      unitPrice: 250000,
      amount: lineAmount(0.5, 250000),
    },
  ])
  for (const line of sup.lines) {
    assert.equal('seafoodDeadId' in line, false)
  }
  assert.equal(
    sup.total,
    lineAmount(1.5, 120000) + lineAmount(0.25, 120000) + lineAmount(0.5, 250000),
  )

  // Missing price throws 'Chưa nhập đủ giá cua chết'
  assert.throws(
    () =>
      buildStatementLines(db, {
        type: 'SUPPLIER',
        partyId: 'XU001',
        startDate: '2026-12-10',
        endDate: '2026-12-13',
        prices: { HS001: 120000 },
      }),
    /Chưa nhập đủ giá cua chết/,
  )
  assert.throws(
    () =>
      buildStatementLines(db, {
        type: 'SUPPLIER',
        partyId: 'XU001',
        startDate: '2026-12-10',
        endDate: '2026-12-13',
        prices: { HS001: 120000, HS002: 0 },
      }),
    /Chưa nhập đủ giá cua chết/,
  )

  // CUSTOMER build still includes PK0002-1 which sits only in an active SUPPLIER statement
  const cust = buildStatementLines(db, {
    type: 'CUSTOMER',
    partyId: 'KH001',
    startDate: '2026-12-10',
    endDate: '2026-12-13',
  })
  assert.ok(cust.lines.some((l) => l.saleItemId === 'PK0002-1'))
  assert.ok(!cust.lines.some((l) => l.saleItemId === 'PK0001-1'))
})

test('seed: createSeedDb for 2026-12-13 and 2026-12-19 has multi-customer dead day and saleItemId-backed SUPPLIER statement', () => {
  for (const today of ['2026-12-13', '2026-12-19']) {
    const db = createSeedDb(today)
    const tree = buildDeadTree(db, NO_FILTER)

    const hasMultiCustomerDay = tree.suppliers.some((s) =>
      s.days.some((d) => d.customers.length >= 2),
    )
    assert.equal(
      hasMultiCustomerDay,
      true,
      `expected a day with >= 2 customers for ${today}`,
    )

    const supplierStatements = db.statements.filter((s) => s.type === 'SUPPLIER')
    assert.ok(
      supplierStatements.length >= 1,
      `expected at least 1 SUPPLIER statement for ${today}`,
    )
    for (const stmt of supplierStatements) {
      const items = db.statementItems.filter((si) => si.statementId === stmt.id)
      assert.ok(items.length >= 1, `expected >= 1 item for ${stmt.id} (${today})`)
      for (const item of items) {
        assert.ok(
          typeof item.saleItemId === 'string' && item.saleItemId.length > 0,
          `expected saleItemId on ${item.id} (${today})`,
        )
      }
    }
  }
})
