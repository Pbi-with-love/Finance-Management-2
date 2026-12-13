import { allocatedQuantity, allocationState } from '../../lib/calc.ts'
import type {
  AllocationState,
  Db,
  Sale,
  SaleItem,
  SeafoodDead,
} from '../../mock/types.ts'

export interface DeadRow {
  saleItem: SaleItem
  sale: Sale
  allocated: number
  remaining: number
  state: AllocationState
}

export function deadRows(
  db: Pick<Db, 'sales' | 'saleItems' | 'seafoodDeadItems'>,
): DeadRow[] {
  const saleMap = new Map(db.sales.map((sale) => [sale.id, sale]))
  const rows: DeadRow[] = []

  for (const saleItem of db.saleItems) {
    const sale = saleMap.get(saleItem.saleId)
    if (!sale) continue

    const allocated = allocatedQuantity(saleItem.id, db.seafoodDeadItems)
    const state = allocationState(saleItem.deadQuantity, allocated)
    if (state === 'NONE') continue

    const remainingRaw = Math.round((saleItem.deadQuantity - allocated) * 1000) / 1000
    const remaining = remainingRaw <= 0 ? 0 : remainingRaw

    rows.push({
      saleItem,
      sale,
      allocated,
      remaining,
      state,
    })
  }

  return rows.sort((a, b) => {
    if (a.sale.saleDate !== b.sale.saleDate) {
      return b.sale.saleDate.localeCompare(a.sale.saleDate)
    }
    return a.saleItem.id.localeCompare(b.saleItem.id)
  })
}

export function validateAllocation(
  rows: DeadRow[],
  quantities: Record<string, number | null | undefined>,
  unitPrice: number | null | undefined,
): { form: string[]; byRow: Record<string, string> } {
  const form: string[] = []
  const byRow: Record<string, string> = {}

  if (rows.length === 0) {
    form.push('Vui lòng chọn ít nhất 1 dòng phiếu khách')
  } else {
    const supplierIds = new Set(rows.map((r) => r.saleItem.supplierId))
    if (supplierIds.size > 1) {
      form.push('Các dòng đã chọn phải thuộc cùng một xưởng')
    }

    const seafoodIds = new Set(rows.map((r) => r.saleItem.seafoodId))
    if (seafoodIds.size > 1) {
      form.push('Các dòng đã chọn phải thuộc cùng một loại hải sản')
    }

    for (const row of rows) {
      const q = quantities[row.saleItem.id]
      if (q === null || q === undefined || !Number.isFinite(q) || q <= 0) {
        byRow[row.saleItem.id] = 'Số lượng phân bổ phải lớn hơn 0'
      } else if (Math.round(q * 1000) > Math.round(row.remaining * 1000)) {
        byRow[row.saleItem.id] = 'Vượt quá số lượng còn lại'
      }
    }
  }

  if (unitPrice === null || unitPrice === undefined || !Number.isFinite(unitPrice)) {
    form.push('Vui lòng nhập đơn giá đối soát')
  } else if (unitPrice < 0) {
    form.push('Đơn giá đối soát không được âm')
  }

  return { form, byRow }
}

export function findDuplicateManual(
  seafoodDead: SeafoodDead[],
  query: { supplierId: string; seafoodId: string; recordDate: string },
): SeafoodDead[] {
  return seafoodDead.filter(
    (record) =>
      record.supplierId === query.supplierId &&
      record.seafoodId === query.seafoodId &&
      record.recordDate === query.recordDate,
  )
}
