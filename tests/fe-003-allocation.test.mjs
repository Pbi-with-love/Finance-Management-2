import test from 'node:test'
import assert from 'node:assert/strict'
import {
  deadRows,
  validateAllocation,
  findDuplicateManual,
} from '../frontend/src/pages/dead-seafood/allocation.ts'

function buildFixtureDb() {
  const ts = '2026-12-10T01:00:00Z'
  return {
    customers: [
      { id: 'KH001', name: 'Nhà hàng Biển Xanh', isActive: true, createdAt: ts, updatedAt: ts },
      { id: 'KH002', name: 'Quán Hải Sản Phương Nam', isActive: true, createdAt: ts, updatedAt: ts },
    ],
    suppliers: [
      { id: 'XU001', name: 'Xưởng Cà Mau', isActive: true, createdAt: ts, updatedAt: ts },
      { id: 'XU002', name: 'Xưởng Năm Căn', isActive: true, createdAt: ts, updatedAt: ts },
    ],
    seafood: [
      { id: 'HS001', name: 'Cua gạch', category: 'CRAB', isActive: true, createdAt: ts, updatedAt: ts },
      { id: 'HS002', name: 'Cua thịt', category: 'CRAB', isActive: true, createdAt: ts, updatedAt: ts },
    ],
    dailyPrices: [],
    sales: [
      { id: 'PK0001', customerId: 'KH001', saleDate: '2026-12-10', note: null, createdAt: ts, updatedAt: ts },
      { id: 'PK0002', customerId: 'KH002', saleDate: '2026-12-11', note: null, createdAt: ts, updatedAt: ts },
    ],
    saleItems: [
      // NONE (deadQuantity = 0) -> excluded from deadRows
      { id: 'PK0001-1', saleId: 'PK0001', supplierId: 'XU001', seafoodId: 'HS001', soldQuantity: 10, deadQuantity: 0, unitPrice: 320000, createdAt: ts, updatedAt: ts },
      // UNRECORDED (dead = 2.5, allocated = 0, remaining = 2.5)
      { id: 'PK0001-2', saleId: 'PK0001', supplierId: 'XU001', seafoodId: 'HS001', soldQuantity: 10, deadQuantity: 2.5, unitPrice: 320000, createdAt: ts, updatedAt: ts },
      // PARTIAL (dead = 3, allocated = 1.2, remaining = 1.8)
      { id: 'PK0001-3', saleId: 'PK0001', supplierId: 'XU001', seafoodId: 'HS001', soldQuantity: 8, deadQuantity: 3, unitPrice: 320000, createdAt: ts, updatedAt: ts },
      // FULL (dead = 1.5, allocated = 1.5, remaining = 0)
      { id: 'PK0002-1', saleId: 'PK0002', supplierId: 'XU001', seafoodId: 'HS001', soldQuantity: 6, deadQuantity: 1.5, unitPrice: 330000, createdAt: ts, updatedAt: ts },
      // Different supplier (XU002, HS001)
      { id: 'PK0002-2', saleId: 'PK0002', supplierId: 'XU002', seafoodId: 'HS001', soldQuantity: 5, deadQuantity: 1, unitPrice: 330000, createdAt: ts, updatedAt: ts },
      // Different seafood (XU001, HS002)
      { id: 'PK0002-3', saleId: 'PK0002', supplierId: 'XU001', seafoodId: 'HS002', soldQuantity: 5, deadQuantity: 2, unitPrice: 280000, createdAt: ts, updatedAt: ts },
    ],
    seafoodDead: [
      { id: 'CC0001', supplierId: 'XU001', seafoodId: 'HS001', recordDate: '2026-12-11', deadQuantity: 2.7, unitPrice: 150000, note: null, createdAt: ts, updatedAt: ts },
    ],
    seafoodDeadItems: [
      { id: 'CC0001-1', seafoodDeadId: 'CC0001', saleItemId: 'PK0001-3', allocatedQuantity: 1.2, createdAt: ts },
      { id: 'CC0001-2', seafoodDeadId: 'CC0001', saleItemId: 'PK0002-1', allocatedQuantity: 1.5, createdAt: ts },
    ],
    statements: [],
    statementItems: [],
    backups: [],
  }
}

test('deadRows computes remaining quantity and states UNRECORDED/PARTIAL/FULL and omits NONE rows', () => {
  const db = buildFixtureDb()
  const rows = deadRows(db)

  assert.equal(rows.some((r) => r.saleItem.id === 'PK0001-1'), false)
  assert.equal(rows.length, 5)

  const byId = new Map(rows.map((r) => [r.saleItem.id, r]))

  const unrecorded = byId.get('PK0001-2')
  assert.ok(unrecorded)
  assert.equal(unrecorded.sale.id, 'PK0001')
  assert.equal(unrecorded.allocated, 0)
  assert.equal(unrecorded.remaining, 2.5)
  assert.equal(unrecorded.state, 'UNRECORDED')

  const partial = byId.get('PK0001-3')
  assert.ok(partial)
  assert.equal(partial.allocated, 1.2)
  assert.equal(partial.remaining, 1.8)
  assert.equal(partial.state, 'PARTIAL')

  const full = byId.get('PK0002-1')
  assert.ok(full)
  assert.equal(full.allocated, 1.5)
  assert.equal(full.remaining, 0)
  assert.equal(full.state, 'FULL')
})

