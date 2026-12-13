import { buildStatementLines, findDailyPrice } from '../lib/calc.ts'
import { addDays } from '../lib/format.ts'
import type {
  BackupRecord,
  Customer,
  DailyPrice,
  Db,
  Sale,
  SaleItem,
  Seafood,
  SeafoodDead,
  SeafoodDeadItem,
  Statement,
  StatementItem,
  Supplier,
} from './types.ts'

function pad3(n: number): string {
  return String(n).padStart(3, '0')
}

function pad4(n: number): string {
  return String(n).padStart(4, '0')
}

export function createSeedDb(today: string): Db {
  const createdBase = `${addDays(today, -60)}T08:00:00Z`

  const customerSeeds: Array<{ name: string; isActive: boolean }> = [
    { name: 'Nhà hàng Biển Xanh', isActive: true },
    { name: 'Chị Lan chợ Bến Thành', isActive: true },
    { name: 'Vựa Hải Sản Phước Hải', isActive: true },
    { name: 'Quán Ốc Đêm Sài Gòn', isActive: true },
    { name: 'Nhà hàng Ngọc Sương', isActive: true },
    { name: 'Anh Hùng Bình Điền', isActive: true },
    { name: 'Bếp Hải Sản Gia Đình', isActive: true },
    { name: 'Quán Cua Đất Mũi', isActive: false },
  ]

  const customers: Customer[] = customerSeeds.map((c, idx) => ({
    id: `KH${pad3(idx + 1)}`,
    name: c.name,
    isActive: c.isActive,
    createdAt: createdBase,
    updatedAt: createdBase,
  }))

  const supplierSeeds: Array<{ name: string; isActive: boolean }> = [
    { name: 'Xưởng Cà Mau', isActive: true },
    { name: 'Xưởng Năm Căn', isActive: true },
    { name: 'Xưởng Bạc Liêu', isActive: true },
    { name: 'Xưởng Cần Giờ', isActive: false },
  ]

  const suppliers: Supplier[] = supplierSeeds.map((s, idx) => ({
    id: `XU${pad3(idx + 1)}`,
    name: s.name,
    isActive: s.isActive,
    createdAt: createdBase,
    updatedAt: createdBase,
  }))

  const seafoodSeeds: Array<{
    name: string
    category: Seafood['category']
    isActive: boolean
    basePrice: number
  }> = [
    { name: 'Cua gạch', category: 'CRAB', isActive: true, basePrice: 420000 },
    { name: 'Cua đơn', category: 'CRAB', isActive: true, basePrice: 340000 },
    { name: 'Cua y', category: 'CRAB', isActive: true, basePrice: 280000 },
    { name: 'Cua thịt', category: 'CRAB', isActive: true, basePrice: 310000 },
    { name: 'Tôm', category: 'SHRIMP', isActive: true, basePrice: 260000 },
    { name: 'Tôm xấu', category: 'SHRIMP', isActive: true, basePrice: 145000 },
    { name: 'Ghẹ', category: 'OTHER', isActive: true, basePrice: 230000 },
    { name: 'Ốc hương', category: 'OTHER', isActive: false, basePrice: 380000 },
  ]

  const seafood: Seafood[] = seafoodSeeds.map((s, idx) => ({
    id: `HS${pad3(idx + 1)}`,
    name: s.name,
    category: s.category,
    isActive: s.isActive,
    createdAt: createdBase,
    updatedAt: addDays(today, -3) + 'T07:30:00Z',
  }))

  const dailyPrices: DailyPrice[] = []
  // 45 days: offset -44 .. 0
  for (let offset = -44; offset <= 0; offset++) {
    const priceDate = addDays(today, offset)
    const updatedAt = `${priceDate}T06:30:00Z`
    for (let sIdx = 0; sIdx < seafood.length; sIdx++) {
      const sf = seafood[sIdx]
      // Two active seafood (HS006, HS007) and inactive HS008 omit today's general price
      if (offset === 0 && (sf.id === 'HS006' || sf.id === 'HS007' || sf.id === 'HS008')) {
        continue
      }
      const drift = (((offset + 44) * 5 + sIdx * 11) % 7 - 3) * 5000
      const unitPrice = seafoodSeeds[sIdx].basePrice + drift
      dailyPrices.push({
        seafoodId: sf.id,
        customerId: null,
        priceDate,
        unitPrice,
        updatedAt,
      })
    }
  }

  // Customer-specific prices on several recent dates including today
  const customerSpecialOffsets = [-20, -10, -5, -2, -1, 0]
  const customerSpecialPairs: Array<{
    customerId: string
    seafoodId: string
    discount: number
  }> = [
    { customerId: 'KH001', seafoodId: 'HS001', discount: 10000 },
    { customerId: 'KH001', seafoodId: 'HS003', discount: 10000 },
    { customerId: 'KH002', seafoodId: 'HS001', discount: 15000 },
    { customerId: 'KH002', seafoodId: 'HS005', discount: 10000 },
    { customerId: 'KH003', seafoodId: 'HS002', discount: 10000 },
    { customerId: 'KH003', seafoodId: 'HS004', discount: 5000 },
  ]
  for (const offset of customerSpecialOffsets) {
    const priceDate = addDays(today, offset)
    const updatedAt = `${priceDate}T06:45:00Z`
    for (const pair of customerSpecialPairs) {
      const gen = dailyPrices.find(
        (p) =>
          p.customerId === null &&
          p.seafoodId === pair.seafoodId &&
          p.priceDate === priceDate,
      )
      if (!gen) continue
      dailyPrices.push({
        seafoodId: pair.seafoodId,
        customerId: pair.customerId,
        priceDate,
        unitPrice: gen.unitPrice - pair.discount,
        updatedAt,
      })
    }
  }

  // 42 deterministic sales across the last 45 days
  const sales: Sale[] = []
  const saleItems: SaleItem[] = []
  const qtyPool = [5, 8.5, 12.25, 15.6, 21.6, 6.75, 10.4, 18.2, 4.325, 9.8]
  const activeCustomers = customers.filter((c) => c.isActive)
  const activeSuppliers = suppliers.filter((s) => s.isActive)
  const activeSeafood = seafood.filter((s) => s.isActive)

  const totalSales = 42
  for (let i = 0; i < totalSales; i++) {
    const saleId = `PK${pad4(i + 1)}`
    // Spread monotonically from -44 to 0
    const offset = -44 + Math.floor((i * 44) / (totalSales - 1))
    const saleDate = addDays(today, offset)
    const timestamp = `${saleDate}T${String(8 + (i % 9)).padStart(2, '0')}:15:00Z`

    // Include KH008 in one early historical sale (i === 1)
    const customer =
      i === 1
        ? customers[7]
        : activeCustomers[(i * 3 + Math.floor(i / 7)) % activeCustomers.length]

    const note =
      i % 6 === 0
        ? 'Giao sáng sớm trước 7h'
        : i % 11 === 0
          ? 'Khách dặn chọn hàng chắc thịt'
          : null

    sales.push({
      id: saleId,
      customerId: customer.id,
      saleDate,
      note,
      createdAt: timestamp,
      updatedAt: timestamp,
    })

    const itemCount = 1 + ((i * 3 + 1) % 4)
    for (let j = 0; j < itemCount; j++) {
      const itemId = `${saleId}-${j + 1}`
      // Include inactive supplier XU004 and seafood HS008 in earliest history
      const supplier =
        i === 0 && j === 0
          ? suppliers[3]
          : activeSuppliers[(i + j) % activeSuppliers.length]
      const sf =
        i === 0 && j === 0
          ? seafood[7]
          : activeSeafood[(i * 2 + j * 3) % activeSeafood.length]

      const soldQuantity = qtyPool[(i + j * 3) % qtyPool.length]
      // Deterministic dead quantities on selected lines, always strictly < soldQuantity
      let deadQuantity = 0
      if ((i + j) % 4 === 1 && i < 40) {
        const candidate = [0.5, 1.2, 0.325, 1.5, 2.5, 0.8][((i + j) % 6)]
        deadQuantity = candidate < soldQuantity ? candidate : 0.25
      }

      const foundPrice = findDailyPrice(dailyPrices, {
        seafoodId: sf.id,
        customerId: customer.id,
        date: saleDate,
      })
      const baseIndex = seafood.findIndex((x) => x.id === sf.id)
      const unitPrice =
        foundPrice?.unitPrice ?? seafoodSeeds[baseIndex].basePrice

      saleItems.push({
        id: itemId,
        saleId,
        supplierId: supplier.id,
        seafoodId: sf.id,
        soldQuantity,
        deadQuantity,
        unitPrice,
        createdAt: timestamp,
        updatedAt: timestamp,
      })
    }
  }

  // Construct 7 deterministic dead seafood records from existing saleItems with deadQuantity > 0
  // Track remaining dead grams per saleItem to guarantee zero over-allocation
  const remainingGrams = new Map<string, number>()
  for (const item of saleItems) {
    if (item.deadQuantity > 0) {
      remainingGrams.set(item.id, Math.round(item.deadQuantity * 1000))
    }
  }

  const seafoodDead: SeafoodDead[] = []
  const seafoodDeadItems: SeafoodDeadItem[] = []
  const saleDateById = new Map(sales.map((s) => [s.id, s.saleDate]))

  // Helper to group eligible saleItems by supplier+seafood
  const itemsWithDead = saleItems.filter((item) => item.deadQuantity > 0)

  const addLinkedDeadRecord = (
    targets: Array<{ item: SaleItem; grams: number }>,
    recordDate: string,
    unitPrice: number,
    note: string | null,
  ) => {
    const id = `CC${pad4(seafoodDead.length + 1)}`
    const totalGrams = targets.reduce((sum, t) => sum + t.grams, 0)
    const supplierId = targets[0].item.supplierId
    const seafoodId = targets[0].item.seafoodId
    const ts = `${recordDate}T14:00:00Z`

    seafoodDead.push({
      id,
      supplierId,
      seafoodId,
      recordDate,
      deadQuantity: totalGrams / 1000,
      unitPrice,
      note,
      createdAt: ts,
      updatedAt: ts,
    })

    targets.forEach((t, idx) => {
      remainingGrams.set(
        t.item.id,
        (remainingGrams.get(t.item.id) ?? 0) - t.grams,
      )
      seafoodDeadItems.push({
        id: `${id}-${idx + 1}`,
        seafoodDeadId: id,
        saleItemId: t.item.id,
        allocatedQuantity: t.grams / 1000,
        createdAt: ts,
      })
    })
  }

  // Pick early XU001 items for CC0001 (so SUPPLIER statement on XU001 has records)
  const earlyXu001Dead = itemsWithDead.filter(
    (it) =>
      it.supplierId === 'XU001' &&
      (saleDateById.get(it.saleId) ?? '') <= addDays(today, -15),
  )
  if (earlyXu001Dead.length > 0) {
    const first = earlyXu001Dead[0]
    const samePair = earlyXu001Dead.filter(
      (it) => it.seafoodId === first.seafoodId,
    )
    const pick = samePair.slice(0, 2).map((item) => ({
      item,
      grams: remainingGrams.get(item.id) ?? 0,
    }))
    const latestSaleDate = pick.reduce((max, p) => {
      const d = saleDateById.get(p.item.saleId) ?? today
      return d > max ? d : max
    }, addDays(today, -44))
    addLinkedDeadRecord(
      pick,
      latestSaleDate,
      195000,
      'Đối soát cua chết lô giao sớm',
    )
  }

  // CC0002: another early XU001 record (different seafood if possible)
  const remainingEarlyXu001 = earlyXu001Dead.filter(
    (it) => (remainingGrams.get(it.id) ?? 0) > 0,
  )
  if (remainingEarlyXu001.length > 0) {
    const item = remainingEarlyXu001[0]
    const d = saleDateById.get(item.saleId) ?? addDays(today, -20)
    addLinkedDeadRecord(
      [{ item, grams: remainingGrams.get(item.id) ?? 0 }],
      d,
      180000,
      null,
    )
  }

  // CC0003: partial allocation on an item (allocates half of its dead grams)
  const partialCandidate = itemsWithDead.find(
    (it) => (remainingGrams.get(it.id) ?? 0) >= 500,
  )
  if (partialCandidate) {
    const avail = remainingGrams.get(partialCandidate.id) ?? 0
    const halfGrams = Math.floor(avail / 2)
    const d = saleDateById.get(partialCandidate.saleId) ?? addDays(today, -10)
    addLinkedDeadRecord(
      [{ item: partialCandidate, grams: halfGrams }],
      d,
      175000,
      'Phân bổ một phần chờ đối chiếu thêm',
    )
  }

  // CC0004 & CC0005: full allocations on items from other suppliers (XU002, XU003)
  for (const supId of ['XU002', 'XU003']) {
    const cand = itemsWithDead.find(
      (it) =>
        it.supplierId === supId &&
        (remainingGrams.get(it.id) ?? 0) > 0 &&
        it !== partialCandidate,
    )
    if (cand) {
      const d = saleDateById.get(cand.saleId) ?? addDays(today, -8)
      addLinkedDeadRecord(
        [{ item: cand, grams: remainingGrams.get(cand.id) ?? 0 }],
        d,
        185000,
        null,
      )
    }
  }

  // CC0006: manual unlinked dead record (0 seafoodDeadItems)
  const manualDate = addDays(today, -5)
  seafoodDead.push({
    id: `CC${pad4(seafoodDead.length + 1)}`,
    supplierId: 'XU002',
    seafoodId: 'HS001',
    recordDate: manualDate,
    deadQuantity: 1.75,
    unitPrice: 210000,
    note: 'Hàng chết tại kho xưởng chưa gắn phiếu khách',
    createdAt: `${manualDate}T15:00:00Z`,
    updatedAt: `${manualDate}T15:00:00Z`,
  })

  // CC0007: recent linked record from last 10 days (for XU001)
  const recentCandidate = itemsWithDead.find(
    (it) =>
      it.supplierId === 'XU001' &&
      (remainingGrams.get(it.id) ?? 0) > 0 &&
      (saleDateById.get(it.saleId) ?? '') >= addDays(today, -12) &&
      it !== partialCandidate,
  )
  if (recentCandidate) {
    const d = saleDateById.get(recentCandidate.saleId) ?? addDays(today, -3)
    addLinkedDeadRecord(
      [{ item: recentCandidate, grams: remainingGrams.get(recentCandidate.id) ?? 0 }],
      d,
      190000,
      'Xác nhận hàng chết cuối tuần',
    )
  }

  // Build statements using buildStatementLines so totals and snapshots match exactly
  const statements: Statement[] = []
  const statementItems: StatementItem[] = []

  const pushStatement = (params: {
    type: Statement['type']
    partyId: string
    startDate: string
    endDate: string
    status: Statement['status']
    closedDate: string
    settledDate: string | null
    releasedDate: string | null
  }) => {
    const draft = buildStatementLines(
      {
        sales,
        saleItems,
        seafoodDead,
        seafood,
        statements,
        statementItems,
      },
      {
        type: params.type,
        partyId: params.partyId,
        startDate: params.startDate,
        endDate: params.endDate,
      },
    )
    if (draft.lines.length === 0) return

    const stmtId = `BK${pad4(statements.length + 1)}`
    const partyName =
      params.type === 'CUSTOMER'
        ? (customers.find((c) => c.id === params.partyId)?.name ?? params.partyId)
        : (suppliers.find((s) => s.id === params.partyId)?.name ?? params.partyId)
    const closedAt = `${params.closedDate}T17:00:00Z`
    const settledAt = params.settledDate ? `${params.settledDate}T10:00:00Z` : null
    const releasedAt = params.releasedDate ? `${params.releasedDate}T18:00:00Z` : null
    const updatedAt = settledAt ?? releasedAt ?? closedAt

    statements.push({
      id: stmtId,
      type: params.type,
      customerId: params.type === 'CUSTOMER' ? params.partyId : null,
      supplierId: params.type === 'SUPPLIER' ? params.partyId : null,
      partyName,
      startDate: params.startDate,
      endDate: params.endDate,
      totalAmount: draft.total,
      status: params.status,
      closedAt,
      settledAt,
      createdAt: closedAt,
      updatedAt,
    })

    draft.lines.forEach((line, idx) => {
      statementItems.push({
        id: `${stmtId}-${idx + 1}`,
        statementId: stmtId,
        saleItemId: line.saleItemId,
        seafoodDeadId: line.seafoodDeadId,
        transactionDate: line.transactionDate,
        seafoodName: line.seafoodName,
        quantity: line.quantity,
        deadQuantity: line.deadQuantity,
        unitPrice: line.unitPrice,
        amount: line.amount,
        releasedAt,
      })
    })
  }

  // BK0001: Customer SETTLED (KH001 early period)
  pushStatement({
    type: 'CUSTOMER',
    partyId: 'KH001',
    startDate: addDays(today, -44),
    endDate: addDays(today, -24),
    status: 'SETTLED',
    closedDate: addDays(today, -23),
    settledDate: addDays(today, -21),
    releasedDate: null,
  })

  // BK0002: Customer CLOSED (KH002 mid period)
  pushStatement({
    type: 'CUSTOMER',
    partyId: 'KH002',
    startDate: addDays(today, -44),
    endDate: addDays(today, -14),
    status: 'CLOSED',
    closedDate: addDays(today, -13),
    settledDate: null,
    releasedDate: null,
  })

  // BK0003: Supplier CLOSED (XU001 early period)
  pushStatement({
    type: 'SUPPLIER',
    partyId: 'XU001',
    startDate: addDays(today, -44),
    endDate: addDays(today, -14),
    status: 'CLOSED',
    closedDate: addDays(today, -13),
    settledDate: null,
    releasedDate: null,
  })

  // BK0004: Customer CANCELLED (KH003) - items released
  pushStatement({
    type: 'CUSTOMER',
    partyId: 'KH003',
    startDate: addDays(today, -44),
    endDate: addDays(today, -14),
    status: 'CANCELLED',
    closedDate: addDays(today, -13),
    settledDate: null,
    releasedDate: addDays(today, -12),
  })

  // BK0005: Customer CLOSED (KH001 second period, leaving last 11 days OPEN)
  pushStatement({
    type: 'CUSTOMER',
    partyId: 'KH001',
    startDate: addDays(today, -23),
    endDate: addDays(today, -12),
    status: 'CLOSED',
    closedDate: addDays(today, -11),
    settledDate: null,
    releasedDate: null,
  })

  const backups: BackupRecord[] = [
    {
      id: 'SL0001',
      createdAt: `${addDays(today, -7)}T23:00:00Z`,
      kind: 'AUTO',
      sizeKb: 142,
    },
    {
      id: 'SL0002',
      createdAt: `${addDays(today, -1)}T18:30:00Z`,
      kind: 'MANUAL',
      sizeKb: 158,
    },
  ]

  return {
    customers,
    suppliers,
    seafood,
    dailyPrices,
    sales,
    saleItems,
    seafoodDead,
    seafoodDeadItems,
    statements,
    statementItems,
    backups,
  }
}
