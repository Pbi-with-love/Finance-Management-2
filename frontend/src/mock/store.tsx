import {
  createContext,
  useContext,
  useRef,
  useState,
  type ReactNode,
} from 'react'
import { useLocation } from 'react-router'
import {
  activeStatementFor,
  allocatedQuantity,
  buildStatementLines,
} from '../lib/calc.ts'
import { todayBusinessDate } from '../lib/format.ts'
import { createSeedDb } from './data.ts'
import type {
  BackupRecord,
  Customer,
  DailyPrice,
  Db,
  Sale,
  SaleItem,
  Seafood,
  SeafoodCategory,
  SeafoodDead,
  SeafoodDeadItem,
  Statement,
  StatementItem,
  StatementType,
  Supplier,
} from './types.ts'

export type DemoState = 'ready' | 'loading' | 'empty' | 'error'

export interface SaleInput {
  customerId: string
  saleDate: string
  note: string | null
  items: {
    supplierId: string
    seafoodId: string
    soldQuantity: number
    deadQuantity: number
    unitPrice: number
  }[]
}

export interface SeafoodDeadInput {
  supplierId: string
  seafoodId: string
  recordDate: string
  deadQuantity: number
  unitPrice: number
  note: string | null
  allocations: { saleItemId: string; allocatedQuantity: number }[]
}

export interface DailyPriceInput {
  seafoodId: string
  customerId: string | null
  priceDate: string
  unitPrice: number
}

export interface ImportSummary {
  added: Record<keyof Db, number>
  skipped: Record<keyof Db, number>
}

export interface StoreValue extends Db {
  addCustomer: (name: string) => Customer
  updateCustomer: (id: string, input: { name: string }) => Customer
  setCustomerActive: (id: string, active: boolean) => Customer
  addSupplier: (name: string) => Supplier
  updateSupplier: (id: string, input: { name: string }) => Supplier
  setSupplierActive: (id: string, active: boolean) => Supplier
  addSeafood: (input: { name: string; category: SeafoodCategory }) => Seafood
  updateSeafood: (
    id: string,
    input: { name: string; category: SeafoodCategory },
  ) => Seafood
  setSeafoodActive: (id: string, active: boolean) => Seafood
  saveDailyPrices: (entries: DailyPriceInput[]) => void
  removeDailyPrice: (
    seafoodId: string,
    customerId: string | null,
    priceDate: string,
  ) => void
  createSale: (input: SaleInput) => Sale
  updateSale: (id: string, input: SaleInput) => Sale
  deleteSale: (id: string) => void
  createSeafoodDead: (input: SeafoodDeadInput) => SeafoodDead
  deleteSeafoodDead: (id: string) => void
  closeStatement: (input: {
    type: StatementType
    partyId: string
    startDate: string
    endDate: string
  }) => Statement
  settleStatement: (id: string) => void
  cancelStatement: (id: string) => void
  createBackup: () => BackupRecord
  exportData: () => Db
  importData: (data: Partial<Db>) => ImportSummary
  restoreData: (data: Db) => void
}

const StoreContext = createContext<StoreValue | null>(null)

function nextSequentialId(
  records: ReadonlyArray<{ id: string }>,
  prefix: string,
  digits: number,
): string {
  let max = 0
  const pattern = new RegExp(`^${prefix}(\\d+)$`)
  for (const r of records) {
    const m = pattern.exec(r.id)
    if (m) {
      const n = Number(m[1])
      if (n > max) max = n
    }
  }
  return `${prefix}${String(max + 1).padStart(digits, '0')}`
}

function normalizeName(name: string): string {
  return name.trim().toLowerCase()
}

function cloneDb(db: Db): Db {
  return structuredClone(db)
}

