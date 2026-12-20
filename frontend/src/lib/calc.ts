import type {
  DailyPrice,
  Db,
  Statement,
  StatementItem,
  StatementType,
} from '../mock/types.ts'

export function netQuantity(sold: number, dead: number): number {
  const net = Math.round((sold - dead) * 1000) / 1000
  return net === 0 ? 0 : net
}

export function lineAmount(kg: number, unitPriceVnd: number): number {
  const grams = Math.round(kg * 1000)
  const price = Math.round(unitPriceVnd)
  const raw = grams * price
  if (raw === 0) return 0
  if (raw > 0) return Math.floor((raw + 500) / 1000)
  return -Math.floor((-raw + 500) / 1000)
}

export function findDailyPrice(
  prices: DailyPrice[],
  query: { seafoodId: string; customerId: string | null; date: string },
): { unitPrice: number; source: 'CUSTOMER' | 'GENERAL' } | null {
  if (query.customerId !== null) {
    const customerPrice = prices.find(
      (p) =>
        p.seafoodId === query.seafoodId &&
        p.customerId === query.customerId &&
        p.priceDate === query.date,
    )
    if (customerPrice) {
      return { unitPrice: customerPrice.unitPrice, source: 'CUSTOMER' }
    }
  }

  const generalPrice = prices.find(
    (p) =>
      p.seafoodId === query.seafoodId &&
      p.customerId === null &&
      p.priceDate === query.date,
  )
  if (generalPrice) {
    return { unitPrice: generalPrice.unitPrice, source: 'GENERAL' }
  }

  return null
}

export function previousDailyPrice(
  prices: DailyPrice[],
  query: { seafoodId: string; customerId: string | null; before: string },
): DailyPrice | null {
  let latest: DailyPrice | null = null
  for (const p of prices) {
    if (
      p.seafoodId === query.seafoodId &&
      p.customerId === query.customerId &&
      p.priceDate < query.before
    ) {
      if (!latest || p.priceDate > latest.priceDate) {
        latest = p
      }
    }
  }
  return latest
}

export function activeStatementFor(
  db: Pick<Db, 'statements' | 'statementItems'>,
  target: { saleItemId: string; type?: StatementType },
): Statement | null {
  const stmtMap = new Map(db.statements.map((s) => [s.id, s]))
  for (const item of db.statementItems) {
    if (item.releasedAt !== null) continue
    if (item.saleItemId !== target.saleItemId) continue
    const stmt = stmtMap.get(item.statementId)
    if (!stmt || stmt.status === 'CANCELLED') continue
    if (target.type !== undefined && stmt.type !== target.type) continue
    return stmt
  }
  return null
}

export type DraftStatementLine = Omit<
  StatementItem,
  'id' | 'statementId' | 'releasedAt'
>

export function buildStatementLines(
  db: Pick<
    Db,
    'sales' | 'saleItems' | 'seafood' | 'statements' | 'statementItems'
  >,
  params: {
    type: StatementType
    partyId: string
    startDate: string
    endDate: string
    prices?: Record<string, number>
  },
): { lines: DraftStatementLine[]; total: number } {
  const seafoodMap = new Map(db.seafood.map((s) => [s.id, s]))

  if (params.type === 'CUSTOMER') {
    const matchingSales = new Map(
      db.sales
        .filter(
          (s) =>
            s.customerId === params.partyId &&
            s.saleDate >= params.startDate &&
            s.saleDate <= params.endDate,
        )
        .map((s) => [s.id, s]),
    )

    const eligibleItems = db.saleItems
      .filter((item) => {
        if (!matchingSales.has(item.saleId)) return false
        return (
          activeStatementFor(db, { saleItemId: item.id, type: 'CUSTOMER' }) ===
          null
        )
      })
      .sort((a, b) => {
        const dateA = matchingSales.get(a.saleId)!.saleDate
        const dateB = matchingSales.get(b.saleId)!.saleDate
        if (dateA !== dateB) return dateA.localeCompare(dateB)
        return a.id.localeCompare(b.id)
      })

    const lines: DraftStatementLine[] = eligibleItems.map((item) => {
      const sale = matchingSales.get(item.saleId)!
      const net = netQuantity(item.soldQuantity, item.deadQuantity)
      return {
        saleItemId: item.id,
        transactionDate: sale.saleDate,
        seafoodName: seafoodMap.get(item.seafoodId)?.name ?? item.seafoodId,
        quantity: item.soldQuantity,
        deadQuantity: item.deadQuantity,
        unitPrice: item.unitPrice,
        amount: lineAmount(net, item.unitPrice),
      }
    })

    const total = lines.reduce((sum, l) => sum + l.amount, 0)
    return { lines, total }
  }

  const salesInRange = new Map(
    db.sales
      .filter(
        (s) => s.saleDate >= params.startDate && s.saleDate <= params.endDate,
      )
      .map((s) => [s.id, s]),
  )

  const eligibleItems = db.saleItems
    .filter((item) => {
      if (item.supplierId !== params.partyId) return false
      if (item.deadQuantity <= 0) return false
      if (!salesInRange.has(item.saleId)) return false
      return (
        activeStatementFor(db, { saleItemId: item.id, type: 'SUPPLIER' }) ===
        null
      )
    })
    .sort((a, b) => {
      const dateA = salesInRange.get(a.saleId)!.saleDate
      const dateB = salesInRange.get(b.saleId)!.saleDate
      if (dateA !== dateB) return dateA.localeCompare(dateB)
      return a.id.localeCompare(b.id)
    })

  const lines: DraftStatementLine[] = eligibleItems.map((item) => {
    const unitPrice = params.prices?.[item.seafoodId]
    if (unitPrice === undefined || !Number.isFinite(unitPrice) || unitPrice <= 0) {
      throw new Error('Chưa nhập đủ giá cua chết')
    }
    const saleDate = salesInRange.get(item.saleId)!.saleDate
    const quantity = item.deadQuantity
    return {
      saleItemId: item.id,
      transactionDate: saleDate,
      seafoodName: seafoodMap.get(item.seafoodId)?.name ?? item.seafoodId,
      quantity,
      deadQuantity: 0,
      unitPrice,
      amount: lineAmount(quantity, unitPrice),
    }
  })

  const total = lines.reduce((sum, l) => sum + l.amount, 0)
  return { lines, total }
}
