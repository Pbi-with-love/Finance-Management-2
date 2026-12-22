import { Router } from 'express'
import { z } from 'zod'
import type { AppDatabase } from './app.ts'
import type { Database } from './auth.ts'
import { date, dbNumber, displayCode, fail, id, lockSalesAndStatements, Refusal } from './shared.ts'

const period = { partyId: id, startDate: date, endDate: date, expectedTotal: z.int().nonnegative() }
const deadPrices = z.array(z.strictObject({ seafoodId: id, unitPrice: z.int().positive() }))
  .refine(rows => new Set(rows.map(row => row.seafoodId)).size === rows.length)
const input = z.discriminatedUnion('type', [
  z.strictObject({ type: z.literal('CUSTOMER'), ...period }),
  z.strictObject({ type: z.literal('SUPPLIER'), ...period, deadPrices }),
]).refine(data => data.startDate <= data.endDate)

function summary(row: Record<string, unknown>) {
  return {
    id: row.id, code: displayCode('BK', String(row.statement_no)), type: row.type,
    customerId: row.customer_id, supplierId: row.supplier_id, partyName: row.party_name,
    startDate: row.start_date, endDate: row.end_date, totalAmount: dbNumber(row.total_amount),
    status: row.status, closedAt: row.closed_at, settledAt: row.settled_at,
    createdAt: row.created_at, updatedAt: row.updated_at,
  }
}

const columns = `id, statement_no, type, customer_id, supplier_id, party_name, start_date::text,
  end_date::text, total_amount, status, closed_at, settled_at, created_at, updated_at`

async function close(db: Database, data: z.infer<typeof input>) {
  const { type, partyId, startDate, endDate, expectedTotal } = data
  const customer = type === 'CUSTOMER'
  const prices = customer ? [] : data.deadPrices
  const party = await db.query(`SELECT name FROM ${customer ? 'customers' : 'suppliers'} WHERE id=$1`, [partyId])
  if (!party.rows.length) throw new Refusal('INVALID_INPUT')
  const { rows: [overlap] } = await db.query(`
    SELECT statement_no, to_char(start_date,'DD/MM/YYYY') AS start_day, to_char(end_date,'DD/MM/YYYY') AS end_day
      FROM statements
     WHERE type=$1 AND coalesce(customer_id,supplier_id)=$2 AND status <> 'CANCELLED'
       AND end_date >= $3 AND start_date <= $4
     ORDER BY start_date LIMIT 1`, [type, partyId, startDate, endDate])
  if (overlap) throw new Refusal('PERIOD_OVERLAP',
    `Kỳ bảng kê trùng với ${displayCode('BK', String(overlap.statement_no))} (${overlap.start_day} – ${overlap.end_day})`)

  // shortcut: the confirmed total cannot detect changes that leave the sum unchanged.
  // Keep the sum numeric until it matches. Only then can it and every line fit in bigint.
  const { rows: [result] } = await db.query(`
    WITH source AS (
      SELECT i.id, s.sale_date, f.name,
             CASE WHEN $1 = 'CUSTOMER' THEN i.sold_quantity ELSE i.dead_quantity END AS quantity,
             CASE WHEN $1 = 'CUSTOMER' THEN i.dead_quantity ELSE 0 END AS dead,
             CASE WHEN $1 = 'CUSTOMER' THEN i.unit_price ELSE p.price END AS price
        FROM sales s JOIN sale_items i ON s.id=i.sale_id
        JOIN seafood f ON f.id=i.seafood_id
        LEFT JOIN unnest($5::uuid[], $6::bigint[]) AS p(seafood_id, price) ON p.seafood_id=i.seafood_id
       WHERE s.sale_date BETWEEN $3 AND $4
         AND ${customer ? 's.customer_id=$2' : 'i.supplier_id=$2 AND i.dead_quantity > 0'}
    ), lines AS (
      SELECT *, round((quantity - dead) * price) AS amount FROM source
    ), totals AS (
      SELECT count(*) = 0 AS empty, bool_or(price IS NULL) AS missing, sum(amount) AS total FROM lines
    ), saved AS (
      INSERT INTO statements(type, ${customer ? 'customer_id' : 'supplier_id'}, party_name, start_date, end_date, total_amount)
      SELECT $1::statement_type, $2, $7, $3, $4, total FROM totals
       WHERE NOT missing AND total = $8::numeric
      RETURNING ${columns}
    ), saved_lines AS (
      INSERT INTO statement_items(statement_id, statement_type, sale_item_id, transaction_date,
                                  seafood_name, quantity, dead_quantity, unit_price, amount)
      SELECT saved.id, saved.type, lines.id, sale_date, name, quantity, dead, price, amount
        FROM saved CROSS JOIN lines
    )
    SELECT empty, missing, saved.* FROM totals LEFT JOIN saved ON true`,
  [type, partyId, startDate, endDate, prices.map(p => p.seafoodId), prices.map(p => p.unitPrice),
    party.rows[0].name, expectedTotal])
  if (result.empty) throw new Refusal('STATEMENT_EMPTY')
  if (result.missing) throw new Refusal('DEAD_PRICE_MISSING')
  if (!result.id) throw new Refusal('STATEMENT_CHANGED')
  return summary(result)
}

