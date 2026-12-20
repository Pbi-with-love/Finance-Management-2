import test from 'node:test'
import assert from 'node:assert/strict'
import {
  findOverlappingStatement,
  nextStatementStart,
} from '../frontend/src/lib/calc.ts'
import { createSeedDb } from '../frontend/src/mock/data.ts'

function makeStatement(overrides) {
  const type = overrides.type ?? 'CUSTOMER'
  const partyId = overrides.partyId ?? (type === 'CUSTOMER' ? 'KH001' : 'XU001')
  return {
    id: overrides.id ?? 'BK0001',
    type,
    customerId: type === 'CUSTOMER' ? partyId : null,
    supplierId: type === 'SUPPLIER' ? partyId : null,
    partyName: overrides.partyName ?? 'Đối tác mẫu',
    startDate: overrides.startDate ?? '2026-11-06',
    endDate: overrides.endDate ?? '2026-12-06',
    totalAmount: overrides.totalAmount ?? 1_000_000,
    status: overrides.status ?? 'CLOSED',
    closedAt: '2026-12-06T10:00:00.000Z',
    settledAt: overrides.status === 'SETTLED' ? '2026-12-07T10:00:00.000Z' : null,
    createdAt: '2026-12-06T10:00:00.000Z',
    updatedAt: '2026-12-06T10:00:00.000Z',
  }
}

test('findOverlappingStatement detects partial overlap, containment, and single-day overlap', () => {
  const existing = makeStatement({
    id: 'BK0002',
    type: 'CUSTOMER',
    partyId: 'KH002',
    startDate: '2026-11-06',
    endDate: '2026-12-06',
    status: 'CLOSED',
  })
  const statements = [existing]

  // Partial overlap (starts inside existing, ends after)
  assert.equal(
    findOverlappingStatement(statements, {
      type: 'CUSTOMER',
      partyId: 'KH002',
      startDate: '2026-12-01',
      endDate: '2026-12-31',
    }),
    existing,
  )

  // Containment (target strictly inside existing)
  assert.equal(
    findOverlappingStatement(statements, {
      type: 'CUSTOMER',
      partyId: 'KH002',
      startDate: '2026-11-10',
      endDate: '2026-11-20',
    }),
    existing,
  )

  // Target contains existing
  assert.equal(
    findOverlappingStatement(statements, {
      type: 'CUSTOMER',
      partyId: 'KH002',
      startDate: '2026-11-01',
      endDate: '2026-12-15',
    }),
    existing,
  )

  // Same single day
  const singleDay = makeStatement({
    id: 'BK0009',
    type: 'CUSTOMER',
    partyId: 'KH003',
    startDate: '2026-12-10',
    endDate: '2026-12-10',
    status: 'CLOSED',
  })
  assert.equal(
    findOverlappingStatement([singleDay], {
      type: 'CUSTOMER',
      partyId: 'KH003',
      startDate: '2026-12-10',
      endDate: '2026-12-10',
    }),
    singleDay,
  )
})

test('findOverlappingStatement allows adjacent day after endDate but blocks shared boundary day', () => {
  const existing = makeStatement({
    id: 'BK0002',
    type: 'CUSTOMER',
    partyId: 'KH002',
    startDate: '2026-11-06',
    endDate: '2026-12-06',
    status: 'CLOSED',
  })

  // Target startDate = existing endDate + 1 day -> no overlap
  assert.equal(
    findOverlappingStatement([existing], {
      type: 'CUSTOMER',
      partyId: 'KH002',
      startDate: '2026-12-07',
      endDate: '2026-12-31',
    }),
    null,
  )

  // Target endDate = existing startDate -> shared boundary day counts as overlap
  assert.equal(
    findOverlappingStatement([existing], {
      type: 'CUSTOMER',
      partyId: 'KH002',
      startDate: '2026-11-01',
      endDate: '2026-11-06',
    }),
    existing,
  )

  // Target startDate = existing endDate -> shared boundary day counts as overlap
  assert.equal(
    findOverlappingStatement([existing], {
      type: 'CUSTOMER',
      partyId: 'KH002',
      startDate: '2026-12-06',
      endDate: '2026-12-20',
    }),
    existing,
  )
})

