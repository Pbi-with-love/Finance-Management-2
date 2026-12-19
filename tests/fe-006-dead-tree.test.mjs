import test from 'node:test'
import assert from 'node:assert/strict'
import {
  buildDeadTree,
  MANUAL_GROUP_LABEL,
} from '../frontend/src/pages/dead-seafood/deadTree.ts'
import { lineAmount } from '../frontend/src/lib/calc.ts'
import { createSeedDb } from '../frontend/src/mock/data.ts'

function buildFixtureDb() {
  const ts = '2026-12-10T01:00:00Z'
  return {
    suppliers: [
      // Given in reverse Vietnamese name order
      { id: 'XU002', name: 'Xưởng Năm Căn', isActive: true, createdAt: ts, updatedAt: ts },
      { id: 'XU001', name: 'Xưởng A Cốt', isActive: true, createdAt: ts, updatedAt: ts },
    ],
    customers: [
      // Given out of Vietnamese name order
      { id: 'KH003', name: 'Thu', isActive: true, createdAt: ts, updatedAt: ts },
      { id: 'KH001', name: 'An', isActive: true, createdAt: ts, updatedAt: ts },
      { id: 'KH002', name: 'Hoa', isActive: true, createdAt: ts, updatedAt: ts },
      // Customer with no dead lines -> must be absent from tree
      { id: 'KH004', name: 'Bình', isActive: true, createdAt: ts, updatedAt: ts },
    ],
    seafood: [
      { id: 'HS001', name: 'Cua đơn', category: 'CRAB', isActive: true, createdAt: ts, updatedAt: ts },
      { id: 'HS002', name: 'Cua gạch', category: 'CRAB', isActive: true, createdAt: ts, updatedAt: ts },
    ],
    sales: [
      { id: 'PK0001', customerId: 'KH003', saleDate: '2026-12-10', note: null, createdAt: ts, updatedAt: ts },
      { id: 'PK0002', customerId: 'KH001', saleDate: '2026-12-10', note: null, createdAt: ts, updatedAt: ts },
      { id: 'PK0003', customerId: 'KH002', saleDate: '2026-12-10', note: null, createdAt: ts, updatedAt: ts },
      { id: 'PK0004', customerId: 'KH004', saleDate: '2026-12-10', note: null, createdAt: ts, updatedAt: ts },
    ],
    saleItems: [
      { id: 'PK0001-1', saleId: 'PK0001', supplierId: 'XU001', seafoodId: 'HS001', soldQuantity: 10, deadQuantity: 2, unitPrice: 200000, createdAt: ts, updatedAt: ts },
      { id: 'PK0002-1', saleId: 'PK0002', supplierId: 'XU001', seafoodId: 'HS001', soldQuantity: 10, deadQuantity: 1.5, unitPrice: 200000, createdAt: ts, updatedAt: ts },
      { id: 'PK0003-1', saleId: 'PK0003', supplierId: 'XU001', seafoodId: 'HS002', soldQuantity: 10, deadQuantity: 3, unitPrice: 400000, createdAt: ts, updatedAt: ts },
      { id: 'PK0003-2', saleId: 'PK0003', supplierId: 'XU001', seafoodId: 'HS001', soldQuantity: 5, deadQuantity: 0.5, unitPrice: 200000, createdAt: ts, updatedAt: ts },
      { id: 'PK0004-1', saleId: 'PK0004', supplierId: 'XU001', seafoodId: 'HS001', soldQuantity: 5, deadQuantity: 0, unitPrice: 200000, createdAt: ts, updatedAt: ts },
    ],
    seafoodDead: [
      // XU001 days given in descending order: 2026-12-12 before 2026-12-10
      { id: 'CC0004', supplierId: 'XU001', seafoodId: 'HS002', recordDate: '2026-12-12', deadQuantity: 1, unitPrice: 350000, note: null, createdAt: ts, updatedAt: ts },
      // 2026-12-10: manual record + allocated records for 3 customers (KH003 Thu, KH001 An, KH002 Hoa)
      { id: 'CC0003', supplierId: 'XU001', seafoodId: 'HS001', recordDate: '2026-12-10', deadQuantity: 0.7, unitPrice: 120000, note: 'manual', createdAt: ts, updatedAt: ts },
      { id: 'CC0002', supplierId: 'XU001', seafoodId: 'HS002', recordDate: '2026-12-10', deadQuantity: 1.2, unitPrice: 380000, note: null, createdAt: ts, updatedAt: ts },
      { id: 'CC0001', supplierId: 'XU001', seafoodId: 'HS001', recordDate: '2026-12-10', deadQuantity: 2.3, unitPrice: 120000, note: null, createdAt: ts, updatedAt: ts },
      // XU002 manual record
      { id: 'CC0005', supplierId: 'XU002', seafoodId: 'HS001', recordDate: '2026-12-11', deadQuantity: 1.5, unitPrice: 130000, note: null, createdAt: ts, updatedAt: ts },
    ],
    seafoodDeadItems: [
      // CC0001 allocated to KH003 (Thu) and KH001 (An), given out of allocation id order
      { id: 'CC0001-2', seafoodDeadId: 'CC0001', saleItemId: 'PK0002-1', allocatedQuantity: 1.1, createdAt: ts },
      { id: 'CC0001-1', seafoodDeadId: 'CC0001', saleItemId: 'PK0001-1', allocatedQuantity: 1.2, createdAt: ts },
      // CC0002 allocated to KH002 (Hoa)
      { id: 'CC0002-1', seafoodDeadId: 'CC0002', saleItemId: 'PK0003-1', allocatedQuantity: 1.2, createdAt: ts },
      // CC0004 on 2026-12-12 allocated to KH002 (Hoa)
      { id: 'CC0004-1', seafoodDeadId: 'CC0004', saleItemId: 'PK0003-1', allocatedQuantity: 1, createdAt: ts },
    ],
  }
}