test('validateAllocation rejects mixed suppliers, mixed seafood, 0, over-remaining, and missing price, and accepts valid partial allocation', () => {
  const db = buildFixtureDb()
  const rows = deadRows(db)
  const byId = new Map(rows.map((r) => [r.saleItem.id, r]))

  const rowA = byId.get('PK0001-2') // XU001, HS001, remaining 2.5
  const rowB = byId.get('PK0001-3') // XU001, HS001, remaining 1.8 (after earlier CC0001)
  const rowOtherSupplier = byId.get('PK0002-2') // XU002, HS001, remaining 1
  const rowOtherSeafood = byId.get('PK0002-3') // XU001, HS002, remaining 2

  // Mixed suppliers
  const mixedSuppliers = validateAllocation(
    [rowA, rowOtherSupplier],
    { 'PK0001-2': 1, 'PK0002-2': 1 },
    120000,
  )
  assert.ok(mixedSuppliers.form.length > 0, 'Expected form error for mixed suppliers')

  // Mixed seafood
  const mixedSeafood = validateAllocation(
    [rowA, rowOtherSeafood],
    { 'PK0001-2': 1, 'PK0002-3': 1 },
    120000,
  )
  assert.ok(mixedSeafood.form.length > 0, 'Expected form error for mixed seafood')

  // Zero allocation
  const zeroAlloc = validateAllocation(
    [rowA],
    { 'PK0001-2': 0 },
    120000,
  )
  assert.ok(Boolean(zeroAlloc.byRow['PK0001-2']), 'Expected row error for 0 allocation')

  // Over-remaining (after an earlier record: dead 3, allocated 1.2 -> remaining 1.8; allocating 2 must fail)
  const overRemaining = validateAllocation(
    [rowB],
    { 'PK0001-3': 2 },
    120000,
  )
  assert.ok(Boolean(overRemaining.byRow['PK0001-3']), 'Expected row error for over-remaining allocation')

  // Missing price
  const missingPrice = validateAllocation(
    [rowA],
    { 'PK0001-2': 1 },
    null,
  )
  assert.ok(missingPrice.form.length > 0, 'Expected form error for missing price')

  // Negative price
  const negativePrice = validateAllocation(
    [rowA],
    { 'PK0001-2': 1 },
    -1000,
  )
  assert.ok(negativePrice.form.length > 0, 'Expected form error for negative price')

  // Valid partial allocation across two rows with same supplier and seafood
  const validPartial = validateAllocation(
    [rowA, rowB],
    { 'PK0001-2': 1.5, 'PK0001-3': 1.0 },
    120000,
  )
  assert.deepEqual(validPartial.form, [])
  assert.deepEqual(validPartial.byRow, {})
})

test('findDuplicateManual matches same supplier+seafood+date and ignores different date', () => {
  const ts = '2026-12-10T01:00:00Z'
  const records = [
    { id: 'CC0001', supplierId: 'XU001', seafoodId: 'HS001', recordDate: '2026-12-10', deadQuantity: 2, unitPrice: 120000, note: null, createdAt: ts, updatedAt: ts },
    { id: 'CC0002', supplierId: 'XU001', seafoodId: 'HS001', recordDate: '2026-12-11', deadQuantity: 3, unitPrice: 120000, note: null, createdAt: ts, updatedAt: ts },
    { id: 'CC0003', supplierId: 'XU002', seafoodId: 'HS001', recordDate: '2026-12-10', deadQuantity: 1, unitPrice: 120000, note: null, createdAt: ts, updatedAt: ts },
    { id: 'CC0004', supplierId: 'XU001', seafoodId: 'HS002', recordDate: '2026-12-10', deadQuantity: 1.5, unitPrice: 100000, note: null, createdAt: ts, updatedAt: ts },
  ]

  const matches = findDuplicateManual(records, {
    supplierId: 'XU001',
    seafoodId: 'HS001',
    recordDate: '2026-12-10',
  })
  assert.deepEqual(
    matches.map((r) => r.id),
    ['CC0001'],
  )

  const noMatches = findDuplicateManual(records, {
    supplierId: 'XU001',
    seafoodId: 'HS001',
    recordDate: '2026-12-12',
  })
  assert.deepEqual(noMatches, [])
})