function validateSaleInput(input: SaleInput, db: Db): void {
  if (!input.customerId || !db.customers.some((c) => c.id === input.customerId)) {
    throw new Error('Vui lòng chọn khách hàng hợp lệ')
  }
  if (!input.saleDate) {
    throw new Error('Vui lòng chọn ngày bán')
  }
  if (!input.items || input.items.length === 0) {
    throw new Error('Phiếu phải có ít nhất 1 dòng hải sản')
  }
  for (const item of input.items) {
    if (!item.supplierId || !db.suppliers.some((s) => s.id === item.supplierId)) {
      throw new Error('Vui lòng chọn xưởng hợp lệ cho tất cả các dòng')
    }
    if (!item.seafoodId || !db.seafood.some((s) => s.id === item.seafoodId)) {
      throw new Error('Vui lòng chọn hải sản hợp lệ cho tất cả các dòng')
    }
    if (!Number.isFinite(item.soldQuantity) || item.soldQuantity <= 0) {
      throw new Error('Số lượng bán phải lớn hơn 0')
    }
    if (!Number.isFinite(item.deadQuantity) || item.deadQuantity < 0) {
      throw new Error('Số lượng chết không được âm')
    }
    if (
      Math.round(item.deadQuantity * 1000) >
      Math.round(item.soldQuantity * 1000)
    ) {
      throw new Error('Số lượng chết không được vượt quá số lượng bán')
    }
    if (!Number.isFinite(item.unitPrice) || item.unitPrice < 0) {
      throw new Error('Đơn giá không được âm')
    }
  }
}

