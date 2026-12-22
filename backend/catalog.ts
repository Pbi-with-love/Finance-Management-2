import { Router } from 'express'
import { z } from 'zod'
import type { Database } from './auth.ts'
import { fail, id } from './shared.ts'

const name = z.string().regex(/^[^\p{Cc}]*$/u).normalize('NFC').trim().min(1)
  .refine(value => [...value].length <= 120)
const schemas = {
  suppliers: z.strictObject({ name }),
  customers: z.strictObject({ name, defaultSupplierId: id.nullable().optional() }),
  seafood: z.strictObject({ name, category: z.enum(['CRAB', 'SHRIMP', 'OTHER']) }),
}
const columns = {
  name: 'name', category: 'category', defaultSupplierId: 'default_supplier_id', isActive: 'is_active',
}

function fields(data: Record<string, unknown>) {
  return Object.entries(columns).filter(([key]) => Object.hasOwn(data, key))
    .map(([key, column]) => ({ column, value: data[key] }))
}

export function catalog(db: Database, table: keyof typeof schemas) {
  const router = Router()
  const create = schemas[table]
  const update = create.partial().extend({ isActive: z.boolean().optional() })
  const select = `id, name, is_active AS "isActive", created_at AS "createdAt", updated_at AS "updatedAt"`
    + (table === 'customers' ? ', default_supplier_id AS "defaultSupplierId"' : '')
    + (table === 'seafood' ? ', category' : '')

  router.get('/', async (_req, res) => {
    const { rows } = await db.query(`SELECT ${select} FROM ${table} ORDER BY created_at, id`)
    res.json({ items: rows })
  })

  router.post('/', async (req, res) => {
    const parsed = create.safeParse(req.body)
    if (!parsed.success) return fail(res, 'INVALID_INPUT')
    const values = fields(parsed.data)
    const { rows } = await db.query(`
      INSERT INTO ${table} (${values.map(field => field.column).join(', ')})
      VALUES (${values.map((_, i) => '$' + (i + 1)).join(', ')})
      RETURNING ${select}`, values.map(field => field.value))
    res.status(201).json({ item: rows[0] })
  })

  router.patch('/:id', async (req, res) => {
    const target = id.safeParse(req.params.id)
    if (!target.success) return fail(res, 'NOT_FOUND')
    const parsed = update.safeParse(req.body)
    if (!parsed.success) return fail(res, 'INVALID_INPUT')
    const values = fields(parsed.data)
    if (!values.length) return fail(res, 'INVALID_INPUT')
    const assignments = values.map(({ column }, i) => `${column} = $${i + 2}`)
    const { rows } = await db.query(`
      UPDATE ${table} SET ${assignments.join(', ')}, updated_at = now()
      WHERE id = $1 RETURNING ${select}`, [target.data, ...values.map(field => field.value)])
    if (!rows.length) return fail(res, 'NOT_FOUND')
    res.json({ item: rows[0] })
  })
  return router
}
