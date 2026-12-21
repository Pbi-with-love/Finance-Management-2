import assert from 'node:assert/strict'
import { after, before, beforeEach, test } from 'node:test'
import { PGlite } from '@electric-sql/pglite'
import { btree_gist } from '@electric-sql/pglite/contrib/btree_gist'

const db = new PGlite({ extensions: { btree_gist } })
before(async () => {
  const { migrate } = await import('../backend/migrate.ts')
  await migrate({ query: (sql, params) => params ? db.query(sql, params) : db.exec(sql) }, 'backend/migrations')
})
after(() => db.close())

async function one(sql, params) {
  return (await db.query(sql, params)).rows[0]
}

function insert(table, fields) {
  const columns = Object.keys(fields)
  const slots = columns.map((_, i) => '$' + (i + 1))
  return one(`INSERT INTO ${table} (${columns}) VALUES (${slots}) RETURNING *`, Object.values(fields))
}

const refused = (promise, constraint) => assert.rejects(promise, { constraint })
const day = '2026-01-01'
const next = '2026-01-02'
const unknown = crypto.randomUUID()
let supplier, customer, seafood, sale

beforeEach(async () => {
  await db.exec('TRUNCATE suppliers, customers, seafood CASCADE')
  supplier = await insert('suppliers', { name: 'Đạt' })
  customer = await insert('customers', { name: 'Đạt' })
  seafood = await insert('seafood', { name: 'Đạt', category: 'CRAB' })
  sale = await insert('sales', { customer_id: customer.id, sale_date: day })
})

function line(fields = {}) {
  return insert('sale_items', {
    sale_id: sale.id, supplier_id: supplier.id, seafood_id: seafood.id,
    position: 1, sold_quantity: 1, unit_price: 0, ...fields
  })
}

function statement(type, fields = {}) {
  return insert('statements', {
    type, customer_id: type === 'CUSTOMER' ? customer.id : null,
    supplier_id: type === 'SUPPLIER' ? supplier.id : null,
    party_name: 'Đạt', start_date: day, end_date: day, total_amount: 0, ...fields
  })
}

function snapshot(parent, source, fields = {}) {
  return insert('statement_items', {
    statement_id: parent.id, statement_type: parent.type, sale_item_id: source.id,
    transaction_date: day, seafood_name: 'Đạt', quantity: 1, dead_quantity: 0,
    unit_price: 0, amount: 0, ...fields
  })
}

test('ERD types, nullability, defaults and lookup indexes', async () => {
  const common = 'id:uuid'
  const times = 'created_at:timestamptz updated_at:timestamptz'
  const tables = {
    suppliers: 'name:varchar(120) is_active:bool',
    customers: 'default_supplier_id:uuid? name:varchar(120) is_active:bool',
    seafood: 'name:varchar(120) category:seafood_category is_active:bool',
    daily_prices: 'seafood_id:uuid customer_id:uuid? price_date:date unit_price:int8',
    sales: 'sale_no:int8 customer_id:uuid sale_date:date note:text?',
    sale_items: 'sale_id:uuid position:int2 supplier_id:uuid seafood_id:uuid sold_quantity:numeric(12,3) dead_quantity:numeric(12,3) unit_price:int8',
    statements: 'statement_no:int8 type:statement_type customer_id:uuid? supplier_id:uuid? party_name:varchar(120) start_date:date end_date:date total_amount:int8 status:statement_status closed_at:timestamptz settled_at:timestamptz?',
    statement_items: 'statement_id:uuid statement_type:statement_type sale_item_id:uuid? transaction_date:date seafood_name:varchar(120) quantity:numeric(12,3) dead_quantity:numeric(12,3) unit_price:int8 amount:int8 released_at:timestamptz?'
  }
  for (const [table, fields] of Object.entries(tables)) {
    const { rows } = await db.query(`SELECT * FROM information_schema.columns
      WHERE table_schema = 'public' AND table_name = $1`, [table])
    const actual = rows.map(col => {
      const { column_name: name, udt_name: type, column_default: value } = col
      if (name === 'id') assert.equal(value, 'gen_random_uuid()')
      if (['created_at', 'updated_at', 'closed_at'].includes(name)) assert.equal(value, 'now()')
      if (name.endsWith('_no')) assert.equal(col.identity_generation, 'BY DEFAULT')
      if (name === 'is_active') assert.equal(value, 'true')
      const size = type === 'numeric' ? `(${col.numeric_precision},${col.numeric_scale})`
        : type === 'varchar' ? `(${col.character_maximum_length})` : ''
      return name + ':' + type + size + (col.is_nullable === 'YES' ? '?' : '')
    })
    const expected = [common, ...fields.split(' ')]
    if (table !== 'statement_items') expected.push(...times.split(' '))
    assert.deepEqual(actual.sort(), expected.sort(), table)
  }
  const { rows } = await db.query("SELECT indexdef FROM pg_indexes WHERE schemaname = 'public'")
  for (const index of ['sales USING btree (sale_date)', 'sales USING btree (customer_id, sale_date)',
    'sale_items USING btree (supplier_id)', 'statement_items USING btree (statement_id)',
    'statement_items USING btree (sale_item_id)']) {
    assert.ok(rows.some(row => row.indexdef.endsWith(index)), index)
  }
})

