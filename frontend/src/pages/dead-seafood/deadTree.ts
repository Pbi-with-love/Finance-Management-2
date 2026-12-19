import { lineAmount } from '../../lib/calc.ts'
import type { Db, SeafoodDeadItem } from '../../mock/types.ts'

export const MANUAL_GROUP_LABEL = '(Ghi tay)'

export type DeadTreeFilter = {
  supplierId: string | null
  from: string | null
  to: string | null
}

export type DeadTreeLine = {
  recordId: string
  seafoodName: string
  quantity: number
  unitPrice: number
  amount: number
}

export type DeadTreeCustomer = {
  customerId: string | null
  name: string
  lines: DeadTreeLine[]
}

export type DeadTreeDay = {
  date: string
  total: number
  customers: DeadTreeCustomer[]
}

export type DeadTreeSupplier = {
  supplierId: string
  name: string
  total: number
  days: DeadTreeDay[]
}

export type DeadTree = {
  suppliers: DeadTreeSupplier[]
  total: number
}

type LineEntry = {
  allocId: string
  line: DeadTreeLine
}

type CustomerBucket = {
  customerId: string | null
  name: string
  entries: LineEntry[]
}

type DayBucket = {
  total: number
  customers: Map<string, CustomerBucket>
}

export function buildDeadTree(
  db: Pick<
    Db,
    | 'seafoodDead'
    | 'seafoodDeadItems'
    | 'saleItems'
    | 'sales'
    | 'customers'
    | 'suppliers'
    | 'seafood'
  >,
  filter: DeadTreeFilter,
): DeadTree {
  const supplierNames = new Map(db.suppliers.map((s) => [s.id, s.name]))
  const customerNames = new Map(db.customers.map((c) => [c.id, c.name]))
  const seafoodNames = new Map(db.seafood.map((s) => [s.id, s.name]))
  const saleMap = new Map(db.sales.map((s) => [s.id, s]))
  const saleItemMap = new Map(db.saleItems.map((i) => [i.id, i]))

  const itemsByDeadId = new Map<string, SeafoodDeadItem[]>()
  for (const item of db.seafoodDeadItems) {
    const list = itemsByDeadId.get(item.seafoodDeadId)
    if (list) {
      list.push(item)
    } else {
      itemsByDeadId.set(item.seafoodDeadId, [item])
    }
  }

  const supplierBuckets = new Map<string, Map<string, DayBucket>>()

  for (const record of db.seafoodDead) {
    if (filter.supplierId !== null && record.supplierId !== filter.supplierId) {
      continue
    }
    if (filter.from !== null && record.recordDate < filter.from) {
      continue
    }
    if (filter.to !== null && record.recordDate > filter.to) {
      continue
    }

    let dayMap = supplierBuckets.get(record.supplierId)
    if (!dayMap) {
      dayMap = new Map()
      supplierBuckets.set(record.supplierId, dayMap)
    }

    let dayBucket = dayMap.get(record.recordDate)
    if (!dayBucket) {
      dayBucket = { total: 0, customers: new Map() }
      dayMap.set(record.recordDate, dayBucket)
    }

    const recordTotal = lineAmount(record.deadQuantity, record.unitPrice)
    dayBucket.total += recordTotal

    const seafoodName = seafoodNames.get(record.seafoodId) ?? record.seafoodId
    const allocations = itemsByDeadId.get(record.id)

    const addLine = (
      customerId: string | null,
      customerName: string,
      allocId: string,
      line: DeadTreeLine,
    ) => {
      const key = customerId === null ? 'manual' : `customer:${customerId}`
      let bucket = dayBucket.customers.get(key)
      if (!bucket) {
        bucket = { customerId, name: customerName, entries: [] }
        dayBucket.customers.set(key, bucket)
      }
      bucket.entries.push({ allocId, line })
    }

    if (allocations && allocations.length > 0) {
      const sortedAllocs = [...allocations].sort((a, b) =>
        a.id.localeCompare(b.id),
      )
      for (const alloc of sortedAllocs) {
        const saleItem = saleItemMap.get(alloc.saleItemId)
        const sale = saleItem ? saleMap.get(saleItem.saleId) : undefined
        const customerId = sale ? sale.customerId : null
        const customerName =
          customerId !== null
            ? (customerNames.get(customerId) ?? customerId)
            : MANUAL_GROUP_LABEL

        addLine(customerId, customerName, alloc.id, {
          recordId: record.id,
          seafoodName,
          quantity: alloc.allocatedQuantity,
          unitPrice: record.unitPrice,
          amount: lineAmount(alloc.allocatedQuantity, record.unitPrice),
        })
      }
    } else {
      addLine(null, MANUAL_GROUP_LABEL, '', {
        recordId: record.id,
        seafoodName,
        quantity: record.deadQuantity,
        unitPrice: record.unitPrice,
        amount: recordTotal,
      })
    }
  }

  const suppliers: DeadTreeSupplier[] = Array.from(supplierBuckets.entries())
    .map(([supplierId, dayMap]) => {
      const days: DeadTreeDay[] = Array.from(dayMap.entries())
        .map(([date, dayBucket]) => {
          const customers: DeadTreeCustomer[] = Array.from(
            dayBucket.customers.values(),
          )
            .map((bucket) => ({
              customerId: bucket.customerId,
              name: bucket.name,
              lines: [...bucket.entries]
                .sort(
                  (a, b) =>
                    a.line.recordId.localeCompare(b.line.recordId) ||
                    a.allocId.localeCompare(b.allocId),
                )
                .map((e) => e.line),
            }))
            .sort((a, b) => {
              if (a.customerId === null && b.customerId !== null) return 1
              if (a.customerId !== null && b.customerId === null) return -1
              return a.name.localeCompare(b.name, 'vi')
            })

          return {
            date,
            total: dayBucket.total,
            customers,
          }
        })
        .sort((a, b) => a.date.localeCompare(b.date))

      const total = days.reduce((sum, d) => sum + d.total, 0)
      return {
        supplierId,
        name: supplierNames.get(supplierId) ?? supplierId,
        total,
        days,
      }
    })
    .sort((a, b) => a.name.localeCompare(b.name, 'vi'))

  const total = suppliers.reduce((sum, s) => sum + s.total, 0)
  return { suppliers, total }
}
