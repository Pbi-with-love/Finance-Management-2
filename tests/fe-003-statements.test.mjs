import test from 'node:test'
import assert from 'node:assert/strict'
import { buildStatementLines } from '../frontend/src/lib/calc.ts'
import {
  lateLines,
  unallocatedKg,
} from '../frontend/src/pages/statements/statement.ts'

function buildFixtureDb() {
  const ts = '2026-12-01T01:00:00Z'
  return {
    customers: [
      { id: 'KH001', name: 'Nhà hàng Biển Xanh', isActive: true, createdAt: ts, updatedAt: ts },
    ],
    suppliers: [
      { id: 'XU001', name: 'Xưởng Cà Mau', isActive: true, createdAt: ts, updatedAt: ts },
      { id: 'XU002', name: 'Xưởng Năm Căn', isActive: true, createdAt: ts, updatedAt: ts },
    ],
    seafood: [
      { id: 'HS001', name: 'Cua gạch', category: 'CRAB', isActive: true, createdAt: ts, updatedAt: ts },
    ],
    dailyPrices: [],
    sales: [
      // Before period (2026-12-01): PK0001 locked in active statement, PK0002 unlocked, PK0003 released from cancelled statement
      { id: 'PK0001', customerId: 'KH001', saleDate: '2026-11-25', note: null, createdAt: ts, updatedAt: ts },
      { id: 'PK0002', customerId: 'KH001', saleDate: '2026-11-28', note: null, createdAt: ts, updatedAt: ts },
      { id: 'PK0003', customerId: 'KH001', saleDate: '2026-11-29', note: null, createdAt: ts, updatedAt: ts },
      // Inside period 2026-12-01..2026-12-15
      { id: 'PK0004', customerId: 'KH001', saleDate: '2026-12-05', note: null, createdAt: ts, updatedAt: ts },
      // After period
      { id: 'PK0005', customerId: 'KH001', saleDate: '2026-12-20', note: null, createdAt: ts, updatedAt: ts },
    ],
    saleItems: [
      { id: 'PK0001-1', saleId: 'PK0001', supplierId: 'XU001', seafoodId: 'HS001', soldQuantity: 10, deadQuantity: 1, unitPrice: 300000, createdAt: ts, updatedAt: ts },
      { id: 'PK0002-1', saleId: 'PK0002', supplierId: 'XU001', seafoodId: 'HS001', soldQuantity: 8, deadQuantity: 0, unitPrice: 310000, createdAt: ts, updatedAt: ts },
      { id: 'PK0003-1', saleId: 'PK0003', supplierId: 'XU001', seafoodId: 'HS001', soldQuantity: 6, deadQuantity: 0.5, unitPrice: 300000, createdAt: ts, updatedAt: ts },
      // In range for XU001: dead 2.5, allocated 1.0 -> remaining 1.5
      { id: 'PK0004-1', saleId: 'PK0004', supplierId: 'XU001', seafoodId: 'HS001', soldQuantity: 12, deadQuantity: 2.5, unitPrice: 320000, createdAt: ts, updatedAt: ts },
      // In range for XU001: dead 1.2, allocated 0 -> remaining 1.2
      { id: 'PK0004-2', saleId: 'PK0004', supplierId: 'XU001', seafoodId: 'HS001', soldQuantity: 5, deadQuantity: 1.2, unitPrice: 320000, createdAt: ts, updatedAt: ts },
      // In range for XU002: dead 4 -> must not count for XU001
      { id: 'PK0004-3', saleId: 'PK0004', supplierId: 'XU002', seafoodId: 'HS001', soldQuantity: 10, deadQuantity: 4, unitPrice: 320000, createdAt: ts, updatedAt: ts },
      // Out of range for XU001: dead 3 -> must not count in 2026-12-01..2026-12-15
      { id: 'PK0005-1', saleId: 'PK0005', supplierId: 'XU001', seafoodId: 'HS001', soldQuantity: 10, deadQuantity: 3, unitPrice: 320000, createdAt: ts, updatedAt: ts },
    ],
    seafoodDead: [
      // Before period: CC0001 locked in active statement, CC0002 unlocked
      { id: 'CC0001', supplierId: 'XU001', seafoodId: 'HS001', recordDate: '2026-11-26', deadQuantity: 1, unitPrice: 140000, note: null, createdAt: ts, updatedAt: ts },
      { id: 'CC0002', supplierId: 'XU001', seafoodId: 'HS001', recordDate: '2026-11-29', deadQuantity: 2, unitPrice: 150000, note: null, createdAt: ts, updatedAt: ts },
      // In period
      { id: 'CC0003', supplierId: 'XU001', seafoodId: 'HS001', recordDate: '2026-12-06', deadQuantity: 1, unitPrice: 150000, note: null, createdAt: ts, updatedAt: ts },
    ],
    seafoodDeadItems: [
      { id: 'CC0003-1', seafoodDeadId: 'CC0003', saleItemId: 'PK0004-1', allocatedQuantity: 1, createdAt: ts },
    ],
    statements: [
      {
        id: 'BK0001',
        type: 'CUSTOMER',
        customerId: 'KH001',
        supplierId: null,
        partyName: 'Nhà hàng Biển Xanh',
        startDate: '2026-11-01',
        endDate: '2026-11-30',
        totalAmount: 2700000,
        status: 'CLOSED',
        closedAt: ts,
        settledAt: null,
        createdAt: ts,
        updatedAt: ts,
      },
      {
        id: 'BK0002',
        type: 'CUSTOMER',
        customerId: 'KH001',
        supplierId: null,
        partyName: 'Nhà hàng Biển Xanh',
        startDate: '2026-11-01',
        endDate: '2026-11-30',
        totalAmount: 1650000,
        status: 'CANCELLED',
        closedAt: ts,
        settledAt: null,
        createdAt: ts,
        updatedAt: ts,
      },
      {
        id: 'BK0003',
        type: 'SUPPLIER',
        customerId: null,
        supplierId: 'XU001',
        partyName: 'Xưởng Cà Mau',
        startDate: '2026-11-01',
        endDate: '2026-11-30',
        totalAmount: 140000,
        status: 'SETTLED',
        closedAt: ts,
        settledAt: ts,
        createdAt: ts,
        updatedAt: ts,
      },
    ],
    statementItems: [
      // Active lock on PK0001-1
      {
        id: 'BK0001-1',
        statementId: 'BK0001',
        saleItemId: 'PK0001-1',
        seafoodDeadId: null,
        transactionDate: '2026-11-25',
        seafoodName: 'Cua gạch',
        quantity: 10,
        deadQuantity: 1,
        unitPrice: 300000,
        amount: 2700000,
        releasedAt: null,
      },
      // Cancelled + released on PK0003-1 -> should reappear in lateLines
      {
        id: 'BK0002-1',
        statementId: 'BK0002',
        saleItemId: 'PK0003-1',
        seafoodDeadId: null,
        transactionDate: '2026-11-29',
        seafoodName: 'Cua gạch',
        quantity: 6,
        deadQuantity: 0.5,
        unitPrice: 300000,
        amount: 1650000,
        releasedAt: ts,
      },
      // Active settled lock on CC0001
      {
        id: 'BK0003-1',
        statementId: 'BK0003',
        saleItemId: null,
        seafoodDeadId: 'CC0001',
        transactionDate: '2026-11-26',
        seafoodName: 'Cua gạch',
        quantity: 1,
        deadQuantity: 0,
        unitPrice: 140000,
        amount: 140000,
        releasedAt: null,
      },
    ],
    backups: [],
  }
}