for (const table of ['suppliers', 'customers', 'seafood']) {
  test(table + ' names are nonblank and unique after trimming and case folding', async () => {
    const add = name => insert(table, table === 'seafood' ? { name, category: 'OTHER' } : { name })
    await add('Ấm')
    for (const name of ['đạt', ' Đạt ', 'ấm']) await refused(add(name), table + '_name_key')
    await refused(add('   '), table + '_name_check')
  })
}

test('optional default supplier must exist and cannot be deleted while referenced', async () => {
  assert.equal(customer.default_supplier_id, null)
  const add = default_supplier_id => insert('customers', { name: 'B', default_supplier_id })
  await refused(add(unknown), 'customers_default_supplier_id_fkey')
  await add(supplier.id)
  await refused(db.exec('DELETE FROM suppliers'), 'customers_default_supplier_id_fkey')
})

test('daily price is nonnegative and unique per seafood, date and optional customer', async () => {
  const price = fields => insert('daily_prices', { seafood_id: seafood.id, price_date: day, unit_price: 0, ...fields })
  await refused(price({ unit_price: -1 }), 'daily_prices_unit_price_check')
  await refused(price({ seafood_id: unknown }), 'daily_prices_seafood_id_fkey')
  await refused(price({ customer_id: unknown }), 'daily_prices_customer_id_fkey')
  for (const customer_id of [null, customer.id, (await insert('customers', { name: 'B' })).id]) {
    await price({ customer_id })
    await refused(price({ customer_id }), 'daily_prices_day_key')
  }
  await price({ price_date: next })
  await price({ seafood_id: (await insert('seafood', { name: 'B', category: 'SHRIMP' })).id })
})

test('sale numbers, line bounds, position swap and cascading delete', async () => {
  const add = fields => insert('sales', { sale_date: day, customer_id: customer.id, ...fields })
  await refused(add({ customer_id: unknown }), 'sales_customer_id_fkey')
  await refused(add({ sale_no: sale.sale_no }), 'sales_sale_no_key')
  const other = await add()
  assert.notEqual(other.sale_no, sale.sale_no)
  for (const key of ['sale_id', 'supplier_id', 'seafood_id']) {
    await refused(line({ [key]: unknown }), 'sale_items_' + key + '_fkey')
  }
  for (const [key, value] of [['position', 0], ['sold_quantity', 0], ['dead_quantity', -0.001],
    ['dead_quantity', 1.001], ['unit_price', -1]]) {
    await refused(line({ [key]: value }), 'sale_items_' + key + '_check')
  }
  const first = await line()
  assert.equal(Number(first.dead_quantity), 0)
  await refused(line(), 'sale_items_position_key')
  await line({ position: 2, dead_quantity: 1 })
  await line({ sale_id: other.id })
  await db.query('UPDATE sale_items SET position = 3 - position WHERE sale_id = $1', [sale.id])
  assert.equal((await one('SELECT position FROM sale_items WHERE id = $1', [first.id])).position, 2)
  await db.query('DELETE FROM sales WHERE id = $1', [sale.id])
  assert.deepEqual((await db.query('SELECT sale_id FROM sale_items')).rows, [{ sale_id: other.id }])
})