test('findOverlappingStatement ignores CANCELLED statements but counts SETTLED statements', () => {
  const cancelled = makeStatement({
    id: 'BK0004',
    type: 'CUSTOMER',
    partyId: 'KH002',
    startDate: '2026-11-06',
    endDate: '2026-12-06',
    status: 'CANCELLED',
  })
  assert.equal(
    findOverlappingStatement([cancelled], {
      type: 'CUSTOMER',
      partyId: 'KH002',
      startDate: '2026-11-10',
      endDate: '2026-12-10',
    }),
    null,
  )

  const settled = makeStatement({
    id: 'BK0005',
    type: 'CUSTOMER',
    partyId: 'KH002',
    startDate: '2026-11-06',
    endDate: '2026-12-06',
    status: 'SETTLED',
  })
  assert.equal(
    findOverlappingStatement([cancelled, settled], {
      type: 'CUSTOMER',
      partyId: 'KH002',
      startDate: '2026-11-10',
      endDate: '2026-12-10',
    }),
    settled,
  )
})

test('findOverlappingStatement ignores other parties for both CUSTOMER and SUPPLIER', () => {
  const customerStmt = makeStatement({
    id: 'BK0001',
    type: 'CUSTOMER',
    partyId: 'KH001',
    startDate: '2026-11-01',
    endDate: '2026-11-30',
  })
  assert.equal(
    findOverlappingStatement([customerStmt], {
      type: 'CUSTOMER',
      partyId: 'KH002',
      startDate: '2026-11-01',
      endDate: '2026-11-30',
    }),
    null,
  )

  const supplierStmt = makeStatement({
    id: 'BK0003',
    type: 'SUPPLIER',
    partyId: 'XU001',
    startDate: '2026-11-01',
    endDate: '2026-11-30',
  })
  assert.equal(
    findOverlappingStatement([supplierStmt], {
      type: 'SUPPLIER',
      partyId: 'XU002',
      startDate: '2026-11-01',
      endDate: '2026-11-30',
    }),
    null,
  )
})

test('findOverlappingStatement ignores statements of the other type', () => {
  const customerStmt = makeStatement({
    id: 'BK0001',
    type: 'CUSTOMER',
    partyId: 'KH001',
    startDate: '2026-11-01',
    endDate: '2026-11-30',
  })
  const supplierStmt = makeStatement({
    id: 'BK0003',
    type: 'SUPPLIER',
    partyId: 'XU001',
    startDate: '2026-11-01',
    endDate: '2026-11-30',
  })

  assert.equal(
    findOverlappingStatement([customerStmt], {
      type: 'SUPPLIER',
      partyId: 'XU001',
      startDate: '2026-11-01',
      endDate: '2026-11-30',
    }),
    null,
  )

  assert.equal(
    findOverlappingStatement([supplierStmt], {
      type: 'CUSTOMER',
      partyId: 'KH001',
      startDate: '2026-11-01',
      endDate: '2026-11-30',
    }),
    null,
  )
})

test('findOverlappingStatement returns the earliest startDate (then id) when multiple statements overlap', () => {
  const later = makeStatement({
    id: 'BK0001',
    type: 'CUSTOMER',
    partyId: 'KH001',
    startDate: '2026-11-15',
    endDate: '2026-11-25',
  })
  const earlier = makeStatement({
    id: 'BK0005',
    type: 'CUSTOMER',
    partyId: 'KH001',
    startDate: '2026-11-01',
    endDate: '2026-11-10',
  })
  assert.equal(
    findOverlappingStatement([later, earlier], {
      type: 'CUSTOMER',
      partyId: 'KH001',
      startDate: '2026-11-05',
      endDate: '2026-11-20',
    }),
    earlier,
  )

  // Tie-break by id when startDate matches
  const sameStartB = makeStatement({
    id: 'BK0008',
    type: 'CUSTOMER',
    partyId: 'KH001',
    startDate: '2026-11-01',
    endDate: '2026-11-10',
  })
  const sameStartA = makeStatement({
    id: 'BK0002',
    type: 'CUSTOMER',
    partyId: 'KH001',
    startDate: '2026-11-01',
    endDate: '2026-11-12',
  })
  assert.equal(
    findOverlappingStatement([sameStartB, sameStartA], {
      type: 'CUSTOMER',
      partyId: 'KH001',
      startDate: '2026-11-05',
      endDate: '2026-11-20',
    }),
    sameStartA,
  )
})

