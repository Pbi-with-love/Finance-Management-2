import type { DailyPrice } from '../../mock/types.ts'

export function copyPrices(
  prices: DailyPrice[],
  sourceDate: string,
  destDate: string,
  overwrite: boolean,
): { result: Omit<DailyPrice, 'updatedAt'>[]; conflicts: number } {
  const resultMap = new Map<string, Omit<DailyPrice, 'updatedAt'>>()

  for (const row of prices) {
    if (row.priceDate !== destDate) continue
    const key = `${row.seafoodId}|${row.customerId ?? ''}`
    resultMap.set(key, {
      seafoodId: row.seafoodId,
      customerId: row.customerId,
      priceDate: destDate,
      unitPrice: row.unitPrice,
    })
  }

  let conflicts = 0
  for (const row of prices) {
    if (row.priceDate !== sourceDate) continue
    const key = `${row.seafoodId}|${row.customerId ?? ''}`
    const hasConflict = resultMap.has(key)
    if (hasConflict) {
      conflicts += 1
      if (!overwrite) continue
    }
    resultMap.set(key, {
      seafoodId: row.seafoodId,
      customerId: row.customerId,
      priceDate: destDate,
      unitPrice: row.unitPrice,
    })
  }

  return {
    result: Array.from(resultMap.values()),
    conflicts,
  }
}