const NO_FILTER = { supplierId: null, from: null, to: null }

test('MANUAL_GROUP_LABEL equals (Ghi tay)', () => {
  assert.equal(MANUAL_GROUP_LABEL, '(Ghi tay)')
})

test('grouping and order: suppliers by name, days ascending, customers by name with (Ghi tay) last, absent customers omitted', () => {
  const db = buildFixtureDb()
  const tree = buildDeadTree(db, NO_FILTER)

  // Suppliers ordered by Vietnamese name: Xưởng A Cốt before Xưởng Năm Căn
  assert.deepEqual(
    tree.suppliers.map((s) => ({ id: s.supplierId, name: s.name })),
    [
      { id: 'XU001', name: 'Xưởng A Cốt' },
      { id: 'XU002', name: 'Xưởng Năm Căn' },
    ],
  )

  // XU001 days ascending: 2026-12-10 before 2026-12-12
  const xu1 = tree.suppliers[0]
  assert.deepEqual(
    xu1.days.map((d) => d.date),
    ['2026-12-10', '2026-12-12'],
  )

  // 2026-12-10 customers: An, Hoa, Thu, then (Ghi tay) last; Bình (no lines) absent
  const day1 = xu1.days[0]
  assert.deepEqual(
    day1.customers.map((c) => ({ id: c.customerId, name: c.name })),
    [
      { id: 'KH001', name: 'An' },
      { id: 'KH002', name: 'Hoa' },
      { id: 'KH003', name: 'Thu' },
      { id: null, name: '(Ghi tay)' },
    ],
  )
})

test('lines: allocated record splits into customer lines with allocatedQuantity, record unitPrice, lineAmount, and catalog seafoodName', () => {
  const db = buildFixtureDb()
  const tree = buildDeadTree(db, NO_FILTER)
  const day1 = tree.suppliers[0].days[0]

  const an = day1.customers.find((c) => c.customerId === 'KH001')
  const thu = day1.customers.find((c) => c.customerId === 'KH003')
  assert.ok(an)
  assert.ok(thu)

  assert.deepEqual(an.lines, [
    {
      recordId: 'CC0001',
      seafoodName: 'Cua đơn',
      quantity: 1.1,
      unitPrice: 120000,
      amount: lineAmount(1.1, 120000),
    },
  ])
  assert.deepEqual(thu.lines, [
    {
      recordId: 'CC0001',
      seafoodName: 'Cua đơn',
      quantity: 1.2,
      unitPrice: 120000,
      amount: lineAmount(1.2, 120000),
    },
  ])
})

test('manual record: produces one line under customerId null and (Ghi tay) with quantity = deadQuantity', () => {
  const db = buildFixtureDb()
  const tree = buildDeadTree(db, NO_FILTER)

  const xu2 = tree.suppliers[1]
  assert.equal(xu2.supplierId, 'XU002')
  assert.equal(xu2.days.length, 1)
  assert.equal(xu2.days[0].customers.length, 1)

  const manual = xu2.days[0].customers[0]
  assert.equal(manual.customerId, null)
  assert.equal(manual.name, '(Ghi tay)')
  assert.deepEqual(manual.lines, [
    {
      recordId: 'CC0005',
      seafoodName: 'Cua đơn',
      quantity: 1.5,
      unitPrice: 130000,
      amount: lineAmount(1.5, 130000),
    },
  ])
})

