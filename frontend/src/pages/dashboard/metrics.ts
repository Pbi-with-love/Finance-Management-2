import {
  allocatedQuantity,
  findDailyPrice,
  lineAmount,
  netQuantity,
} from '../../lib/calc.ts'
import { addDays } from '../../lib/format.ts'
import type {
  Db,
  SaleItem,
  Seafood,
  SeafoodDeadItem,
} from '../../mock/types.ts'

export interface DateRange {
  from: string
  to: string
}

function inDateRange(date: string, range: DateRange): boolean {
  return date >= range.from && date <= range.to
}

export function netSales(
  db: Pick<Db, 'sales' | 'saleItems'>,
  range: DateRange,
): number {
  const saleIdsInRange = new Set(
    db.sales.filter((s) => inDateRange(s.saleDate, range)).map((s) => s.id),
  )

  let total = 0
  for (const item of db.saleItems) {
    if (!saleIdsInRange.has(item.saleId)) continue
    total += lineAmount(
      netQuantity(item.soldQuantity, item.deadQuantity),
      item.unitPrice,
    )
  }
  return total
}

export function dailyNetSales(
  db: Pick<Db, 'sales' | 'saleItems'>,
  range: DateRange,
): Array<{ date: string; amount: number }> {
  if (range.from > range.to) return []

  const saleDateById = new Map<string, string>()
  for (const s of db.sales) {
    if (inDateRange(s.saleDate, range)) {
      saleDateById.set(s.id, s.saleDate)
    }
  }

  const amountByDate = new Map<string, number>()
  for (const item of db.saleItems) {
    const saleDate = saleDateById.get(item.saleId)
    if (!saleDate) continue
    const amount = lineAmount(
      netQuantity(item.soldQuantity, item.deadQuantity),
      item.unitPrice,
    )
    amountByDate.set(saleDate, (amountByDate.get(saleDate) ?? 0) + amount)
  }

  const series: Array<{ date: string; amount: number }> = []
  let cursor = range.from
  while (cursor <= range.to) {
    series.push({ date: cursor, amount: amountByDate.get(cursor) ?? 0 })
    cursor = addDays(cursor, 1)
  }
  return series
}

export function deadCompensation(
  db: Pick<Db, 'seafoodDead'>,
  range: DateRange,
): number {
  let total = 0
  for (const rec of db.seafoodDead) {
    if (!inDateRange(rec.recordDate, range)) continue
    total += lineAmount(rec.deadQuantity, rec.unitPrice)
  }
  return total
}

export function unallocated(
  saleItem: Pick<SaleItem, 'id' | 'deadQuantity'>,
  seafoodDeadItems: SeafoodDeadItem[],
): number {
  return Math.max(
    0,
    netQuantity(
      saleItem.deadQuantity,
      allocatedQuantity(saleItem.id, seafoodDeadItems),
    ),
  )
}

export function unallocatedBySupplier(
  db: Pick<Db, 'saleItems' | 'seafoodDeadItems'>,
): Map<string, number> {
  const gramsBySupplier = new Map<string, number>()
  for (const item of db.saleItems) {
    const rem = unallocated(item, db.seafoodDeadItems)
    const grams = Math.round(rem * 1000)
    if (grams <= 0) continue
    gramsBySupplier.set(
      item.supplierId,
      (gramsBySupplier.get(item.supplierId) ?? 0) + grams,
    )
  }

  const result = new Map<string, number>()
  for (const [supplierId, grams] of gramsBySupplier) {
    if (grams > 0) {
      result.set(supplierId, grams / 1000)
    }
  }
  return result
}

export function totalUnallocated(
  db: Pick<Db, 'saleItems' | 'seafoodDeadItems'>,
): number {
  let totalGrams = 0
  for (const kg of unallocatedBySupplier(db).values()) {
    totalGrams += Math.round(kg * 1000)
  }
  return totalGrams / 1000
}

export function outstandingByCustomer(
  db: Pick<Db, 'statements'>,
): Map<string, number> {
  const result = new Map<string, number>()
  for (const stmt of db.statements) {
    if (
      stmt.type === 'CUSTOMER' &&
      stmt.status === 'CLOSED' &&
      stmt.customerId !== null
    ) {
      result.set(
        stmt.customerId,
        (result.get(stmt.customerId) ?? 0) + stmt.totalAmount,
      )
    }
  }
  return result
}

export function settledTotal(
  db: Pick<Db, 'statements'>,
  range: DateRange,
): number {
  let total = 0
  for (const stmt of db.statements) {
    if (
      stmt.type === 'CUSTOMER' &&
      stmt.status === 'SETTLED' &&
      stmt.settledAt !== null &&
      inDateRange(stmt.settledAt.slice(0, 10), range)
    ) {
      total += stmt.totalAmount
    }
  }
  return total
}

export function customerStats(
  db: Pick<Db, 'sales'>,
  customerId: string,
): { salesCount: number; lastSaleDate: string | null } {
  let salesCount = 0
  let lastSaleDate: string | null = null
  for (const sale of db.sales) {
    if (sale.customerId !== customerId) continue
    salesCount += 1
    if (lastSaleDate === null || sale.saleDate > lastSaleDate) {
      lastSaleDate = sale.saleDate
    }
  }
  return { salesCount, lastSaleDate }
}

export function supplierStats(
  db: Pick<Db, 'sales' | 'saleItems' | 'seafoodDead' | 'seafoodDeadItems'>,
  supplierId: string,
): { customersServed: number; deadRecorded: number; unallocated: number } {
  const customerBySaleId = new Map(db.sales.map((s) => [s.id, s.customerId]))
  const customers = new Set<string>()
  for (const item of db.saleItems) {
    if (item.supplierId !== supplierId) continue
    const customerId = customerBySaleId.get(item.saleId)
    if (customerId !== undefined) {
      customers.add(customerId)
    }
  }

  let deadGrams = 0
  for (const rec of db.seafoodDead) {
    if (rec.supplierId !== supplierId) continue
    deadGrams += Math.round(rec.deadQuantity * 1000)
  }

  return {
    customersServed: customers.size,
    deadRecorded: deadGrams / 1000,
    unallocated: unallocatedBySupplier(db).get(supplierId) ?? 0,
  }
}

export function missingPrices(
  db: Pick<Db, 'seafood' | 'dailyPrices'>,
  date: string,
): Seafood[] {
  return db.seafood.filter(
    (s) =>
      s.isActive === true &&
      findDailyPrice(db.dailyPrices, {
        seafoodId: s.id,
        customerId: null,
        date,
      }) === null,
  )
}
