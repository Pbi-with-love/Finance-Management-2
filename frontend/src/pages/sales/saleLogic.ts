import {
  activeStatementFor,
  allocatedQuantity,
  lineAmount,
  netQuantity,
} from '../../lib/calc.ts'
import type { Db } from '../../mock/types.ts'

export interface SaleTotalLineInput {
  soldQuantity: number
  deadQuantity: number
  unitPrice: number | null
}

export interface SaleTotalsResult {
  sold: number
  dead: number
  net: number
  amount: number
}

export function saleTotals(items: SaleTotalLineInput[]): SaleTotalsResult {
  let soldGrams = 0
  let deadGrams = 0
  let amount = 0

  for (const item of items) {
    const sold = Number.isFinite(item.soldQuantity) ? item.soldQuantity : 0
    const dead = Number.isFinite(item.deadQuantity) ? item.deadQuantity : 0
    soldGrams += Math.round(sold * 1000)
    deadGrams += Math.round(dead * 1000)

    const net = netQuantity(sold, dead)
    const price =
      item.unitPrice !== null && Number.isFinite(item.unitPrice)
        ? item.unitPrice
        : 0
    amount += lineAmount(net, price)
  }

  const sold = soldGrams / 1000
  const dead = deadGrams / 1000
  const net = netQuantity(sold, dead)

  return { sold, dead, net, amount }
}

export interface ValidateSaleItemInput {
  seafoodId: string | null
  supplierId: string | null
  soldQuantity: number | null
  deadQuantity: number | null
  unitPrice: number | null
}

export interface ValidateSaleInput {
  customerId: string | null
  saleDate: string | null
  items: ValidateSaleItemInput[]
}

export function validateSale(input: ValidateSaleInput): Record<string, string> {
  const errors: Record<string, string> = {}

  if (!input.customerId) {
    errors.customerId = 'Vui lòng chọn khách hàng'
  }
  if (!input.saleDate) {
    errors.saleDate = 'Vui lòng chọn ngày bán'
  }
  if (input.items.length === 0) {
    errors.items = 'Phiếu phải có ít nhất 1 dòng hải sản'
  }

  input.items.forEach((item, index) => {
    if (!item.seafoodId) {
      errors[`items.${index}.seafoodId`] = 'Vui lòng chọn hải sản'
    }
    if (!item.supplierId) {
      errors[`items.${index}.supplierId`] = 'Vui lòng chọn xưởng'
    }

    const sold = item.soldQuantity
    if (sold === null || !Number.isFinite(sold) || sold <= 0) {
      errors[`items.${index}.soldQuantity`] = 'Số lượng bán phải lớn hơn 0'
    }

    const dead = item.deadQuantity ?? 0
    if (!Number.isFinite(dead) || dead < 0) {
      errors[`items.${index}.deadQuantity`] = 'Số lượng chết không được âm'
    } else if (
      sold !== null &&
      Number.isFinite(sold) &&
      sold > 0 &&
      Math.round(dead * 1000) > Math.round(sold * 1000)
    ) {
      errors[`items.${index}.deadQuantity`] =
        'Số lượng chết không được vượt quá số lượng bán'
    }

    const price = item.unitPrice
    if (price === null || !Number.isFinite(price)) {
      errors[`items.${index}.unitPrice`] = 'Vui lòng nhập đơn giá'
    } else if (price < 0) {
      errors[`items.${index}.unitPrice`] = 'Đơn giá không được âm'
    }
  })

  return errors
}

export function saleLockReason(
  db: Pick<Db, 'saleItems' | 'seafoodDeadItems' | 'statements' | 'statementItems'>,
  saleId: string,
): string | null {
  const items = db.saleItems.filter((item) => item.saleId === saleId)

  if (
    items.some((item) => activeStatementFor(db, { saleItemId: item.id }) !== null)
  ) {
    return 'Phiếu đã chốt bảng kê'
  }

  if (
    items.some((item) => allocatedQuantity(item.id, db.seafoodDeadItems) > 0)
  ) {
    return 'Phiếu đã có hàng chết được phân bổ'
  }

  return null
}
