import type { EntryKey } from '../../lib/entryNav.ts'
import { formatPriceThousands } from '../../lib/format.ts'
import type { PriceSource } from '../../mock/types.ts'

export interface SaleItemGroup<T> {
  supplierId: string | null
  rows: { item: T; index: number }[]
}

export function groupSaleItems<T extends { supplierId: string | null }>(
  items: readonly T[],
): SaleItemGroup<T>[] {
  const groups = new Map<string | null, { item: T; index: number }[]>()
  items.forEach((item, index) => {
    let rows = groups.get(item.supplierId)
    if (!rows) {
      rows = []
      groups.set(item.supplierId, rows)
    }
    rows.push({ item, index })
  })
  return Array.from(groups, ([supplierId, rows]) => ({ supplierId, rows }))
}

export type LedgerCol = 'seafood' | 'sold' | 'dead' | 'price'

export type LedgerKeyAction =
  | { type: 'move'; row: number }
  | { type: 'add' }
  | { type: 'stay' }
  | null

export function ledgerKeyAction(
  key: EntryKey,
  cell: { col: LedgerCol; row: number; rowCount: number },
): LedgerKeyAction {
  if (
    key.isComposing ||
    key.ctrlKey ||
    key.metaKey ||
    key.altKey ||
    key.shiftKey
  ) {
    return null
  }

  if (key.key === 'ArrowDown') {
    return cell.row < cell.rowCount - 1
      ? { type: 'move', row: cell.row + 1 }
      : { type: 'stay' }
  }

  if (key.key === 'ArrowUp') {
    return cell.row > 0 ? { type: 'move', row: cell.row - 1 } : null
  }

  if (
    key.key === 'Enter' &&
    cell.col === 'price' &&
    cell.row === cell.rowCount - 1
  ) {
    return { type: 'add' }
  }

  return null
}

export function priceCaption(item: {
  priceSource: PriceSource | null
  suggestedPrice: number | null
  unitPrice: number | null
}): string | null {
  if (item.priceSource === 'CUSTOMER') {
    return 'Giá riêng'
  }
  if (
    item.priceSource === 'MANUAL' &&
    item.suggestedPrice !== null &&
    item.suggestedPrice !== item.unitPrice
  ) {
    return `Giá ngày: ${formatPriceThousands(item.suggestedPrice)}`
  }
  return null
}