export function statements(db: AppDatabase) {
  const router = Router()
  // shortcut: history and partner views use the complete list without paging.
  router.get('/', async (_req, res) => {
    const { rows } = await db.query(`
      SELECT ${columns} FROM statements ORDER BY closed_at DESC, statement_no DESC`)
    res.json({ items: rows.map(summary) })
  })
  router.get('/:id', async (req, res) => {
    const parsed = id.safeParse(req.params.id)
    if (!parsed.success) return fail(res, 'NOT_FOUND')
    const { rows } = await db.query(`
      SELECT h.*, l.id AS line_id, l.sale_item_id, l.transaction_date::text, l.seafood_name,
             l.quantity, l.dead_quantity, l.unit_price, l.amount
        FROM (SELECT ${columns} FROM statements WHERE id=$1) h
        LEFT JOIN statement_items l ON l.statement_id=h.id
        LEFT JOIN sale_items i ON i.id=l.sale_item_id
        LEFT JOIN sales s ON s.id=i.sale_id
       ORDER BY l.transaction_date, s.sale_no, i.position, l.id`, [parsed.data])
    if (!rows.length) return fail(res, 'NOT_FOUND')
    const items = rows.filter(row => row.line_id).map(row => ({
      id: row.line_id, saleItemId: row.sale_item_id, transactionDate: row.transaction_date,
      seafoodName: row.seafood_name, quantity: dbNumber(row.quantity), deadQuantity: dbNumber(row.dead_quantity),
      unitPrice: dbNumber(row.unit_price), amount: dbNumber(row.amount),
    }))
    res.json({ item: { ...summary(rows[0]), items } })
  })
  router.post('/', async (req, res) => {
    const parsed = input.safeParse(req.body)
    if (!parsed.success) return fail(res, 'INVALID_INPUT')
    const item = await db.transaction(async client => {
      await lockSalesAndStatements(client)
      return close(client, parsed.data)
    })
    res.status(201).json({ item })
  })
  for (const action of ['settle', 'cancel']) {
    router.post('/:id/' + action, async (req, res) => {
      const parsed = id.safeParse(req.params.id)
      if (!parsed.success) return fail(res, 'NOT_FOUND')
      const item = await db.transaction(async client => {
        await lockSalesAndStatements(client)
        const cancel = action === 'cancel'
        const { rows: [row] } = await client.query(`
          UPDATE statements SET status=$2, updated_at=now(), settled_at=${cancel ? 'NULL' : 'now()'}
           WHERE id=$1 AND status='CLOSED' RETURNING ${columns}`, [parsed.data, cancel ? 'CANCELLED' : 'SETTLED'])
        if (!row) {
          const existing = await client.query('SELECT 1 FROM statements WHERE id=$1', [parsed.data])
          if (!existing.rows.length) throw new Refusal('NOT_FOUND')
          throw new Refusal('STATEMENT_NOT_CLOSED',
            cancel ? 'Chỉ có thể hủy chốt bảng kê đang ở trạng thái Đã chốt' : undefined)
        }
        if (cancel) await client.query('UPDATE statement_items SET released_at=now() WHERE statement_id=$1', [row.id])
        return summary(row)
      })
      res.json({ item })
    })
  }
  return router
}