for (const type of ['CUSTOMER', 'SUPPLIER']) {
  test(type + ' party, settlement, period, number and inclusive overlap', async () => {
    const isCustomer = type === 'CUSTOMER'
    const key = isCustomer ? 'customer_id' : 'supplier_id'
    const wrong = isCustomer ? 'supplier_id' : 'customer_id'
    const add = fields => statement(type, fields)
    for (const fields of [{ [key]: null }, { [wrong]: isCustomer ? supplier.id : customer.id },
      { [key]: null, [wrong]: isCustomer ? supplier.id : customer.id }]) {
      await refused(add(fields), 'statements_party_check')
    }
    await refused(add({ [key]: unknown }), 'statements_' + key + '_fkey')
    await refused(add({ start_date: next }), 'statements_period_check')
    await refused(add({ total_amount: -1 }), 'statements_total_amount_check')
    await refused(add({ status: 'SETTLED' }), 'statements_settled_at_check')
    await refused(add({ settled_at: day }), 'statements_settled_at_check')
    const first = await add({ end_date: next })
    assert.equal(first.status, 'CLOSED')
    await refused(add({ start_date: next, end_date: '2026-01-03' }), 'statements_no_overlap')
    const adjacent = { start_date: '2026-01-03', end_date: '2026-01-03' }
    await refused(add({ ...adjacent, statement_no: first.statement_no }), 'statements_statement_no_key')
    const second = await add({ ...adjacent, status: 'SETTLED', settled_at: next })
    assert.notEqual(first.statement_no, second.statement_no)
    await refused(add(adjacent), 'statements_no_overlap')
    const other = await insert(isCustomer ? 'customers' : 'suppliers', { name: 'B' })
    await add({ [key]: other.id, end_date: next })
    await db.query("UPDATE statements SET status = 'CANCELLED' WHERE id = $1", [first.id])
    await add({ end_date: next })
  })
}

test('snapshot constraints and active uniqueness per source and type', async () => {
  const source = await line()
  const a = await statement('CUSTOMER')
  const b = await statement('CUSTOMER', { start_date: next, end_date: next })
  const s = await statement('SUPPLIER')
  await refused(snapshot(a, source, { statement_type: 'SUPPLIER' }), 'statement_items_statement_fkey')
  await refused(snapshot(a, source, { sale_item_id: unknown }), 'statement_items_sale_item_id_fkey')
  for (const [key, value] of [['quantity', 0], ['dead_quantity', -1], ['dead_quantity', 2],
    ['unit_price', -1], ['amount', -1]]) {
    await refused(snapshot(a, source, { [key]: value }), 'statement_items_' + key + '_check')
  }
  await refused(snapshot(s, source, { dead_quantity: 1 }), 'statement_items_supplier_dead_check')
  await snapshot(s, source)
  await snapshot(a, source, { dead_quantity: 1 })
  await refused(snapshot(b, source), 'statement_items_active_key')
  await db.query('UPDATE statement_items SET released_at = now() WHERE statement_id = $1', [a.id])
  await snapshot(b, source)
})

test('sale delete is atomic while active and preserves released snapshots', async () => {
  const source = await line()
  await line({ position: 2 })
  const parent = await statement('CUSTOMER')
  const original = await snapshot(parent, source, { amount: 50, unit_price: 50 })
  await refused(db.exec('DELETE FROM sales'), 'statement_items_source_check')
  assert.deepEqual(await one('SELECT * FROM sales'), sale)
  assert.equal((await db.query('SELECT * FROM sale_items')).rows.length, 2)
  assert.deepEqual(await one('SELECT * FROM statement_items'), original)
  await db.exec("UPDATE statements SET status = 'CANCELLED'; UPDATE statement_items SET released_at = now()")
  const released = await one('SELECT * FROM statement_items')
  await db.exec('DELETE FROM sales')
  assert.equal(await one('SELECT * FROM sale_items'), undefined)
  assert.deepEqual(await one('SELECT * FROM statement_items'), { ...released, sale_item_id: null })
})
