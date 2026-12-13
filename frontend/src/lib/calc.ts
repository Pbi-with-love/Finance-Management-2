import type {
  AllocationState,
  DailyPrice,
  Db,
  SeafoodDeadItem,
  SettlementState,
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

export function allocatedQuantity(
  saleItemId: string,
  deadItems: SeafoodDeadItem[],
): number {
  let totalGrams = 0
  for (const item of deadItems) {
    if (item.saleItemId === saleItemId) {
      totalGrams += Math.round(item.allocatedQuantity * 1000)
    }
  }
  return totalGrams / 1000
}

export function allocationState(
  deadQuantity: number,
  allocated: number,
): AllocationState {
  const deadGrams = Math.round(deadQuantity * 1000)
  if (deadGrams <= 0) return 'NONE'
  const allocGrams = Math.round(allocated * 1000)
  if (allocGrams <= 0) return 'UNRECORDED'
  if (allocGrams >= deadGrams) return 'FULL'
  return 'PARTIAL'
}

export function activeStatementFor(
  db: Pick<Db, 'statements' | 'statementItems'>,
  target: { saleItemId: string } | { seafoodDeadId: string },
): Statement | null {
  const stmtMap = new Map(db.statements.map((s) => [s.id, s]))
  for (const item of db.statementItems) {
    if (item.releasedAt !== null) continue
    const matches =
      'saleItemId' in target
        ? item.saleItemId === target.saleItemId
        : item.seafoodDeadId === target.seafoodDeadId
    if (!matches) continue
    const stmt = stmtMap.get(item.statementId)
    if (stmt && stmt.status !== 'CANCELLED') {
      return stmt
    }
  }
  return null
}

export function saleSettlementState(
  db: Pick<Db, 'saleItems' | 'statements' | 'statementItems'>,
  saleId: string,
): SettlementState {
  const items = db.saleItems.filter((i) => i.saleId === saleId)
  if (items.length === 0) return 'OPEN'
  const activeStatements = items.map((item) =>
    activeStatementFor(db, { saleItemId: item.id }),
  )
  const covered = activeStatements.filter((s): s is Statement => s !== null)
  if (covered.length === 0) return 'OPEN'
  if (
    covered.length === items.length &&
    covered.some((s) => s.status === 'SETTLED')
  ) {
    return 'SETTLED'
  }
  return 'CLOSED'
}

export function deadSettlementState(
  db: Pick<Db, 'statements' | 'statementItems'>,
  seafoodDeadId: string,
): SettlementState {
  const stmt = activeStatementFor(db, { seafoodDeadId })
  if (!stmt) return 'OPEN'
  return stmt.status === 'SETTLED' ? 'SETTLED' : 'CLOSED'
}

export type DraftStatementLine = Omit<
  StatementItem,
  'id' | 'statementId' | 'releasedAt'
>

export function buildStatementLines(
  db: Pick<
    Db,
    | 'sales'
    | 'saleItems'
    | 'seafoodDead'
    | 'seafood'
    | 'statements'
    | 'statementItems'
  >,
  params: {
    type: StatementType
    partyId: string
    startDate: string
    endDate: string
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
        return activeStatementFor(db, { saleItemId: item.id }) === null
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
        seafoodDeadId: null,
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

  const eligibleDead = db.seafoodDead
    .filter((rec) => {
      if (rec.supplierId !== params.partyId) return false
      if (rec.recordDate < params.startDate || rec.recordDate > params.endDate) {
        return false
      }
      return activeStatementFor(db, { seafoodDeadId: rec.id }) === null
    })
    .sort((a, b) => {
      if (a.recordDate !== b.recordDate) {
        return a.recordDate.localeCompare(b.recordDate)
      }
      return a.id.localeCompare(b.id)
    })

  const lines: DraftStatementLine[] = eligibleDead.map((rec) => ({
    saleItemId: null,
    seafoodDeadId: rec.id,
    transactionDate: rec.recordDate,
    seafoodName: seafoodMap.get(rec.seafoodId)?.name ?? rec.seafoodId,
    quantity: rec.deadQuantity,
    deadQuantity: 0,
    unitPrice: rec.unitPrice,
    amount: lineAmount(rec.deadQuantity, rec.unitPrice),
  }))

  const total = lines.reduce((sum, l) => sum + l.amount, 0)
  return { lines, total }
}
