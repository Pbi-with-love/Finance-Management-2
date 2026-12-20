import { lineAmount } from '../../lib/calc.ts'
import type { Db } from '../../mock/types.ts'

export type DeadTreeFilter = {
  supplierId: string | null
  from: string | null
  to: string | null
}

export type DeadTreePrices = Record<string, Record<string, number | null>>

export type DeadTreeLine = {
  saleItemId: string
  saleId: string
  seafoodId: string
  seafoodName: string
  quantity: number
  unitPrice: number | null
  amount: number | null
}

export type DeadTreeCustomer = {
  customerId: string
  name: string
  lines: DeadTreeLine[]
}

export type DeadTreeDay = {
  date: string
  total: number | null
  customers: DeadTreeCustomer[]
}

export type DeadTreeSupplier = {
  supplierId: string
  name: string
  seafood: { seafoodId: string; name: string }[]
  total: number | null
  days: DeadTreeDay[]
}

export type DeadTree = {
  suppliers: DeadTreeSupplier[]
  total: number | null
}

type DayBucket = {
  customers: Map<string, DeadTreeLine[]>
}

type SupplierBucket = {
  seafood: Map<string, string>
  days: Map<string, DayBucket>
}

function sumOrNull(values: (number | null)[]): number | null {
  let total = 0
  for (const val of values) {
    if (val === null) return null
    total += val
  }
  return total
}

export function buildDeadTree(
  db: Pick<Db, 'saleItems' | 'sales' | 'customers' | 'suppliers' | 'seafood'>,
  filter: DeadTreeFilter,
  prices: DeadTreePrices = {},
): DeadTree {
  const supplierNames = new Map(db.suppliers.map((s) => [s.id, s.name]))
  const customerNames = new Map(db.customers.map((c) => [c.id, c.name]))
  const seafoodNames = new Map(db.seafood.map((s) => [s.id, s.name]))
  const saleMap = new Map(db.sales.map((s) => [s.id, s]))

  const supplierBuckets = new Map<string, SupplierBucket>()

  for (const item of db.saleItems) {
    if (!Number.isFinite(item.deadQuantity) || item.deadQuantity <= 0) {
      continue
    }
    if (filter.supplierId !== null && item.supplierId !== filter.supplierId) {
      continue
    }
    const sale = saleMap.get(item.saleId)
    if (!sale) continue
    if (filter.from !== null && sale.saleDate < filter.from) {
      continue
    }
    if (filter.to !== null && sale.saleDate > filter.to) {
      continue
    }

    let supplierBucket = supplierBuckets.get(item.supplierId)
    if (!supplierBucket) {
      supplierBucket = { seafood: new Map(), days: new Map() }
      supplierBuckets.set(item.supplierId, supplierBucket)
    }

    const seafoodName = seafoodNames.get(item.seafoodId) ?? item.seafoodId
    supplierBucket.seafood.set(item.seafoodId, seafoodName)

    let dayBucket = supplierBucket.days.get(sale.saleDate)
    if (!dayBucket) {
      dayBucket = { customers: new Map() }
      supplierBucket.days.set(sale.saleDate, dayBucket)
    }

    const rawPrice = prices[item.supplierId]?.[item.seafoodId]
    const unitPrice =
      typeof rawPrice === 'number' && Number.isFinite(rawPrice) && rawPrice > 0
        ? rawPrice
        : null
    const amount =
      unitPrice !== null ? lineAmount(item.deadQuantity, unitPrice) : null

    let customerLines = dayBucket.customers.get(sale.customerId)
    if (!customerLines) {
      customerLines = []
      dayBucket.customers.set(sale.customerId, customerLines)
    }

    customerLines.push({
      saleItemId: item.id,
      saleId: item.saleId,
      seafoodId: item.seafoodId,
      seafoodName,
      quantity: item.deadQuantity,
      unitPrice,
      amount,
    })
  }

  const suppliers: DeadTreeSupplier[] = Array.from(supplierBuckets.entries())
    .map(([supplierId, supplierBucket]) => {
      const days: DeadTreeDay[] = Array.from(supplierBucket.days.entries())
        .map(([date, dayBucket]) => {
          const customers: DeadTreeCustomer[] = Array.from(
            dayBucket.customers.entries(),
          )
            .map(([customerId, lines]) => ({
              customerId,
              name: customerNames.get(customerId) ?? customerId,
              lines: [...lines].sort((a, b) =>
                a.saleItemId.localeCompare(b.saleItemId),
              ),
            }))
            .sort(
              (a, b) =>
                a.name.localeCompare(b.name, 'vi') ||
                a.customerId.localeCompare(b.customerId),
            )

          const dayTotal = sumOrNull(
            customers.flatMap((c) => c.lines.map((l) => l.amount)),
          )

          return {
            date,
            total: dayTotal,
            customers,
          }
        })
        .sort((a, b) => a.date.localeCompare(b.date))

      const seafood = Array.from(supplierBucket.seafood.entries())
        .map(([seafoodId, name]) => ({ seafoodId, name }))
        .sort(
          (a, b) =>
            a.name.localeCompare(b.name, 'vi') ||
            a.seafoodId.localeCompare(b.seafoodId),
        )

      return {
        supplierId,
        name: supplierNames.get(supplierId) ?? supplierId,
        seafood,
        total: sumOrNull(days.map((d) => d.total)),
        days,
      }
    })
    .sort(
      (a, b) =>
        a.name.localeCompare(b.name, 'vi') ||
        a.supplierId.localeCompare(b.supplierId),
    )

  const total =
    suppliers.length === 0 ? 0 : sumOrNull(suppliers.map((s) => s.total))

  return { suppliers, total }
}
