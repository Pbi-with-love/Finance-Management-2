export type SeafoodCategory = 'CRAB' | 'SHRIMP' | 'OTHER'

export type StatementType = 'CUSTOMER' | 'SUPPLIER'
export type StatementStatus = 'CLOSED' | 'SETTLED' | 'CANCELLED'

export type AllocationState = 'NONE' | 'UNRECORDED' | 'PARTIAL' | 'FULL'
export type SettlementState = 'OPEN' | 'CLOSED' | 'SETTLED'
export type PriceSource = 'CUSTOMER' | 'GENERAL' | 'MANUAL'
export type BackupKind = 'MANUAL' | 'AUTO'

export interface Customer {
  id: string
  name: string
  isActive: boolean
  createdAt: string
  updatedAt: string
}

export interface Supplier {
  id: string
  name: string
  isActive: boolean
  createdAt: string
  updatedAt: string
}

export interface Seafood {
  id: string
  name: string
  category: SeafoodCategory
  isActive: boolean
  createdAt: string
  updatedAt: string
}

export interface DailyPrice {
  seafoodId: string
  customerId: string | null
  priceDate: string
  unitPrice: number
  updatedAt: string
}

export interface Sale {
  id: string
  customerId: string
  saleDate: string
  note: string | null
  createdAt: string
  updatedAt: string
}

export interface SaleItem {
  id: string
  saleId: string
  supplierId: string
  seafoodId: string
  soldQuantity: number
  deadQuantity: number
  unitPrice: number
  createdAt: string
  updatedAt: string
}

export interface SeafoodDead {
  id: string
  supplierId: string
  seafoodId: string
  recordDate: string
  deadQuantity: number
  unitPrice: number
  note: string | null
  createdAt: string
  updatedAt: string
}

export interface SeafoodDeadItem {
  id: string
  seafoodDeadId: string
  saleItemId: string
  allocatedQuantity: number
  createdAt: string
}

export interface Statement {
  id: string
  type: StatementType
  customerId: string | null
  supplierId: string | null
  partyName: string
  startDate: string
  endDate: string
  totalAmount: number
  status: StatementStatus
  closedAt: string
  settledAt: string | null
  createdAt: string
  updatedAt: string
}

export interface StatementItem {
  id: string
  statementId: string
  saleItemId: string | null
  seafoodDeadId: string | null
  transactionDate: string
  seafoodName: string
  quantity: number
  deadQuantity: number
  unitPrice: number
  amount: number
  releasedAt: string | null
}

export interface BackupRecord {
  id: string
  createdAt: string
  kind: BackupKind
  sizeKb: number
}

export interface Db {
  customers: Customer[]
  suppliers: Supplier[]
  seafood: Seafood[]
  dailyPrices: DailyPrice[]
  sales: Sale[]
  saleItems: SaleItem[]
  seafoodDead: SeafoodDead[]
  seafoodDeadItems: SeafoodDeadItem[]
  statements: Statement[]
  statementItems: StatementItem[]
  backups: BackupRecord[]
}