export function StoreProvider({ children }: { children: ReactNode }) {
  const [db, setDb] = useState<Db>(() => createSeedDb(todayBusinessDate()))
  const dbRef = useRef<Db>(db)

  const commitDb = (next: Db) => {
    dbRef.current = next
    setDb(next)
  }

  const addCustomer = (name: string): Customer => {
    const trimmed = name.trim()
    if (!trimmed) throw new Error('Tên khách hàng không được để trống')
    const cur = dbRef.current
    const norm = normalizeName(trimmed)
    if (cur.customers.some((c) => normalizeName(c.name) === norm)) {
      throw new Error('Tên đã tồn tại')
    }
    const now = new Date().toISOString()
    const created: Customer = {
      id: nextSequentialId(cur.customers, 'KH', 3),
      name: trimmed,
      isActive: true,
      createdAt: now,
      updatedAt: now,
    }
    commitDb({ ...cur, customers: [...cur.customers, created] })
    return created
  }

  const updateCustomer = (id: string, input: { name: string }): Customer => {
    const trimmed = input.name.trim()
    if (!trimmed) throw new Error('Tên khách hàng không được để trống')
    const cur = dbRef.current
    const existing = cur.customers.find((c) => c.id === id)
    if (!existing) throw new Error('Không tìm thấy khách hàng')
    const norm = normalizeName(trimmed)
    if (
      cur.customers.some(
        (c) => c.id !== id && normalizeName(c.name) === norm,
      )
    ) {
      throw new Error('Tên đã tồn tại')
    }
    const updated: Customer = {
      ...existing,
      name: trimmed,
      updatedAt: new Date().toISOString(),
    }
    commitDb({
      ...cur,
      customers: cur.customers.map((c) => (c.id === id ? updated : c)),
    })
    return updated
  }

  const setCustomerActive = (id: string, active: boolean): Customer => {
    const cur = dbRef.current
    const existing = cur.customers.find((c) => c.id === id)
    if (!existing) throw new Error('Không tìm thấy khách hàng')
    const updated: Customer = {
      ...existing,
      isActive: active,
      updatedAt: new Date().toISOString(),
    }
    commitDb({
      ...cur,
      customers: cur.customers.map((c) => (c.id === id ? updated : c)),
    })
    return updated
  }

  const addSupplier = (name: string): Supplier => {
    const trimmed = name.trim()
    if (!trimmed) throw new Error('Tên xưởng không được để trống')
    const cur = dbRef.current
    const norm = normalizeName(trimmed)
    if (cur.suppliers.some((s) => normalizeName(s.name) === norm)) {
      throw new Error('Tên đã tồn tại')
    }
    const now = new Date().toISOString()
    const created: Supplier = {
      id: nextSequentialId(cur.suppliers, 'XU', 3),
      name: trimmed,
      isActive: true,
      createdAt: now,
      updatedAt: now,
    }
    commitDb({ ...cur, suppliers: [...cur.suppliers, created] })
    return created
  }

  const updateSupplier = (id: string, input: { name: string }): Supplier => {
    const trimmed = input.name.trim()
    if (!trimmed) throw new Error('Tên xưởng không được để trống')
    const cur = dbRef.current
    const existing = cur.suppliers.find((s) => s.id === id)
    if (!existing) throw new Error('Không tìm thấy xưởng')
    const norm = normalizeName(trimmed)
    if (
      cur.suppliers.some(
        (s) => s.id !== id && normalizeName(s.name) === norm,
      )
    ) {
      throw new Error('Tên đã tồn tại')
    }
    const updated: Supplier = {
      ...existing,
      name: trimmed,
      updatedAt: new Date().toISOString(),
    }
    commitDb({
      ...cur,
      suppliers: cur.suppliers.map((s) => (s.id === id ? updated : s)),
    })
    return updated
  }

  const setSupplierActive = (id: string, active: boolean): Supplier => {
    const cur = dbRef.current
    const existing = cur.suppliers.find((s) => s.id === id)
    if (!existing) throw new Error('Không tìm thấy xưởng')
    const updated: Supplier = {
      ...existing,
      isActive: active,
      updatedAt: new Date().toISOString(),
    }
    commitDb({
      ...cur,
      suppliers: cur.suppliers.map((s) => (s.id === id ? updated : s)),
    })
    return updated
  }

  const addSeafood = (input: {
    name: string
    category: SeafoodCategory
  }): Seafood => {
    const trimmed = input.name.trim()
    if (!trimmed) throw new Error('Tên hải sản không được để trống')
    const cur = dbRef.current
    const norm = normalizeName(trimmed)
    if (cur.seafood.some((s) => normalizeName(s.name) === norm)) {
      throw new Error('Tên đã tồn tại')
    }
    const now = new Date().toISOString()
    const created: Seafood = {
      id: nextSequentialId(cur.seafood, 'HS', 3),
      name: trimmed,
      category: input.category,
      isActive: true,
      createdAt: now,
      updatedAt: now,
    }
    commitDb({ ...cur, seafood: [...cur.seafood, created] })
    return created
  }

  const updateSeafood = (
    id: string,
    input: { name: string; category: SeafoodCategory },
  ): Seafood => {
    const trimmed = input.name.trim()
    if (!trimmed) throw new Error('Tên hải sản không được để trống')
    const cur = dbRef.current
    const existing = cur.seafood.find((s) => s.id === id)
    if (!existing) throw new Error('Không tìm thấy hải sản')
    const norm = normalizeName(trimmed)
    if (
      cur.seafood.some((s) => s.id !== id && normalizeName(s.name) === norm)
    ) {
      throw new Error('Tên đã tồn tại')
    }
    const updated: Seafood = {
      ...existing,
      name: trimmed,
      category: input.category,
      updatedAt: new Date().toISOString(),
    }
    commitDb({
      ...cur,
      seafood: cur.seafood.map((s) => (s.id === id ? updated : s)),
    })
    return updated
  }

  const setSeafoodActive = (id: string, active: boolean): Seafood => {
    const cur = dbRef.current
    const existing = cur.seafood.find((s) => s.id === id)
    if (!existing) throw new Error('Không tìm thấy hải sản')
    const updated: Seafood = {
      ...existing,
      isActive: active,
      updatedAt: new Date().toISOString(),
    }
    commitDb({
      ...cur,
      seafood: cur.seafood.map((s) => (s.id === id ? updated : s)),
    })
    return updated
  }

  const saveDailyPrices = (entries: DailyPriceInput[]) => {
    for (const entry of entries) {
      if (!Number.isFinite(entry.unitPrice) || entry.unitPrice < 0) {
        throw new Error('Đơn giá không được âm')
      }
    }
    const cur = dbRef.current
    const now = new Date().toISOString()
    const nextPrices = [...cur.dailyPrices]

    for (const entry of entries) {
      const idx = nextPrices.findIndex(
        (p) =>
          p.seafoodId === entry.seafoodId &&
          p.customerId === entry.customerId &&
          p.priceDate === entry.priceDate,
      )
      const record: DailyPrice = {
        seafoodId: entry.seafoodId,
        customerId: entry.customerId,
        priceDate: entry.priceDate,
        unitPrice: Math.round(entry.unitPrice),
        updatedAt: now,
      }
      if (idx >= 0) {
        nextPrices[idx] = record
      } else {
        nextPrices.push(record)
      }
    }

    commitDb({ ...cur, dailyPrices: nextPrices })
  }

  const removeDailyPrice = (
    seafoodId: string,
    customerId: string | null,
    priceDate: string,
  ) => {
    const cur = dbRef.current
    const nextPrices = cur.dailyPrices.filter(
      (p) =>
        !(
          p.seafoodId === seafoodId &&
          p.customerId === customerId &&
          p.priceDate === priceDate
        ),
    )
    commitDb({ ...cur, dailyPrices: nextPrices })
  }

  const createSale = (input: SaleInput): Sale => {
    const cur = dbRef.current
    validateSaleInput(input, cur)
    const now = new Date().toISOString()
    const saleId = nextSequentialId(cur.sales, 'PK', 4)

    const sale: Sale = {
      id: saleId,
      customerId: input.customerId,
      saleDate: input.saleDate,
      note: input.note?.trim() ? input.note.trim() : null,
      createdAt: now,
      updatedAt: now,
    }

    const newItems: SaleItem[] = input.items.map((item, idx) => ({
      id: `${saleId}-${idx + 1}`,
      saleId,
      supplierId: item.supplierId,
      seafoodId: item.seafoodId,
      soldQuantity: item.soldQuantity,
      deadQuantity: item.deadQuantity,
      unitPrice: Math.round(item.unitPrice),
      createdAt: now,
      updatedAt: now,
    }))

    commitDb({
      ...cur,
      sales: [...cur.sales, sale],
      saleItems: [...cur.saleItems, ...newItems],
    })
    return sale
  }

  const updateSale = (id: string, input: SaleInput): Sale => {
    const cur = dbRef.current
    const existing = cur.sales.find((s) => s.id === id)
    if (!existing) throw new Error('Không tìm thấy phiếu khách')

    const existingItems = cur.saleItems.filter((i) => i.saleId === id)
    for (const item of existingItems) {
      if (cur.seafoodDeadItems.some((d) => d.saleItemId === item.id)) {
        throw new Error('Không thể sửa phiếu đã có hàng chết được phân bổ')
      }
      if (activeStatementFor(cur, { saleItemId: item.id }) !== null) {
        throw new Error('Không thể sửa phiếu đã chốt bảng kê')
      }
    }

    validateSaleInput(input, cur)
    const now = new Date().toISOString()

    const updatedSale: Sale = {
      ...existing,
      customerId: input.customerId,
      saleDate: input.saleDate,
      note: input.note?.trim() ? input.note.trim() : null,
      updatedAt: now,
    }

    const newItems: SaleItem[] = input.items.map((item, idx) => ({
      id: `${id}-${idx + 1}`,
      saleId: id,
      supplierId: item.supplierId,
      seafoodId: item.seafoodId,
      soldQuantity: item.soldQuantity,
      deadQuantity: item.deadQuantity,
      unitPrice: Math.round(item.unitPrice),
      createdAt: existing.createdAt,
      updatedAt: now,
    }))

    commitDb({
      ...cur,
      sales: cur.sales.map((s) => (s.id === id ? updatedSale : s)),
      saleItems: [
        ...cur.saleItems.filter((i) => i.saleId !== id),
        ...newItems,
      ],
    })
    return updatedSale
  }

  const deleteSale = (id: string): void => {
    const cur = dbRef.current
    const existing = cur.sales.find((s) => s.id === id)
    if (!existing) throw new Error('Không tìm thấy phiếu khách')

    const existingItems = cur.saleItems.filter((i) => i.saleId === id)
    for (const item of existingItems) {
      if (cur.seafoodDeadItems.some((d) => d.saleItemId === item.id)) {
        throw new Error('Không thể xóa phiếu đã có hàng chết được phân bổ')
      }
      if (activeStatementFor(cur, { saleItemId: item.id }) !== null) {
        throw new Error('Không thể xóa phiếu đã chốt bảng kê')
      }
    }

    commitDb({
      ...cur,
      sales: cur.sales.filter((s) => s.id !== id),
      saleItems: cur.saleItems.filter((i) => i.saleId !== id),
    })
  }

  const createSeafoodDead = (input: SeafoodDeadInput): SeafoodDead => {
    const cur = dbRef.current
    if (!input.supplierId || !cur.suppliers.some((s) => s.id === input.supplierId)) {
      throw new Error('Vui lòng chọn xưởng hợp lệ')
    }
    if (!input.seafoodId || !cur.seafood.some((s) => s.id === input.seafoodId)) {
      throw new Error('Vui lòng chọn loại hải sản hợp lệ')
    }
    if (!input.recordDate) {
      throw new Error('Vui lòng chọn ngày ghi nhận')
    }
    if (!Number.isFinite(input.deadQuantity) || input.deadQuantity <= 0) {
      throw new Error('Số lượng cua chết phải lớn hơn 0')
    }
    if (!Number.isFinite(input.unitPrice) || input.unitPrice < 0) {
      throw new Error('Đơn giá đối soát không được âm')
    }

    if (input.allocations.length > 0) {
      const seenSaleItems = new Set<string>()
      let totalAllocGrams = 0

      for (const alloc of input.allocations) {
        if (seenSaleItems.has(alloc.saleItemId)) {
          throw new Error('Không thể phân bổ trùng một dòng phiếu khách')
        }
        seenSaleItems.add(alloc.saleItemId)

        if (!Number.isFinite(alloc.allocatedQuantity) || alloc.allocatedQuantity <= 0) {
          throw new Error('Số lượng phân bổ phải lớn hơn 0')
        }

        const saleItem = cur.saleItems.find((i) => i.id === alloc.saleItemId)
        if (!saleItem) {
          throw new Error('Không tìm thấy dòng phiếu khách được chọn')
        }
        if (
          saleItem.supplierId !== input.supplierId ||
          saleItem.seafoodId !== input.seafoodId
        ) {
          throw new Error('Dòng phiếu khách không khớp xưởng hoặc loại hải sản')
        }

        const alreadyAllocated = allocatedQuantity(
          saleItem.id,
          cur.seafoodDeadItems,
        )
        const remainingGrams =
          Math.round(saleItem.deadQuantity * 1000) -
          Math.round(alreadyAllocated * 1000)
        const allocGrams = Math.round(alloc.allocatedQuantity * 1000)

        if (allocGrams > remainingGrams) {
          throw new Error('Số lượng phân bổ vượt quá hàng chết còn lại')
        }
        totalAllocGrams += allocGrams
      }

      if (totalAllocGrams !== Math.round(input.deadQuantity * 1000)) {
        throw new Error('Tổng số lượng phân bổ phải bằng số lượng cua chết')
      }
    }

    const now = new Date().toISOString()
    const deadId = nextSequentialId(cur.seafoodDead, 'CC', 4)

    const record: SeafoodDead = {
      id: deadId,
      supplierId: input.supplierId,
      seafoodId: input.seafoodId,
      recordDate: input.recordDate,
      deadQuantity: input.deadQuantity,
      unitPrice: Math.round(input.unitPrice),
      note: input.note?.trim() ? input.note.trim() : null,
      createdAt: now,
      updatedAt: now,
    }

    const deadItems: SeafoodDeadItem[] = input.allocations.map((alloc, idx) => ({
      id: `${deadId}-${idx + 1}`,
      seafoodDeadId: deadId,
      saleItemId: alloc.saleItemId,
      allocatedQuantity: alloc.allocatedQuantity,
      createdAt: now,
    }))

    commitDb({
      ...cur,
      seafoodDead: [...cur.seafoodDead, record],
      seafoodDeadItems: [...cur.seafoodDeadItems, ...deadItems],
    })
    return record
  }

  const deleteSeafoodDead = (id: string): void => {
    const cur = dbRef.current
    const existing = cur.seafoodDead.find((d) => d.id === id)
    if (!existing) throw new Error('Không tìm thấy phiếu cua chết')

    if (activeStatementFor(cur, { seafoodDeadId: id }) !== null) {
      throw new Error('Không thể xóa phiếu cua chết đã chốt bảng kê')
    }

    commitDb({
      ...cur,
      seafoodDead: cur.seafoodDead.filter((d) => d.id !== id),
      seafoodDeadItems: cur.seafoodDeadItems.filter(
        (i) => i.seafoodDeadId !== id,
      ),
    })
  }

  const closeStatement = (input: {
    type: StatementType
    partyId: string
    startDate: string
    endDate: string
  }): Statement => {
    const cur = dbRef.current
    if (!input.partyId) {
      throw new Error('Vui lòng chọn đối tác')
    }
    if (!input.startDate || !input.endDate || input.startDate > input.endDate) {
      throw new Error('Khoảng ngày bảng kê không hợp lệ')
    }

    const partyName =
      input.type === 'CUSTOMER'
        ? cur.customers.find((c) => c.id === input.partyId)?.name
        : cur.suppliers.find((s) => s.id === input.partyId)?.name

    if (!partyName) {
      throw new Error('Không tìm thấy đối tác')
    }

    const draft = buildStatementLines(cur, input)
    if (draft.lines.length === 0) {
      throw new Error(
        'Không có giao dịch chưa chốt trong khoảng thời gian đã chọn',
      )
    }

    const now = new Date().toISOString()
    const statementId = nextSequentialId(cur.statements, 'BK', 4)

    const statement: Statement = {
      id: statementId,
      type: input.type,
      customerId: input.type === 'CUSTOMER' ? input.partyId : null,
      supplierId: input.type === 'SUPPLIER' ? input.partyId : null,
      partyName,
      startDate: input.startDate,
      endDate: input.endDate,
      totalAmount: draft.total,
      status: 'CLOSED',
      closedAt: now,
      settledAt: null,
      createdAt: now,
      updatedAt: now,
    }

    const newItems: StatementItem[] = draft.lines.map((line, idx) => ({
      id: `${statementId}-${idx + 1}`,
      statementId,
      saleItemId: line.saleItemId,
      seafoodDeadId: line.seafoodDeadId,
      transactionDate: line.transactionDate,
      seafoodName: line.seafoodName,
      quantity: line.quantity,
      deadQuantity: line.deadQuantity,
      unitPrice: line.unitPrice,
      amount: line.amount,
      releasedAt: null,
    }))

    commitDb({
      ...cur,
      statements: [...cur.statements, statement],
      statementItems: [...cur.statementItems, ...newItems],
    })
    return statement
  }

  const settleStatement = (id: string): void => {
    const cur = dbRef.current
    const existing = cur.statements.find((s) => s.id === id)
    if (!existing) throw new Error('Không tìm thấy bảng kê')
    if (existing.status !== 'CLOSED') {
      throw new Error('Chỉ có thể thanh toán bảng kê đang ở trạng thái Đã chốt')
    }
    const now = new Date().toISOString()
    const updated: Statement = {
      ...existing,
      status: 'SETTLED',
      settledAt: now,
      updatedAt: now,
    }
    commitDb({
      ...cur,
      statements: cur.statements.map((s) => (s.id === id ? updated : s)),
    })
  }

  const cancelStatement = (id: string): void => {
    const cur = dbRef.current
    const existing = cur.statements.find((s) => s.id === id)
    if (!existing) throw new Error('Không tìm thấy bảng kê')
    if (existing.status !== 'CLOSED') {
      throw new Error('Chỉ có thể hủy chốt bảng kê đang ở trạng thái Đã chốt')
    }
    const now = new Date().toISOString()
    const updated: Statement = {
      ...existing,
      status: 'CANCELLED',
      updatedAt: now,
    }
    commitDb({
      ...cur,
      statements: cur.statements.map((s) => (s.id === id ? updated : s)),
      statementItems: cur.statementItems.map((item) =>
        item.statementId === id ? { ...item, releasedAt: now } : item,
      ),
    })
  }

  const createBackup = (): BackupRecord => {
    const cur = dbRef.current
    const now = new Date().toISOString()
    const payloadBytes = JSON.stringify(cur).length
    const record: BackupRecord = {
      id: nextSequentialId(cur.backups, 'SL', 4),
      createdAt: now,
      kind: 'MANUAL',
      sizeKb: Math.max(1, Math.round(payloadBytes / 1024)),
    }
    commitDb({ ...cur, backups: [...cur.backups, record] })
    return record
  }

  const exportData = (): Db => {
    return cloneDb(dbRef.current)
  }

  const importData = (data: Partial<Db>): ImportSummary => {
    const cur = dbRef.current
    const next = cloneDb(cur)

    const added: Record<keyof Db, number> = {
      customers: 0,
      suppliers: 0,
      seafood: 0,
      dailyPrices: 0,
      sales: 0,
      saleItems: 0,
      seafoodDead: 0,
      seafoodDeadItems: 0,
      statements: 0,
      statementItems: 0,
      backups: 0,
    }
    const skipped: Record<keyof Db, number> = {
      customers: 0,
      suppliers: 0,
      seafood: 0,
      dailyPrices: 0,
      sales: 0,
      saleItems: 0,
      seafoodDead: 0,
      seafoodDeadItems: 0,
      statements: 0,
      statementItems: 0,
      backups: 0,
    }

    const mergeById = <K extends Exclude<keyof Db, 'dailyPrices'>>(key: K) => {
      const incoming = data[key]
      if (!Array.isArray(incoming)) return
      const existingIds = new Set(
        (next[key] as Array<{ id: string }>).map((item) => item.id),
      )
      for (const item of incoming as Array<{ id: string }>) {
        if (!item || typeof item.id !== 'string') continue
        if (existingIds.has(item.id)) {
          skipped[key]++
        } else {
          existingIds.add(item.id)
          ;(next[key] as Array<{ id: string }>).push(structuredClone(item))
          added[key]++
        }
      }
    }

    mergeById('customers')
    mergeById('suppliers')
    mergeById('seafood')
    mergeById('sales')
    mergeById('saleItems')
    mergeById('seafoodDead')
    mergeById('seafoodDeadItems')
    mergeById('statements')
    mergeById('statementItems')
    mergeById('backups')

    if (Array.isArray(data.dailyPrices)) {
      const priceKey = (p: DailyPrice) =>
        `${p.seafoodId}\0${p.customerId ?? ''}\0${p.priceDate}`
      const existingKeys = new Set(next.dailyPrices.map(priceKey))
      for (const p of data.dailyPrices) {
        if (!p || typeof p.seafoodId !== 'string' || typeof p.priceDate !== 'string') {
          continue
        }
        const k = priceKey(p)
        if (existingKeys.has(k)) {
          skipped.dailyPrices++
        } else {
          existingKeys.add(k)
          next.dailyPrices.push(structuredClone(p))
          added.dailyPrices++
        }
      }
    }

    commitDb(next)
    return { added, skipped }
  }

  const restoreData = (data: Db): void => {
    commitDb(cloneDb(data))
  }

  const value: StoreValue = {
    ...db,
    addCustomer,
    updateCustomer,
    setCustomerActive,
    addSupplier,
    updateSupplier,
    setSupplierActive,
    addSeafood,
    updateSeafood,
    setSeafoodActive,
    saveDailyPrices,
    removeDailyPrice,
    createSale,
    updateSale,
    deleteSale,
    createSeafoodDead,
    deleteSeafoodDead,
    closeStatement,
    settleStatement,
    cancelStatement,
    createBackup,
    exportData,
    importData,
    restoreData,
  }

  return <StoreContext.Provider value={value}>{children}</StoreContext.Provider>
}

export function useStore(): StoreValue {
  const ctx = useContext(StoreContext)
  if (!ctx) {
    throw new Error('useStore must be used within a <StoreProvider>')
  }
  return ctx
}

export function useDemoState(): DemoState {
  const { search } = useLocation()
  const raw = new URLSearchParams(search).get('demo')
  if (raw === 'loading' || raw === 'empty' || raw === 'error') {
    return raw
  }
  return 'ready'
}
