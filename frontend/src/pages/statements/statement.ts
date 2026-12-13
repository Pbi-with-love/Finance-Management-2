import {
  allocatedQuantity,
  buildStatementLines,
  type DraftStatementLine,
} from '../../lib/calc.ts'
import { addDays } from '../../lib/format.ts'
import type { Db, StatementType } from '../../mock/types.ts'

/**
 * Returns unlocked transactions for the given party dated strictly before `startDate`.
 */
export function lateLines(
  db: Parameters<typeof buildStatementLines>[0],
  params: { type: StatementType; partyId: string; startDate: string },
): { lines: DraftStatementLine[]; total: number } {
  return buildStatementLines(db, {
    type: params.type,
    partyId: params.partyId,
    startDate: '0000-01-01',
    endDate: addDays(params.startDate, -1),
  })
}

/**
 * Sums remaining unallocated dead kg for a supplier's sale items within `[startDate, endDate]`.
 */
export function unallocatedKg(
  db: Pick<Db, 'sales' | 'saleItems' | 'seafoodDeadItems'>,
  supplierId: string,
  startDate: string,
  endDate: string,
): number {
  const saleDateById = new Map(db.sales.map((s) => [s.id, s.saleDate]))
  let totalRemainingGrams = 0

  for (const item of db.saleItems) {
    if (item.supplierId !== supplierId || item.deadQuantity <= 0) continue
    const saleDate = saleDateById.get(item.saleId)
    if (!saleDate || saleDate < startDate || saleDate > endDate) continue

    const deadGrams = Math.round(item.deadQuantity * 1000)
    const allocGrams = Math.round(
      allocatedQuantity(item.id, db.seafoodDeadItems) * 1000,
    )
    const remainingGrams = Math.max(0, deadGrams - allocGrams)
    totalRemainingGrams += remainingGrams
  }

  return totalRemainingGrams / 1000
}