test('lateLines returns unlocked transactions before startDate, excludes active statements, and includes released items from cancelled statements', () => {
  const db = buildFixtureDb()

  const customerLate = lateLines(db, {
    type: 'CUSTOMER',
    partyId: 'KH001',
    startDate: '2026-12-01',
  })

  // PK0001-1 is locked in BK0001 (CLOSED) -> excluded
  // PK0002-1 is unlocked before 2026-12-01 -> included
  // PK0003-1 was in BK0002 (CANCELLED + releasedAt) -> included again
  // PK0004-* are in current period -> excluded
  assert.deepEqual(
    customerLate.lines.map((l) => l.saleItemId),
    ['PK0002-1', 'PK0003-1'],
  )

  const supplierLate = lateLines(db, {
    type: 'SUPPLIER',
    partyId: 'XU001',
    startDate: '2026-12-01',
  })

  // CC0001 is locked in BK0003 (SETTLED) -> excluded
  // CC0002 is unlocked before 2026-12-01 -> included
  // CC0003 is in current period -> excluded
  assert.deepEqual(
    supplierLate.lines.map((l) => l.seafoodDeadId),
    ['CC0002'],
  )
})

test('unallocatedKg sums only that supplier remaining dead kg within date range', () => {
  const db = buildFixtureDb()
  // In 2026-12-01..2026-12-15 for XU001:
  // PK0004-1: dead 2.5 - allocated 1.0 = 1.5
  // PK0004-2: dead 1.2 - allocated 0 = 1.2
  // PK0004-3: XU002 -> ignored
  // PK0005-1: 2026-12-20 -> outside range -> ignored
  // Total = 2.7
  const total = unallocatedKg(db, 'XU001', '2026-12-01', '2026-12-15')
  assert.equal(total, 2.7)
})

test('customer lines from buildStatementLines have no supplier key', () => {
  const db = buildFixtureDb()
  const result = buildStatementLines(db, {
    type: 'CUSTOMER',
    partyId: 'KH001',
    startDate: '2026-12-01',
    endDate: '2026-12-15',
  })
  assert.ok(result.lines.length > 0)
  for (const line of result.lines) {
    assert.equal('supplierId' in line, false)
    assert.equal('supplierName' in line, false)
    assert.equal('supplier' in line, false)
  }
})
