import test from 'node:test'
import assert from 'node:assert/strict'
import { matchesStatementFilter } from '../frontend/src/lib/calc.ts'
import { normalizeVietnamese } from '../frontend/src/lib/format.ts'

const customerStmt = {
  id: 'BK0002',
  type: 'CUSTOMER',
  customerId: 'KH002',
  supplierId: null,
  partyName: 'Chị Lan chợ Bến Thành',
  startDate: '2026-11-06',
  endDate: '2026-12-06',
  totalAmount: 12_500_000,
  status: 'CLOSED',
  closedAt: '2026-12-06T10:00:00.000Z',
  settledAt: null,
  createdAt: '2026-12-06T10:00:00.000Z',
  updatedAt: '2026-12-06T10:00:00.000Z',
}

const supplierStmt = {
  id: 'BK0003',
  type: 'SUPPLIER',
  customerId: null,
  supplierId: 'XU001',
  partyName: 'Xưởng Đông Hải',
  startDate: '2026-11-01',
  endDate: '2026-11-30',
  totalAmount: 4_200_000,
  status: 'SETTLED',
  closedAt: '2026-11-30T10:00:00.000Z',
  settledAt: '2026-12-01T10:00:00.000Z',
  createdAt: '2026-11-30T10:00:00.000Z',
  updatedAt: '2026-12-01T10:00:00.000Z',
}

const fixtures = [customerStmt, supplierStmt]

test('matchesStatementFilter matches partner name without diacritics and case-insensitively', () => {
  assert.equal(
    matchesStatementFilter(customerStmt, { query: 'chi lan', type: 'ALL', status: 'ALL' }),
    true,
  )
  assert.equal(
    matchesStatementFilter(customerStmt, { query: 'CHỢ BẾN', type: 'ALL', status: 'ALL' }),
    true,
  )
  assert.equal(
    matchesStatementFilter(customerStmt, { query: 'ben thanh', type: 'ALL', status: 'ALL' }),
    true,
  )
  assert.equal(
    matchesStatementFilter(supplierStmt, { query: 'dong hai', type: 'ALL', status: 'ALL' }),
    true,
  )
  assert.equal(
    matchesStatementFilter(customerStmt, { query: 'chi lam', type: 'ALL', status: 'ALL' }),
    false,
  )
})

test('matchesStatementFilter matches statement code case-insensitively and by substring', () => {
  assert.equal(
    matchesStatementFilter(customerStmt, { query: 'bk0002', type: 'ALL', status: 'ALL' }),
    true,
  )
  assert.equal(
    matchesStatementFilter(customerStmt, { query: 'BK0002', type: 'ALL', status: 'ALL' }),
    true,
  )
  assert.equal(
    matchesStatementFilter(customerStmt, { query: '0002', type: 'ALL', status: 'ALL' }),
    true,
  )
  assert.equal(
    matchesStatementFilter(customerStmt, { query: 'bk0003', type: 'ALL', status: 'ALL' }),
    false,
  )
})

test('matchesStatementFilter ANDs query with type and status filters', () => {
  assert.equal(
    matchesStatementFilter(customerStmt, { query: 'chi lan', type: 'SUPPLIER', status: 'ALL' }),
    false,
  )
  assert.equal(
    matchesStatementFilter(customerStmt, { query: 'chi lan', type: 'ALL', status: 'SETTLED' }),
    false,
  )
  assert.equal(
    matchesStatementFilter(customerStmt, { query: 'chi lan', type: 'CUSTOMER', status: 'CLOSED' }),
    true,
  )
})

test('matchesStatementFilter handles empty and whitespace-only queries with filters', () => {
  for (const s of fixtures) {
    assert.equal(
      matchesStatementFilter(s, { query: '', type: 'ALL', status: 'ALL' }),
      true,
    )
    assert.equal(
      matchesStatementFilter(s, { query: '   ', type: 'ALL', status: 'ALL' }),
      true,
    )
  }

  const onlySuppliers = fixtures.filter((s) =>
    matchesStatementFilter(s, { query: '', type: 'SUPPLIER', status: 'ALL' }),
  )
  assert.deepEqual(
    onlySuppliers.map((s) => s.id),
    ['BK0003'],
  )
})

test('normalizeVietnamese is exported from lib/format.ts and normalizes Vietnamese text', () => {
  assert.equal(normalizeVietnamese('  Đông Hải '), 'dong hai')
})
