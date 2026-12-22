import { Router } from 'express'
import { z } from 'zod'
import type { AppDatabase } from './app.ts'
import type { Database } from './auth.ts'
import { date, dbNumber, displayCode, fail, id, lockSalesAndStatements, Refusal } from './shared.ts'

const filters = z.strictObject({
  from: date.optional(), to: date.optional(), customerId: id.optional(), supplierId: id.optional(),
}).refine(({ from, to }) => !from || !to || from <= to)

const grams = (kg: number) => Math.round(kg * 1000)
const quantity = z.number().min(0).max(999999999.999).refine(kg => grams(kg) / 1000 === kg)
const line = z.strictObject({
  supplierId: id, seafoodId: id, soldQuantity: quantity.positive(), deadQuantity: quantity,
  unitPrice: z.int().nonnegative(),
}).refine(item => item.deadQuantity <= item.soldQuantity)

const input = z.strictObject({
  customerId: id, saleDate: date,
  note: z.string().trim().refine(value => !value.includes('\0')).nullable().transform(value => value || null),
  items: z.array(line).min(1),
}).refine(({ items }) => {
  // Rounding several lines up can also push a safe gross over the limit.
  let gross = 0n
  let total = 0n
  for (const item of items) {
    if (!Number.isSafeInteger(grams(item.soldQuantity)) || !Number.isSafeInteger(grams(item.deadQuantity))) return false
    const price = BigInt(item.unitPrice)
    const sold = BigInt(grams(item.soldQuantity))
    gross += sold * price
    total += ((sold - BigInt(grams(item.deadQuantity))) * price + 500n) / 1000n
  }
  return gross <= BigInt(Number.MAX_SAFE_INTEGER) * 1000n && total <= BigInt(Number.MAX_SAFE_INTEGER)
})
const version = z.strictObject({ updatedAt: z.iso.datetime({ precision: 3 }) })
const updateInput = input.safeExtend(version.shape)
type SaleInput = z.infer<typeof input>
type SaleRow = {
  id: string, sale_no: string, customer_id: string, sale_date: string, note: string | null,
  created_at: Date, updated_at: Date, locked: boolean, item_id: string, supplier_id: string,
  seafood_id: string, sold_quantity: string, dead_quantity: string, unit_price: string, amount: string,
}
type Sale = Omit<SaleInput, 'items'> & {
  id: string, code: string, createdAt: Date, updatedAt: Date, isLocked: boolean, totalAmount: number,
  items: (z.infer<typeof line> & { id: string, amount: number })[]
}

// shortcut: load all matching sales in memory until response time warrants paging.
async function readSales(db: Database, filter: z.infer<typeof filters> & { id?: string }) {
  const { rows } = await db.query(`
    SELECT s.id, s.sale_no, s.customer_id, s.sale_date::text, s.note, s.created_at, s.updated_at,
           i.id AS item_id, i.supplier_id, i.seafood_id, i.sold_quantity, i.dead_quantity, i.unit_price,
           round((i.sold_quantity - i.dead_quantity) * i.unit_price) AS amount,
           EXISTS (SELECT 1 FROM statement_items WHERE sale_item_id = i.id AND released_at IS NULL) AS locked
      FROM sales s JOIN sale_items i ON i.sale_id = s.id
     WHERE ($1::uuid IS NULL OR s.id = $1)
       AND ($2::date IS NULL OR s.sale_date >= $2)
       AND ($3::date IS NULL OR s.sale_date <= $3)
       AND ($4::uuid IS NULL OR s.customer_id = $4)
       AND ($5::uuid IS NULL OR EXISTS (
         SELECT 1 FROM sale_items WHERE sale_id = s.id AND supplier_id = $5))
     ORDER BY s.sale_date DESC, s.sale_no DESC, i.position`,
    [filter.id ?? null, filter.from ?? null, filter.to ?? null, filter.customerId ?? null, filter.supplierId ?? null])
  const sales: Sale[] = []
  for (const row of rows as SaleRow[]) {
    let sale = sales.at(-1)
    if (!sale || sale.id !== row.id) {
      sale = {
        id: row.id, code: displayCode('PK', row.sale_no), customerId: row.customer_id,
        saleDate: row.sale_date, note: row.note, createdAt: row.created_at, updatedAt: row.updated_at,
        isLocked: false, totalAmount: 0, items: [],
      }
      sales.push(sale)
    }
    const amount = dbNumber(row.amount)
    sale.isLocked ||= row.locked
    sale.totalAmount = dbNumber(sale.totalAmount + amount)
    sale.items.push({
      id: row.item_id, supplierId: row.supplier_id, seafoodId: row.seafood_id,
      soldQuantity: dbNumber(row.sold_quantity), deadQuantity: dbNumber(row.dead_quantity),
      unitPrice: dbNumber(row.unit_price), amount,
    })
  }
  return sales
}

async function readSale(db: Database, id: string) {
  const [sale] = await readSales(db, { id })
  if (!sale) throw new Refusal('NOT_FOUND')
  return sale
}

function periodMessage(day: string, number: string) {
  return `Ngày ${day.split('-').reverse().join('/')} đã nằm trong bảng kê ${displayCode('BK', number)}`
}

async function checkCustomer(db: Database, { customerId, saleDate }: SaleInput) {
  const { rows } = await db.query(`
    SELECT statement_no FROM statements WHERE customer_id = $1
      AND status <> 'CANCELLED' AND $2 BETWEEN start_date AND end_date`, [customerId, saleDate])
  if (rows.length) throw new Refusal('PERIOD_CLOSED',
    periodMessage(saleDate, String(rows[0].statement_no)) + '. Vui lòng chọn ngày thuộc kỳ sau.')
}

