import type { Request, Response } from 'express'
import { z } from 'zod'
import type { AppDatabase } from './app.ts'
import { date, dbNumber, fail, id, lockPrices } from './shared.ts'

const range = z.strictObject({ from: date, to: date }).refine(({ from, to }) => from <= to)
const key = z.strictObject({ seafoodId: id, customerId: id.nullable(), priceDate: date })
const batch = z.strictObject({
  upserts: z.array(key.extend({ unitPrice: z.int().nonnegative() })),
  removals: z.array(key),
}).refine(({ upserts, removals }) => {
  const rows = [...upserts, ...removals]
  if (!rows.length || rows.length > 5000) return false
  return new Set(rows.map(row => `${row.priceDate}/${row.seafoodId}/${row.customerId}`)).size === rows.length
})

const select = `seafood_id AS "seafoodId", customer_id AS "customerId",
  to_char(price_date, 'YYYY-MM-DD') AS "priceDate", unit_price::text AS "unitPrice", updated_at AS "updatedAt"`
const keys = '"seafoodId" uuid, "customerId" uuid, "priceDate" date'

function price(row: Record<string, unknown>) {
  return { ...row, unitPrice: dbNumber(row.unitPrice) }
}

export function prices(db: AppDatabase) {
  async function getPrices(req: Request, res: Response) {
    const parsed = range.safeParse(req.query)
    if (!parsed.success) return fail(res, 'INVALID_INPUT')
    // shortcut: the full range fits in memory today. Page it when responses get slow.
    const { rows } = await db.query(`
      SELECT ${select} FROM daily_prices WHERE price_date BETWEEN $1 AND $2
      ORDER BY price_date, seafood_id, customer_id`, [parsed.data.from, parsed.data.to])
    res.json({ items: rows.map(price) })
  }

  async function savePrices(req: Request, res: Response) {
    const parsed = batch.safeParse(req.body)
    if (!parsed.success) return fail(res, 'INVALID_INPUT')
    const { removals, upserts } = parsed.data
    const items = await db.transaction(async client => {
      await lockPrices(client)
      if (removals.length) await client.query(`
        DELETE FROM daily_prices USING jsonb_to_recordset($1::jsonb) AS r(${keys})
        WHERE seafood_id = r."seafoodId" AND price_date = r."priceDate"
          AND customer_id IS NOT DISTINCT FROM r."customerId"`, [JSON.stringify(removals)])
      if (!upserts.length) return []
      const { rows } = await client.query(`
        INSERT INTO daily_prices (seafood_id, customer_id, price_date, unit_price)
        SELECT "seafoodId", "customerId", "priceDate", "unitPrice"
        FROM jsonb_to_recordset($1::jsonb) AS u(${keys}, "unitPrice" bigint)
        ON CONFLICT ON CONSTRAINT daily_prices_day_key DO UPDATE
        SET unit_price = EXCLUDED.unit_price, updated_at = now()
        RETURNING ${select}`, [JSON.stringify(upserts)])
      return rows.map(price)
    })
    res.json({ items })
  }

  return { getPrices, savePrices }
}