test('totals: day, supplier, and grand totals use record-based lineAmount(deadQuantity, unitPrice)', () => {
  const ts = '2026-12-10T01:00:00Z'
  // 0.666 * 120002 = 79921.332 -> 79921
  // 0.333 * 120002 = 39960.666 -> 39961 (x2 = 79922 !== 79921)
  const db = {
    suppliers: [
      { id: 'XU001', name: 'Xưởng A Cốt', isActive: true, createdAt: ts, updatedAt: ts },
    ],
    customers: [
      { id: 'KH001', name: 'An', isActive: true, createdAt: ts, updatedAt: ts },
      { id: 'KH002', name: 'Hoa', isActive: true, createdAt: ts, updatedAt: ts },
    ],
    seafood: [
      { id: 'HS001', name: 'Cua đơn', category: 'CRAB', isActive: true, createdAt: ts, updatedAt: ts },
    ],
    sales: [
      { id: 'PK0001', customerId: 'KH001', saleDate: '2026-12-10', note: null, createdAt: ts, updatedAt: ts },
      { id: 'PK0002', customerId: 'KH002', saleDate: '2026-12-10', note: null, createdAt: ts, updatedAt: ts },
    ],
    saleItems: [
      { id: 'PK0001-1', saleId: 'PK0001', supplierId: 'XU001', seafoodId: 'HS001', soldQuantity: 5, deadQuantity: 0.333, unitPrice: 200000, createdAt: ts, updatedAt: ts },
      { id: 'PK0002-1', saleId: 'PK0002', supplierId: 'XU001', seafoodId: 'HS001', soldQuantity: 5, deadQuantity: 0.333, unitPrice: 200000, createdAt: ts, updatedAt: ts },
    ],
    seafoodDead: [
      { id: 'CC0001', supplierId: 'XU001', seafoodId: 'HS001', recordDate: '2026-12-10', deadQuantity: 0.666, unitPrice: 120002, note: null, createdAt: ts, updatedAt: ts },
    ],
    seafoodDeadItems: [
      { id: 'CC0001-1', seafoodDeadId: 'CC0001', saleItemId: 'PK0001-1', allocatedQuantity: 0.333, createdAt: ts },
      { id: 'CC0001-2', seafoodDeadId: 'CC0001', saleItemId: 'PK0002-1', allocatedQuantity: 0.333, createdAt: ts },
    ],
  }

  const expectedRecordTotal = lineAmount(0.666, 120002)
  assert.equal(expectedRecordTotal, 79921)
  assert.notEqual(
    lineAmount(0.333, 120002) + lineAmount(0.333, 120002),
    expectedRecordTotal,
  )

  const tree = buildDeadTree(db, NO_FILTER)
  assert.equal(tree.suppliers[0].days[0].total, expectedRecordTotal)
  assert.equal(tree.suppliers[0].total, expectedRecordTotal)
  assert.equal(tree.total, expectedRecordTotal)
})

test('filter: supplierId and inclusive from/to drop records, empty days/suppliers disappear, and all-excluding returns empty', () => {
  const db = buildFixtureDb()

  // Filter by supplier XU002 only
  const bySupplier = buildDeadTree(db, { supplierId: 'XU002', from: null, to: null })
  assert.deepEqual(bySupplier.suppliers.map((s) => s.supplierId), ['XU002'])
  assert.equal(bySupplier.total, lineAmount(1.5, 130000))

  // Inclusive date range [2026-12-11, 2026-12-12] keeps XU001 (2026-12-12) and XU002 (2026-12-11), drops 2026-12-10
  const byRange = buildDeadTree(db, { supplierId: null, from: '2026-12-11', to: '2026-12-12' })
  assert.deepEqual(byRange.suppliers.map((s) => s.supplierId), ['XU001', 'XU002'])
  assert.deepEqual(byRange.suppliers[0].days.map((d) => d.date), ['2026-12-12'])
  assert.deepEqual(byRange.suppliers[1].days.map((d) => d.date), ['2026-12-11'])
  assert.equal(
    byRange.total,
    lineAmount(1, 350000) + lineAmount(1.5, 130000),
  )

  // All-excluding filter
  const empty = buildDeadTree(db, { supplierId: null, from: '2027-01-01', to: '2027-01-31' })
  assert.deepEqual(empty, { suppliers: [], total: 0 })
})

test('seed: buildDeadTree on createSeedDb(2026-12-19) has multi-customer day, manual group, and exact record total', () => {
  const db = createSeedDb('2026-12-19')
  const tree = buildDeadTree(db, NO_FILTER)

  const hasMultiCustomerDay = tree.suppliers.some((s) =>
    s.days.some((d) => d.customers.filter((c) => c.customerId !== null).length >= 2),
  )
  assert.equal(hasMultiCustomerDay, true, 'expected at least one day with >= 2 customers')

  const hasManualGroup = tree.suppliers.some((s) =>
    s.days.some((d) =>
      d.customers.some((c) => c.customerId === null && c.name === '(Ghi tay)'),
    ),
  )
  assert.equal(hasManualGroup, true, 'expected at least one (Ghi tay) group')

  const expectedTotal = db.seafoodDead.reduce(
    (sum, rec) => sum + lineAmount(rec.deadQuantity, rec.unitPrice),
    0,
  )
  assert.equal(tree.total, expectedTotal)
})