async function checkDeadPeriod(db: Database, { items, saleDate }: SaleInput, previous?: Sale) {
  const delta = new Map<string, number>()
  const key = (item: z.infer<typeof line>) => item.supplierId + '/' + item.seafoodId
  function add(item: z.infer<typeof line>, sign: number) {
    const pair = key(item)
    delta.set(pair, (delta.get(pair) ?? 0) + sign * grams(item.deadQuantity))
  }
  if (previous?.saleDate === saleDate) previous.items.forEach(item => add(item, -1))
  items.forEach(item => add(item, 1))
  const suppliers = items.filter(item => item.deadQuantity > 0 && delta.get(key(item))! > 0)
    .map(item => item.supplierId)
  if (!suppliers.length) return
  const { rows } = await db.query(`
    SELECT statement_no, party_name FROM statements
     WHERE supplier_id = ANY($1::uuid[]) AND status <> 'CANCELLED'
       AND $2 BETWEEN start_date AND end_date
     ORDER BY array_position($1::uuid[], supplier_id) LIMIT 1`, [suppliers, saleDate])
  if (rows.length) throw new Refusal('PERIOD_CLOSED',
    periodMessage(saleDate, String(rows[0].statement_no)) +
    ` (${rows[0].party_name}). Vui lòng chọn ngày thuộc kỳ sau của xưởng.`)
}

async function saveItems(db: Database, saleId: string, { items }: SaleInput) {
  await db.query(`
    INSERT INTO sale_items(sale_id, position, supplier_id, seafood_id, sold_quantity, dead_quantity, unit_price)
    SELECT $1, position, supplier, seafood, sold, dead, price
      FROM unnest($2::uuid[], $3::uuid[], $4::numeric[], $5::numeric[], $6::bigint[])
      WITH ORDINALITY AS lines(supplier, seafood, sold, dead, price, position)`,
    [saleId, items.map(i => i.supplierId), items.map(i => i.seafoodId), items.map(i => i.soldQuantity),
      items.map(i => i.deadQuantity), items.map(i => i.unitPrice)])
  return readSale(db, saleId)
}

export function sales(db: AppDatabase) {
  const router = Router()
  router.get('/', async (req, res) => {
    const parsed = filters.safeParse(req.query)
    if (!parsed.success) return fail(res, 'INVALID_INPUT')
    res.json({ items: await readSales(db, parsed.data) })
  })
  router.get('/:id', async (req, res) => {
    const parsed = id.safeParse(req.params.id)
    if (!parsed.success) return fail(res, 'NOT_FOUND')
    res.json({ item: await readSale(db, parsed.data) })
  })
  router.post('/', async (req, res) => {
    const parsed = input.safeParse(req.body)
    if (!parsed.success) return fail(res, 'INVALID_INPUT')
    const data = parsed.data
    const item = await db.transaction(async client => {
      await lockSalesAndStatements(client)
      await checkCustomer(client, data)
      await checkDeadPeriod(client, data)
      const { rows } = await client.query(
        'INSERT INTO sales(customer_id, sale_date, note) VALUES ($1,$2,$3) RETURNING id',
        [data.customerId, data.saleDate, data.note])
      return saveItems(client, String(rows[0].id), data)
    })
    res.status(201).json({ item })
  })
  router.put('/:id', async (req, res) => {
    const saleId = id.safeParse(req.params.id)
    if (!saleId.success) return fail(res, 'NOT_FOUND')
    const item = await db.transaction(async client => {
      await lockSalesAndStatements(client)
      const previous = await readSale(client, saleId.data)
      if (previous.isLocked) throw new Refusal('SALE_LOCKED')
      const parsed = updateInput.safeParse(req.body)
      if (!parsed.success) throw new Refusal('INVALID_INPUT')
      const data = parsed.data
      if (data.updatedAt !== previous.updatedAt.toISOString()) throw new Refusal('SALE_CHANGED')
      if (previous.customerId !== data.customerId || previous.saleDate !== data.saleDate) {
        await checkCustomer(client, data)
      }
      await checkDeadPeriod(client, data, previous)
      await client.query(`UPDATE sales SET customer_id=$2, sale_date=$3, note=$4,
        updated_at=GREATEST(clock_timestamp(), updated_at + interval '1 millisecond') WHERE id=$1`,
        [previous.id, data.customerId, data.saleDate, data.note])
      await client.query('DELETE FROM sale_items WHERE sale_id=$1', [previous.id])
      return saveItems(client, previous.id, data)
    })
    res.json({ item })
  })
  router.delete('/:id', async (req, res) => {
    const parsed = id.safeParse(req.params.id)
    if (!parsed.success) return fail(res, 'NOT_FOUND')
    await db.transaction(async client => {
      await lockSalesAndStatements(client)
      const sale = await readSale(client, parsed.data)
      if (sale.isLocked) throw new Refusal('SALE_LOCKED', 'Không thể xóa phiếu đã chốt bảng kê')
      const query = version.safeParse(req.query)
      if (!query.success) throw new Refusal('INVALID_INPUT')
      if (query.data.updatedAt !== sale.updatedAt.toISOString()) throw new Refusal('SALE_CHANGED')
      await client.query('DELETE FROM sales WHERE id=$1', [sale.id])
    })
    res.sendStatus(204)
  })
  return router
}