test('nextStatementStart returns day after max endDate, ignores cancelled/other parties/types, and crosses month boundaries', () => {
  const statements = [
    makeStatement({
      id: 'BK0001',
      type: 'CUSTOMER',
      partyId: 'KH001',
      startDate: '2026-11-01',
      endDate: '2026-11-15',
      status: 'SETTLED',
    }),
    makeStatement({
      id: 'BK0002',
      type: 'CUSTOMER',
      partyId: 'KH001',
      startDate: '2026-11-16',
      endDate: '2026-11-30',
      status: 'CLOSED',
    }),
    // Cancelled statement with a later endDate must be ignored
    makeStatement({
      id: 'BK0003',
      type: 'CUSTOMER',
      partyId: 'KH001',
      startDate: '2026-12-01',
      endDate: '2026-12-10',
      status: 'CANCELLED',
    }),
    // Other customer with a later endDate must be ignored
    makeStatement({
      id: 'BK0004',
      type: 'CUSTOMER',
      partyId: 'KH002',
      startDate: '2026-12-01',
      endDate: '2026-12-15',
      status: 'CLOSED',
    }),
    // Supplier statement with a later endDate must be ignored
    makeStatement({
      id: 'BK0005',
      type: 'SUPPLIER',
      partyId: 'XU001',
      startDate: '2026-12-01',
      endDate: '2026-12-20',
      status: 'CLOSED',
    }),
  ]

  // Crosses month boundary: 2026-11-30 -> 2026-12-01
  assert.equal(
    nextStatementStart(statements, { type: 'CUSTOMER', partyId: 'KH001' }),
    '2026-12-01',
  )

  // Supplier party works too
  assert.equal(
    nextStatementStart(statements, { type: 'SUPPLIER', partyId: 'XU001' }),
    '2026-12-21',
  )

  // Returns null when party has no non-CANCELLED statements
  assert.equal(
    nextStatementStart(statements, { type: 'CUSTOMER', partyId: 'KH099' }),
    null,
  )
  assert.equal(
    nextStatementStart(
      [
        makeStatement({
          id: 'BK0010',
          type: 'CUSTOMER',
          partyId: 'KH003',
          startDate: '2026-11-01',
          endDate: '2026-11-10',
          status: 'CANCELLED',
        }),
      ],
      { type: 'CUSTOMER', partyId: 'KH003' },
    ),
    null,
  )
})

test('seed DB has no overlapping non-CANCELLED statements for same type and party', () => {
  for (const seedDate of ['2026-12-13', '2026-12-19']) {
    const db = createSeedDb(seedDate)
    const active = db.statements.filter((s) => s.status !== 'CANCELLED')
    assert.ok(active.length > 0, `expected non-CANCELLED statements in seed ${seedDate}`)

    for (const s of active) {
      const partyId = s.customerId ?? s.supplierId
      assert.ok(partyId, `statement ${s.id} must have customerId or supplierId`)
      const overlap = findOverlappingStatement(
        db.statements.filter((x) => x.id !== s.id),
        {
          type: s.type,
          partyId,
          startDate: s.startDate,
          endDate: s.endDate,
        },
      )
      assert.equal(
        overlap,
        null,
        `seed ${seedDate}: ${s.id} (${s.startDate}..${s.endDate}) overlaps ${overlap?.id}`,
      )
    }
  }
})
