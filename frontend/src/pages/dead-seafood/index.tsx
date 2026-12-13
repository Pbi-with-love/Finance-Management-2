import * as React from 'react'
import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Clock,
  FileEdit,
  Layers,
  Lock,
  Plus,
  Trash2,
} from 'lucide-react'
import { Link } from 'react-router'
import { toast } from 'sonner'
import { CustomerCombobox } from '@/components/shared/CustomerCombobox'
import { CurrencyInput } from '@/components/shared/CurrencyInput'
import { DataTable, type DataTableColumn } from '@/components/shared/DataTable'
import { DatePicker } from '@/components/shared/DatePicker'
import {
  DateRangePicker,
  type DateRangeValue,
} from '@/components/shared/DateRangePicker'
import { DeleteDialog } from '@/components/shared/DeleteDialog'
import { EmptyState } from '@/components/shared/EmptyState'
import { ErrorState } from '@/components/shared/ErrorState'
import { FilterBar } from '@/components/shared/FilterBar'
import {
  FinancialSummary,
  type FinancialSummaryItem,
} from '@/components/shared/FinancialSummary'
import { LoadingSkeleton } from '@/components/shared/LoadingSkeleton'
import { PageHeader } from '@/components/shared/PageHeader'
import { QuantityInput } from '@/components/shared/QuantityInput'
import { SeafoodCombobox } from '@/components/shared/SeafoodCombobox'
import {
  StatusBadge,
  type StatusBadgeTone,
} from '@/components/shared/StatusBadge'
import { SupplierCombobox } from '@/components/shared/SupplierCombobox'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Checkbox } from '@/components/ui/checkbox'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Label } from '@/components/ui/label'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { Textarea } from '@/components/ui/textarea'
import {
  activeStatementFor,
  deadSettlementState,
  lineAmount,
} from '@/lib/calc'
import { onEntryKeyDown } from '@/lib/entryNav'
import {
  formatDate,
  formatPriceThousands,
  formatQuantity,
  formatVnd,
  labels,
  todayBusinessDate,
} from '@/lib/format'
import { useDemoState, useStore } from '@/mock/store'
import type {
  AllocationState,
  SeafoodDead,
  SeafoodDeadItem,
  SettlementState,
} from '@/mock/types'
import { AllocationTable } from './AllocationTable'
import {
  deadRows,
  findDuplicateManual,
  validateAllocation,
  type DeadRow,
} from './allocation'

type GroupByOption = 'none' | 'supplier' | 'customer' | 'seafood'
type AllocationFilter = 'ALL' | Exclude<AllocationState, 'NONE'>
type DeadSeafoodTab = 'from-sales' | 'records'

function sumGrams(values: number[]): number {
  let grams = 0
  for (const val of values) {
    if (Number.isFinite(val)) {
      grams += Math.round(val * 1000)
    }
  }
  return grams / 1000
}

function useIsMobile(): boolean {
  const [isMobile, setIsMobile] = React.useState(() => {
    if (typeof window === 'undefined') return false
    return window.matchMedia('(max-width: 767px)').matches
  })

  React.useEffect(() => {
    const mq = window.matchMedia('(max-width: 767px)')
    const onChange = () => setIsMobile(mq.matches)
    onChange()
    mq.addEventListener('change', onChange)
    return () => mq.removeEventListener('change', onChange)
  }, [])

  return isMobile
}

const ALLOCATION_BADGE: Record<
  Exclude<AllocationState, 'NONE'>,
  { tone: StatusBadgeTone; icon: typeof AlertCircle }
> = {
  UNRECORDED: { tone: 'error', icon: AlertCircle },
  PARTIAL: { tone: 'warning', icon: Clock },
  FULL: { tone: 'success', icon: CheckCircle2 },
}

const SETTLEMENT_BADGE: Record<
  SettlementState,
  { tone: StatusBadgeTone; icon: typeof Clock }
> = {
  OPEN: { tone: 'neutral', icon: Clock },
  CLOSED: { tone: 'info', icon: Lock },
  SETTLED: { tone: 'success', icon: CheckCircle2 },
}

function AllocationStatusBadge({ state }: { state: AllocationState }) {
  if (state === 'NONE') return null
  const cfg = ALLOCATION_BADGE[state]
  return (
    <StatusBadge tone={cfg.tone} icon={cfg.icon}>
      {labels.allocation[state]}
    </StatusBadge>
  )
}

function SettlementStatusBadge({ state }: { state: SettlementState }) {
  const cfg = SETTLEMENT_BADGE[state]
  return (
    <StatusBadge tone={cfg.tone} icon={cfg.icon}>
      {labels.settlement[state]}
    </StatusBadge>
  )
}

interface ResponsiveModalProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  title: string
  description: string
  isMobile: boolean
  desktopClassName?: string
  children: React.ReactNode
}

function ResponsiveModal({
  open,
  onOpenChange,
  title,
  description,
  isMobile,
  desktopClassName,
  children,
}: ResponsiveModalProps) {
  if (isMobile) {
    return (
      <Sheet open={open} onOpenChange={onOpenChange}>
        <SheetContent
          side="bottom"
          className="max-h-[92vh] overflow-y-auto rounded-t-2xl px-4 pb-6"
        >
          <SheetHeader className="px-0 pt-4 pb-2 text-left">
            <SheetTitle>{title}</SheetTitle>
            <SheetDescription>{description}</SheetDescription>
          </SheetHeader>
          {children}
        </SheetContent>
      </Sheet>
    )
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className={desktopClassName}>
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>
        {children}
      </DialogContent>
    </Dialog>
  )
}

export default function DeadSeafoodPage() {
  const demoState = useDemoState()
  const store = useStore()
  const isMobile = useIsMobile()

  const {
    customers,
    suppliers,
    seafood,
    sales,
    saleItems,
    seafoodDead,
    seafoodDeadItems,
    statements,
    statementItems,
    createSeafoodDead,
    deleteSeafoodDead,
  } = store

  const [activeTab, setActiveTab] = React.useState<DeadSeafoodTab>('from-sales')

  // Tab 1 filters & grouping
  const [supplierFilter, setSupplierFilter] = React.useState<string | null>(
    null,
  )
  const [seafoodFilter, setSeafoodFilter] = React.useState<string | null>(null)
  const [customerFilter, setCustomerFilter] = React.useState<string | null>(
    null,
  )
  const [dateRangeFilter, setDateRangeFilter] =
    React.useState<DateRangeValue | null>(null)
  const [stateFilter, setStateFilter] = React.useState<AllocationFilter>('ALL')
  const [groupBy, setGroupBy] = React.useState<GroupByOption>('none')
  const [selectedIds, setSelectedIds] = React.useState<string[]>([])

  // Create-from-sales dialog state
  const [allocDialogOpen, setAllocDialogOpen] = React.useState(false)
  const [allocQuantities, setAllocQuantities] = React.useState<
    Record<string, number | null>
  >({})
  const [allocRecordDate, setAllocRecordDate] = React.useState<string | null>(
    () => todayBusinessDate(),
  )
  const [allocUnitPrice, setAllocUnitPrice] = React.useState<number | null>(
    null,
  )
  const [allocNote, setAllocNote] = React.useState('')

  // Manual creation dialog state
  const [manualDialogOpen, setManualDialogOpen] = React.useState(false)
  const [manualSupplierId, setManualSupplierId] = React.useState<string | null>(
    null,
  )
  const [manualSeafoodId, setManualSeafoodId] = React.useState<string | null>(
    null,
  )
  const [manualRecordDate, setManualRecordDate] = React.useState<string | null>(
    () => todayBusinessDate(),
  )
  const [manualDeadQty, setManualDeadQty] = React.useState<number | null>(null)
  const [manualUnitPrice, setManualUnitPrice] = React.useState<number | null>(
    null,
  )
  const [manualNote, setManualNote] = React.useState('')

  // Tab 2 delete & mobile expand state
  const [deleteTarget, setDeleteTarget] = React.useState<SeafoodDead | null>(
    null,
  )
  const [mobileExpandedIds, setMobileExpandedIds] = React.useState<Set<string>>(
    () => new Set(),
  )

  const customerNames = React.useMemo(
    () => new Map(customers.map((c) => [c.id, c.name])),
    [customers],
  )
  const supplierNames = React.useMemo(
    () => new Map(suppliers.map((s) => [s.id, s.name])),
    [suppliers],
  )
  const seafoodNames = React.useMemo(
    () => new Map(seafood.map((s) => [s.id, s.name])),
    [seafood],
  )
  const saleMap = React.useMemo(
    () => new Map(sales.map((s) => [s.id, s])),
    [sales],
  )
  const saleItemMap = React.useMemo(
    () => new Map(saleItems.map((i) => [i.id, i])),
    [saleItems],
  )

  const allDeadRows = React.useMemo(
    () => deadRows({ sales, saleItems, seafoodDeadItems }),
    [sales, saleItems, seafoodDeadItems],
  )

  const filteredRows = React.useMemo(() => {
    return allDeadRows.filter((row) => {
      if (supplierFilter && row.saleItem.supplierId !== supplierFilter) {
        return false
      }
      if (seafoodFilter && row.saleItem.seafoodId !== seafoodFilter) {
        return false
      }
      if (customerFilter && row.sale.customerId !== customerFilter) {
        return false
      }
      if (dateRangeFilter) {
        if (
          row.sale.saleDate < dateRangeFilter.from ||
          row.sale.saleDate > dateRangeFilter.to
        ) {
          return false
        }
      }
      if (stateFilter !== 'ALL' && row.state !== stateFilter) {
        return false
      }
      return true
    })
  }, [
    allDeadRows,
    supplierFilter,
    seafoodFilter,
    customerFilter,
    dateRangeFilter,
    stateFilter,
  ])

  const summaryItems = React.useMemo<FinancialSummaryItem[]>(() => {
    const totalDead = sumGrams(filteredRows.map((r) => r.saleItem.deadQuantity))
    const totalAllocated = sumGrams(filteredRows.map((r) => r.allocated))
    const totalRemaining = sumGrams(filteredRows.map((r) => r.remaining))
    const affectedCustomers = new Set(
      filteredRows.map((r) => r.sale.customerId),
    ).size

    return [
      {
        label: 'Tổng hàng chết',
        value: formatQuantity(totalDead),
      },
      {
        label: 'Đã phân bổ',
        value: formatQuantity(totalAllocated),
        tone: 'success',
      },
      {
        label: 'Chưa phân bổ',
        value: formatQuantity(totalRemaining),
        tone: totalRemaining > 0 ? 'warning' : 'default',
      },
      {
        label: 'Khách bị ảnh hưởng',
        value: String(affectedCustomers),
        hint: 'Khách có phát sinh hàng chết',
      },
    ]
  }, [filteredRows])

  const selectedRows = React.useMemo(() => {
    const set = new Set(selectedIds)
    return allDeadRows.filter(
      (r) => set.has(r.saleItem.id) && r.state !== 'FULL',
    )
  }, [allDeadRows, selectedIds])

  const selectionConflicts = React.useMemo(() => {
    if (selectedRows.length === 0) return []
    const msgs: string[] = []
    const uniqueSuppliers = new Set(
      selectedRows.map((r) => r.saleItem.supplierId),
    )
    const uniqueSeafoods = new Set(
      selectedRows.map((r) => r.saleItem.seafoodId),
    )
    if (uniqueSuppliers.size > 1) {
      msgs.push('Các dòng đã chọn phải thuộc cùng một xưởng')
    }
    if (uniqueSeafoods.size > 1) {
      msgs.push('Các dòng đã chọn phải thuộc cùng một loại hải sản')
    }
    return msgs
  }, [selectedRows])

  const groupedSections = React.useMemo(() => {
    if (groupBy === 'none') return null

    const groups = new Map<string, { label: string; rows: DeadRow[] }>()
    for (const row of filteredRows) {
      let key: string
      let label: string
      if (groupBy === 'supplier') {
        key = row.saleItem.supplierId
        label = supplierNames.get(key) ?? key
      } else if (groupBy === 'customer') {
        key = row.sale.customerId
        label = customerNames.get(key) ?? key
      } else {
        key = row.saleItem.seafoodId
        label = seafoodNames.get(key) ?? key
      }
      const existing = groups.get(key)
      if (existing) {
        existing.rows.push(row)
      } else {
        groups.set(key, { label, rows: [row] })
      }
    }

    return Array.from(groups.entries()).map(([key, group]) => ({
      key,
      label: group.label,
      rows: group.rows,
      deadSubtotal: sumGrams(group.rows.map((r) => r.saleItem.deadQuantity)),
    }))
  }, [groupBy, filteredRows, supplierNames, customerNames, seafoodNames])

  // Allocation dialog calculations
  const allocValidation = React.useMemo(
    () => validateAllocation(selectedRows, allocQuantities, allocUnitPrice),
    [selectedRows, allocQuantities, allocUnitPrice],
  )

  const totalAllocatedKg = React.useMemo(
    () =>
      sumGrams(
        selectedRows.map((r) => {
          const q = allocQuantities[r.saleItem.id]
          return q !== null && q !== undefined && Number.isFinite(q) && q > 0
            ? q
            : 0
        }),
      ),
    [selectedRows, allocQuantities],
  )

  const allocUniqueSuppliers = React.useMemo(
    () => Array.from(new Set(selectedRows.map((r) => r.saleItem.supplierId))),
    [selectedRows],
  )
  const allocUniqueSeafoods = React.useMemo(
    () => Array.from(new Set(selectedRows.map((r) => r.saleItem.seafoodId))),
    [selectedRows],
  )

  const allocTotalAmount = lineAmount(totalAllocatedKg, allocUnitPrice ?? 0)
  const canSaveAllocation =
    allocValidation.form.length === 0 &&
    Object.keys(allocValidation.byRow).length === 0 &&
    Boolean(allocRecordDate) &&
    totalAllocatedKg > 0

  // Tab 2 data
  const sortedDeadRecords = React.useMemo(
    () =>
      [...seafoodDead].sort((a, b) => {
        if (a.recordDate !== b.recordDate) {
          return b.recordDate.localeCompare(a.recordDate)
        }
        return b.id.localeCompare(a.id)
      }),
    [seafoodDead],
  )

  const deadItemsByDeadId = React.useMemo(() => {
    const map = new Map<string, SeafoodDeadItem[]>()
    for (const item of seafoodDeadItems) {
      const list = map.get(item.seafoodDeadId)
      if (list) {
        list.push(item)
      } else {
        map.set(item.seafoodDeadId, [item])
      }
    }
    return map
  }, [seafoodDeadItems])

  // Manual creation checks
  const manualDuplicates = React.useMemo(() => {
    if (!manualSupplierId || !manualSeafoodId || !manualRecordDate) return []
    return findDuplicateManual(seafoodDead, {
      supplierId: manualSupplierId,
      seafoodId: manualSeafoodId,
      recordDate: manualRecordDate,
    })
  }, [seafoodDead, manualSupplierId, manualSeafoodId, manualRecordDate])

  const manualDeadQtyInvalid =
    manualDeadQty !== null &&
    (!Number.isFinite(manualDeadQty) || manualDeadQty <= 0)
  const manualUnitPriceInvalid =
    manualUnitPrice !== null &&
    (!Number.isFinite(manualUnitPrice) || manualUnitPrice < 0)

  const canSaveManual =
    Boolean(manualSupplierId) &&
    Boolean(manualSeafoodId) &&
    Boolean(manualRecordDate) &&
    manualDeadQty !== null &&
    Number.isFinite(manualDeadQty) &&
    manualDeadQty > 0 &&
    manualUnitPrice !== null &&
    Number.isFinite(manualUnitPrice) &&
    manualUnitPrice >= 0

  const openAllocDialog = () => {
    if (selectedRows.length === 0) return
    const initialQuantities: Record<string, number | null> = {}
    for (const row of selectedRows) {
      initialQuantities[row.saleItem.id] = row.remaining
    }
    setAllocQuantities(initialQuantities)
    setAllocRecordDate(todayBusinessDate())
    setAllocUnitPrice(null)
    setAllocNote('')
    setAllocDialogOpen(true)
  }

  const openManualDialog = () => {
    setManualSupplierId(null)
    setManualSeafoodId(null)
    setManualRecordDate(todayBusinessDate())
    setManualDeadQty(null)
    setManualUnitPrice(null)
    setManualNote('')
    setManualDialogOpen(true)
  }

  const handleAllocSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    if (!canSaveAllocation || !allocRecordDate || allocUnitPrice === null) {
      return
    }
    try {
      const created = createSeafoodDead({
        supplierId: allocUniqueSuppliers[0],
        seafoodId: allocUniqueSeafoods[0],
        recordDate: allocRecordDate,
        deadQuantity: totalAllocatedKg,
        unitPrice: allocUnitPrice,
        note: allocNote.trim() || null,
        allocations: selectedRows.map((row) => ({
          saleItemId: row.saleItem.id,
          allocatedQuantity: allocQuantities[row.saleItem.id]!,
        })),
      })
      toast.success(`Đã tạo phiếu cua chết ${created.id}`)
      setSelectedIds([])
      setAllocDialogOpen(false)
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : 'Không thể tạo phiếu cua chết',
      )
    }
  }

  const handleManualSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    if (
      !canSaveManual ||
      !manualSupplierId ||
      !manualSeafoodId ||
      !manualRecordDate ||
      manualDeadQty === null ||
      manualUnitPrice === null
    ) {
      return
    }
    try {
      const created = createSeafoodDead({
        supplierId: manualSupplierId,
        seafoodId: manualSeafoodId,
        recordDate: manualRecordDate,
        deadQuantity: manualDeadQty,
        unitPrice: manualUnitPrice,
        note: manualNote.trim() || null,
        allocations: [],
      })
      toast.success(`Đã tạo phiếu cua chết ${created.id}`)
      setManualDialogOpen(false)
      setActiveTab('records')
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : 'Không thể tạo phiếu cua chết',
      )
    }
  }

  const handleDeleteConfirm = () => {
    if (!deleteTarget) return
    try {
      deleteSeafoodDead(deleteTarget.id)
      toast.success(`Đã xóa phiếu ${deleteTarget.id}`)
      setDeleteTarget(null)
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : 'Không thể xóa phiếu cua chết',
      )
    }
  }

  const resetFilters = () => {
    setSupplierFilter(null)
    setSeafoodFilter(null)
    setCustomerFilter(null)
    setDateRangeFilter(null)
    setStateFilter('ALL')
    setGroupBy('none')
  }

  const toggleRowSelection = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    )
  }

  const toggleMobileExpand = (id: string) => {
    setMobileExpandedIds((prev) => {
      const next = new Set(prev)
      if (next.has(id)) {
        next.delete(id)
      } else {
        next.add(id)
      }
      return next
    })
  }

  const tab1Columns: DataTableColumn<DeadRow>[] = [
    {
      key: 'customer',
      header: 'Khách hàng',
      cell: (r) => (
        <span className="font-medium">
          {customerNames.get(r.sale.customerId) ?? r.sale.customerId}
        </span>
      ),
    },
    {
      key: 'saleId',
      header: 'Mã phiếu',
      cell: (r) => (
        <Link
          to={`/sales/${r.sale.id}`}
          className="rounded-xs font-medium text-primary underline-offset-4 hover:underline focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
        >
          {r.sale.id}
        </Link>
      ),
    },
    {
      key: 'saleDate',
      header: 'Ngày bán',
      cell: (r) => (
        <span className="tabular-nums">{formatDate(r.sale.saleDate)}</span>
      ),
    },
    {
      key: 'supplier',
      header: 'Xưởng',
      cell: (r) =>
        supplierNames.get(r.saleItem.supplierId) ?? r.saleItem.supplierId,
    },
    {
      key: 'seafood',
      header: 'Hải sản',
      cell: (r) =>
        seafoodNames.get(r.saleItem.seafoodId) ?? r.saleItem.seafoodId,
    },
    {
      key: 'deadQty',
      header: 'Hàng chết',
      align: 'right',
      cell: (r) => formatQuantity(r.saleItem.deadQuantity),
    },
    {
      key: 'allocated',
      header: 'Đã phân bổ',
      align: 'right',
      cell: (r) => formatQuantity(r.allocated),
    },
    {
      key: 'remaining',
      header: 'Còn lại',
      align: 'right',
      cell: (r) => (
        <span className="font-medium">{formatQuantity(r.remaining)}</span>
      ),
    },
    {
      key: 'state',
      header: 'Trạng thái',
      cell: (r) => <AllocationStatusBadge state={r.state} />,
    },
  ]

  const renderTab1MobileCard = (row: DeadRow) => {
    const id = row.saleItem.id
    const isSelected = selectedIds.includes(id)
    const canSelect = row.state !== 'FULL'
    const customerName =
      customerNames.get(row.sale.customerId) ?? row.sale.customerId
    const supplierName =
      supplierNames.get(row.saleItem.supplierId) ?? row.saleItem.supplierId
    const seafoodName =
      seafoodNames.get(row.saleItem.seafoodId) ?? row.saleItem.seafoodId

    return (
      <div className="space-y-3 rounded-xl border border-border bg-card p-3.5">
        <div className="flex items-start justify-between gap-2">
          <div className="flex min-w-0 items-start gap-2.5">
            <Checkbox
              aria-label={`Chọn dòng ${id}`}
              checked={isSelected}
              disabled={!canSelect}
              onCheckedChange={() => toggleRowSelection(id)}
              className="mt-0.5 cursor-pointer"
            />
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold text-foreground">
                {customerName}
              </p>
              <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-muted-foreground tabular-nums">
                <Link
                  to={`/sales/${row.sale.id}`}
                  className="rounded-xs font-medium text-primary underline-offset-4 hover:underline focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
                >
                  {row.sale.id}
                </Link>
                <span aria-hidden="true">·</span>
                <span>{formatDate(row.sale.saleDate)}</span>
              </div>
            </div>
          </div>
          <AllocationStatusBadge state={row.state} />
        </div>

        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
          <span>
            Xưởng:{' '}
            <strong className="font-medium text-foreground">
              {supplierName}
            </strong>
          </span>
          <span aria-hidden="true">·</span>
          <span>
            Hải sản:{' '}
            <strong className="font-medium text-foreground">
              {seafoodName}
            </strong>
          </span>
        </div>

        <div className="grid grid-cols-3 gap-2 rounded-lg bg-muted/40 p-2.5 text-xs">
          <div>
            <p className="text-muted-foreground">Hàng chết</p>
            <p className="mt-0.5 font-semibold tabular-nums">
              {formatQuantity(row.saleItem.deadQuantity)}
            </p>
          </div>
          <div>
            <p className="text-muted-foreground">Đã phân bổ</p>
            <p className="mt-0.5 font-semibold text-[var(--success)] tabular-nums">
              {formatQuantity(row.allocated)}
            </p>
          </div>
          <div>
            <p className="text-muted-foreground">Còn lại</p>
            <p className="mt-0.5 font-semibold tabular-nums">
              {formatQuantity(row.remaining)}
            </p>
          </div>
        </div>
      </div>
    )
  }

  const renderDeadRecordExpanded = (record: SeafoodDead) => {
    const linkedItems = deadItemsByDeadId.get(record.id) ?? []
    if (linkedItems.length === 0) {
      return (
        <div className="space-y-1 text-sm text-muted-foreground">
          <p>Phiếu nhập thủ công (không liên kết phiếu khách).</p>
          {record.note ? (
            <p className="text-xs">Ghi chú: {record.note}</p>
          ) : null}
        </div>
      )
    }

    return (
      <div className="space-y-2">
        <p className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
          Chi tiết phiếu khách liên kết ({linkedItems.length})
        </p>
        <div className="divide-y divide-border rounded-lg border border-border bg-card">
          {linkedItems.map((item) => {
            const saleItem = saleItemMap.get(item.saleItemId)
            const sale = saleItem ? saleMap.get(saleItem.saleId) : undefined
            const customerName = sale
              ? (customerNames.get(sale.customerId) ?? sale.customerId)
              : 'Không xác định'

            return (
              <div
                key={item.id}
                className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 text-sm"
              >
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                  <span className="font-medium text-foreground">
                    {customerName}
                  </span>
                  {sale ? (
                    <>
                      <Link
                        to={`/sales/${sale.id}`}
                        className="rounded-xs font-medium text-primary underline-offset-4 hover:underline focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
                      >
                        {sale.id}
                      </Link>
                      <span className="text-xs text-muted-foreground tabular-nums">
                        {formatDate(sale.saleDate)}
                      </span>
                    </>
                  ) : (
                    <span className="text-xs text-muted-foreground">
                      {item.saleItemId}
                    </span>
                  )}
                </div>
                <span className="font-semibold tabular-nums">
                  {formatQuantity(item.allocatedQuantity)}
                </span>
              </div>
            )
          })}
        </div>
        {record.note ? (
          <p className="text-xs text-muted-foreground">
            Ghi chú: {record.note}
          </p>
        ) : null}
      </div>
    )
  }

  const tab2Columns: DataTableColumn<SeafoodDead>[] = [
    {
      key: 'id',
      header: 'Mã phiếu',
      cell: (r) => <span className="font-medium">{r.id}</span>,
    },
    {
      key: 'recordDate',
      header: 'Ngày ghi nhận',
      cell: (r) => (
        <span className="tabular-nums">{formatDate(r.recordDate)}</span>
      ),
    },
    {
      key: 'supplier',
      header: 'Xưởng',
      cell: (r) => supplierNames.get(r.supplierId) ?? r.supplierId,
    },
    {
      key: 'seafood',
      header: 'Hải sản',
      cell: (r) => seafoodNames.get(r.seafoodId) ?? r.seafoodId,
    },
    {
      key: 'deadQuantity',
      header: 'SL chết',
      align: 'right',
      cell: (r) => formatQuantity(r.deadQuantity),
    },
    {
      key: 'unitPrice',
      header: 'Đơn giá đối soát',
      align: 'right',
      cell: (r) => `${formatPriceThousands(r.unitPrice)} nghìn/kg`,
    },
    {
      key: 'amount',
      header: 'Thành tiền',
      align: 'right',
      cell: (r) => (
        <span className="font-medium">
          {formatVnd(lineAmount(r.deadQuantity, r.unitPrice))}
        </span>
      ),
    },
    {
      key: 'linkedOrders',
      header: 'Đơn liên kết',
      cell: (r) => {
        const linked = deadItemsByDeadId.get(r.id) ?? []
        if (linked.length === 0) {
          return (
            <StatusBadge tone="neutral" icon={FileEdit}>
              {labels.manualDeadRecord}
            </StatusBadge>
          )
        }
        return <span className="tabular-nums">{linked.length} đơn</span>
      },
    },
    {
      key: 'settlement',
      header: 'Trạng thái đối soát',
      cell: (r) => (
        <SettlementStatusBadge
          state={deadSettlementState({ statements, statementItems }, r.id)}
        />
      ),
    },
    {
      key: 'actions',
      header: 'Thao tác',
      align: 'right',
      cell: (r) => (
        <Button
          type="button"
          variant="ghost"
          size="icon-xs"
          aria-label={`Xóa phiếu ${r.id}`}
          onClick={() => setDeleteTarget(r)}
          className="cursor-pointer text-muted-foreground hover:text-destructive"
        >
          <Trash2 className="size-4" />
        </Button>
      ),
    },
  ]

  const renderTab2MobileCard = (record: SeafoodDead) => {
    const linked = deadItemsByDeadId.get(record.id) ?? []
    const settlement = deadSettlementState(
      { statements, statementItems },
      record.id,
    )
    const isExpanded = mobileExpandedIds.has(record.id)
    const supplierName =
      supplierNames.get(record.supplierId) ?? record.supplierId
    const seafoodName = seafoodNames.get(record.seafoodId) ?? record.seafoodId

    return (
      <div className="space-y-3 rounded-xl border border-border bg-card p-3.5">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <span className="text-sm font-semibold text-foreground">
                {record.id}
              </span>
              <span className="text-xs text-muted-foreground tabular-nums">
                {formatDate(record.recordDate)}
              </span>
            </div>
            <p className="mt-0.5 truncate text-xs text-muted-foreground">
              {supplierName} · {seafoodName}
            </p>
          </div>
          <div className="flex shrink-0 items-center gap-1">
            <SettlementStatusBadge state={settlement} />
            <Button
              type="button"
              variant="ghost"
              size="icon-xs"
              aria-label={`Xóa phiếu ${record.id}`}
              onClick={() => setDeleteTarget(record)}
              className="cursor-pointer text-muted-foreground hover:text-destructive"
            >
              <Trash2 className="size-4" />
            </Button>
          </div>
        </div>

        <div className="grid grid-cols-3 gap-2 rounded-lg bg-muted/40 p-2.5 text-xs">
          <div>
            <p className="text-muted-foreground">SL chết</p>
            <p className="mt-0.5 font-semibold tabular-nums">
              {formatQuantity(record.deadQuantity)}
            </p>
          </div>
          <div>
            <p className="text-muted-foreground">Đơn giá</p>
            <p className="mt-0.5 font-semibold tabular-nums">
              {formatPriceThousands(record.unitPrice)}k
            </p>
          </div>
          <div className="text-right">
            <p className="text-muted-foreground">Thành tiền</p>
            <p className="mt-0.5 font-semibold tabular-nums">
              {formatVnd(lineAmount(record.deadQuantity, record.unitPrice))}
            </p>
          </div>
        </div>

        <div className="flex items-center justify-between gap-2">
          {linked.length === 0 ? (
            <StatusBadge tone="neutral" icon={FileEdit}>
              {labels.manualDeadRecord}
            </StatusBadge>
          ) : (
            <span className="text-xs text-muted-foreground tabular-nums">
              {linked.length} đơn liên kết
            </span>
          )}
          <Button
            type="button"
            variant="ghost"
            size="sm"
            aria-expanded={isExpanded}
            onClick={() => toggleMobileExpand(record.id)}
            className="h-7 cursor-pointer px-2 text-xs text-muted-foreground"
          >
            {isExpanded ? (
              <>
                <ChevronDown className="size-3.5" />
                <span>Thu gọn</span>
              </>
            ) : (
              <>
                <ChevronRight className="size-3.5" />
                <span>Chi tiết</span>
              </>
            )}
          </Button>
        </div>

        {isExpanded ? (
          <div className="border-t border-border pt-2.5">
            {renderDeadRecordExpanded(record)}
          </div>
        ) : null}
      </div>
    )
  }

  if (demoState === 'loading') {
    return (
      <div className="space-y-6">
        <PageHeader
          title="Phiếu cua chết"
          description="Truy xuất hàng chết từ phiếu khách và đối soát với xưởng"
        />
        <LoadingSkeleton variant="table" />
      </div>
    )
  }

  if (demoState === 'error') {
    return (
      <div className="space-y-6">
        <PageHeader
          title="Phiếu cua chết"
          description="Truy xuất hàng chết từ phiếu khách và đối soát với xưởng"
        />
        <ErrorState />
      </div>
    )
  }

  if (demoState === 'empty') {
    return (
      <div className="space-y-6">
        <PageHeader
          title="Phiếu cua chết"
          description="Truy xuất hàng chết từ phiếu khách và đối soát với xưởng"
        />
        <EmptyState title="Chưa có dữ liệu hàng chết" />
      </div>
    )
  }

  const deleteBlockedStmt = deleteTarget
    ? activeStatementFor(
        { statements, statementItems },
        { seafoodDeadId: deleteTarget.id },
      )
    : null

  return (
    <div className="space-y-6 pb-20 lg:pb-0">
      <PageHeader
        title="Phiếu cua chết"
        description="Truy xuất hàng chết từ phiếu khách và đối soát với xưởng"
        actions={
          <div className="hidden lg:flex lg:items-center lg:gap-2">
            {activeTab === 'from-sales' ? (
              <>
                <Button
                  type="button"
                  variant="outline"
                  onClick={openManualDialog}
                  className="cursor-pointer"
                >
                  <Plus className="size-4" />
                  <span>Tạo phiếu thủ công</span>
                </Button>
                <Button
                  type="button"
                  disabled={selectedIds.length === 0}
                  onClick={openAllocDialog}
                  className="cursor-pointer"
                >
                  <Layers className="size-4" />
                  <span>Tạo phiếu từ đơn đã chọn</span>
                  {selectedIds.length > 0 ? (
                    <span className="ml-1 inline-flex items-center justify-center rounded-full bg-primary-foreground/20 px-1.5 py-0.5 text-xs font-semibold tabular-nums">
                      {selectedIds.length}
                    </span>
                  ) : null}
                </Button>
              </>
            ) : (
              <Button
                type="button"
                onClick={openManualDialog}
                className="cursor-pointer"
              >
                <Plus className="size-4" />
                <span>Tạo phiếu thủ công</span>
              </Button>
            )}
          </div>
        }
      />

      <Tabs
        value={activeTab}
        onValueChange={(v) => setActiveTab(v as DeadSeafoodTab)}
        className="space-y-5"
      >
        <TabsList className="w-full sm:w-fit">
          <TabsTrigger value="from-sales" className="cursor-pointer">
            Hàng chết từ khách
          </TabsTrigger>
          <TabsTrigger value="records" className="cursor-pointer">
            Phiếu cua chết của xưởng
          </TabsTrigger>
        </TabsList>

        <TabsContent value="from-sales" className="space-y-5">
          <FilterBar onReset={resetFilters}>
            <div className="sm:w-44">
              <SupplierCombobox
                value={supplierFilter}
                onChange={setSupplierFilter}
                includeInactive
                placeholder="Tất cả xưởng"
              />
            </div>
            <div className="sm:w-44">
              <SeafoodCombobox
                value={seafoodFilter}
                onChange={setSeafoodFilter}
                includeInactive
                placeholder="Tất cả hải sản"
              />
            </div>
            <div className="sm:w-48">
              <CustomerCombobox
                value={customerFilter}
                onChange={setCustomerFilter}
                includeInactive
                placeholder="Tất cả khách hàng"
              />
            </div>
            <DateRangePicker
              value={dateRangeFilter}
              onChange={setDateRangeFilter}
              presets
            />
            <Select
              value={stateFilter}
              onValueChange={(v) => setStateFilter(v as AllocationFilter)}
            >
              <SelectTrigger
                aria-label="Lọc trạng thái phân bổ"
                className="w-full cursor-pointer bg-card sm:w-44"
              >
                <SelectValue placeholder="Trạng thái phân bổ" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="ALL">Tất cả trạng thái</SelectItem>
                <SelectItem value="UNRECORDED">
                  {labels.allocation.UNRECORDED}
                </SelectItem>
                <SelectItem value="PARTIAL">
                  {labels.allocation.PARTIAL}
                </SelectItem>
                <SelectItem value="FULL">{labels.allocation.FULL}</SelectItem>
              </SelectContent>
            </Select>
            <Select
              value={groupBy}
              onValueChange={(v) => setGroupBy(v as GroupByOption)}
            >
              <SelectTrigger
                aria-label="Nhóm theo"
                className="w-full cursor-pointer bg-card sm:w-40"
              >
                <SelectValue placeholder="Nhóm theo" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="none">Không nhóm</SelectItem>
                <SelectItem value="supplier">Theo xưởng</SelectItem>
                <SelectItem value="customer">Theo khách hàng</SelectItem>
                <SelectItem value="seafood">Theo hải sản</SelectItem>
              </SelectContent>
            </Select>
          </FilterBar>

          <FinancialSummary items={summaryItems} />

          {selectionConflicts.length > 0 ? (
            <Alert variant="destructive" role="alert">
              <AlertCircle className="size-4" aria-hidden="true" />
              <AlertTitle>Lựa chọn chưa hợp lệ để gộp phiếu</AlertTitle>
              <AlertDescription>
                <ul className="list-disc pl-4">
                  {selectionConflicts.map((msg) => (
                    <li key={msg}>{msg}</li>
                  ))}
                </ul>
              </AlertDescription>
            </Alert>
          ) : null}

          {groupedSections ? (
            groupedSections.length === 0 ? (
              <EmptyState
                title="Không có dòng hàng chết phù hợp"
                description="Thử thay đổi bộ lọc để xem các dòng hàng chết khác."
              />
            ) : (
              <div className="space-y-6">
                {groupedSections.map((group) => (
                  <section key={group.key} className="space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border bg-muted/40 px-4 py-2.5">
                      <div className="flex items-center gap-2">
                        <h2 className="text-sm font-semibold text-foreground">
                          {group.label}
                        </h2>
                        <span className="rounded-full bg-card px-2 py-0.5 text-xs text-muted-foreground tabular-nums">
                          {group.rows.length} dòng
                        </span>
                      </div>
                      <span className="text-sm font-semibold text-foreground tabular-nums">
                        Tổng hàng chết: {formatQuantity(group.deadSubtotal)}
                      </span>
                    </div>
                    <DataTable
                      columns={tab1Columns}
                      rows={group.rows}
                      getRowId={(r) => r.saleItem.id}
                      selectedIds={selectedIds}
                      onSelectedIdsChange={setSelectedIds}
                      isRowSelectable={(r) => r.state !== 'FULL'}
                      mobileCard={renderTab1MobileCard}
                    />
                  </section>
                ))}
              </div>
            )
          ) : (
            <DataTable
              columns={tab1Columns}
              rows={filteredRows}
              getRowId={(r) => r.saleItem.id}
              selectedIds={selectedIds}
              onSelectedIdsChange={setSelectedIds}
              isRowSelectable={(r) => r.state !== 'FULL'}
              mobileCard={renderTab1MobileCard}
              empty={
                <EmptyState
                  title="Không có dòng hàng chết phù hợp"
                  description="Thử thay đổi bộ lọc để xem các dòng hàng chết khác."
                />
              }
            />
          )}
        </TabsContent>

        <TabsContent value="records" className="space-y-5">
          <div className="flex items-center justify-between gap-2 lg:hidden">
            <p className="text-sm text-muted-foreground tabular-nums">
              {sortedDeadRecords.length} phiếu cua chết
            </p>
          </div>

          <DataTable
            columns={tab2Columns}
            rows={sortedDeadRecords}
            getRowId={(r) => r.id}
            renderExpanded={renderDeadRecordExpanded}
            mobileCard={renderTab2MobileCard}
            empty={
              <EmptyState
                title="Chưa có phiếu cua chết nào"
                description="Chọn hàng chết từ khách để truy xuất hoặc tạo phiếu thủ công."
                action={
                  <Button
                    type="button"
                    size="sm"
                    onClick={openManualDialog}
                    className="cursor-pointer"
                  >
                    <Plus className="size-4" />
                    <span>Tạo phiếu thủ công</span>
                  </Button>
                }
              />
            }
          />
        </TabsContent>
      </Tabs>

      {/* Mobile sticky action bar above mobile bottom nav */}
      <div className="fixed inset-x-0 bottom-16 z-30 border-t border-border bg-card/95 px-4 py-2.5 backdrop-blur-sm lg:hidden">
        {activeTab === 'from-sales' ? (
          <Button
            type="button"
            disabled={selectedIds.length === 0}
            onClick={openAllocDialog}
            className="w-full cursor-pointer"
          >
            <Layers className="size-4" />
            <span>Tạo phiếu từ đơn đã chọn</span>
            {selectedIds.length > 0 ? (
              <span className="ml-1 inline-flex items-center justify-center rounded-full bg-primary-foreground/20 px-1.5 py-0.5 text-xs font-semibold tabular-nums">
                {selectedIds.length}
              </span>
            ) : null}
          </Button>
        ) : (
          <Button
            type="button"
            onClick={openManualDialog}
            className="w-full cursor-pointer"
          >
            <Plus className="size-4" />
            <span>Tạo phiếu thủ công</span>
          </Button>
        )}
      </div>

      {/* Create-from-sales Dialog / Sheet */}
      <ResponsiveModal
        open={allocDialogOpen}
        onOpenChange={setAllocDialogOpen}
        isMobile={isMobile}
        desktopClassName="max-h-[90vh] overflow-y-auto sm:max-w-3xl"
        title="Tạo phiếu cua chết từ đơn khách"
        description="Kiểm tra số lượng phân bổ theo từng dòng phiếu khách và nhập đơn giá đối soát với xưởng."
      >
        <form
          onSubmit={handleAllocSubmit}
          data-entry-nav
          onKeyDownCapture={(e) => onEntryKeyDown(e)}
          className="space-y-4"
        >
          <div className="grid grid-cols-1 gap-2 rounded-xl border border-border bg-muted/40 p-3 sm:grid-cols-2">
            <div>
              <p className="text-xs text-muted-foreground">Xưởng</p>
              <p className="text-sm font-semibold text-foreground">
                {allocUniqueSuppliers.length === 1
                  ? (supplierNames.get(allocUniqueSuppliers[0]) ??
                    allocUniqueSuppliers[0])
                  : `Nhiều xưởng (${allocUniqueSuppliers.length})`}
              </p>
            </div>
            <div>
              <p className="text-xs text-muted-foreground">Hải sản</p>
              <p className="text-sm font-semibold text-foreground">
                {allocUniqueSeafoods.length === 1
                  ? (seafoodNames.get(allocUniqueSeafoods[0]) ??
                    allocUniqueSeafoods[0])
                  : `Nhiều loại (${allocUniqueSeafoods.length})`}
              </p>
            </div>
          </div>

          {allocValidation.form.length > 0 || !allocRecordDate ? (
            <Alert variant="destructive" role="alert">
              <AlertCircle className="size-4" aria-hidden="true" />
              <AlertTitle>Vui lòng kiểm tra thông tin</AlertTitle>
              <AlertDescription>
                <ul className="list-disc pl-4">
                  {allocValidation.form.map((msg) => (
                    <li key={msg}>{msg}</li>
                  ))}
                  {!allocRecordDate ? (
                    <li>Vui lòng chọn ngày ghi nhận</li>
                  ) : null}
                </ul>
              </AlertDescription>
            </Alert>
          ) : null}

          <AllocationTable
            rows={selectedRows}
            quantities={allocQuantities}
            onQuantityChange={(saleItemId, qty) =>
              setAllocQuantities((prev) => ({ ...prev, [saleItemId]: qty }))
            }
            byRow={allocValidation.byRow}
            customerNames={customerNames}
          />

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="alloc-record-date">Ngày ghi nhận</Label>
              <DatePicker
                id="alloc-record-date"
                value={allocRecordDate}
                onChange={setAllocRecordDate}
                invalid={!allocRecordDate}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="alloc-unit-price">Đơn giá đối soát</Label>
              <CurrencyInput
                id="alloc-unit-price"
                unit="thousand"
                value={allocUnitPrice}
                onChange={setAllocUnitPrice}
                invalid={allocUnitPrice === null || allocUnitPrice < 0}
                placeholder="Nhập đơn giá (nghìn ₫/kg)"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-border bg-muted/40 px-4 py-3">
            <div>
              <p className="text-xs text-muted-foreground">
                Tổng SL phân bổ (ghi nhận vào phiếu)
              </p>
              <p className="text-base font-semibold tabular-nums">
                {formatQuantity(totalAllocatedKg)}
              </p>
            </div>
            <div className="text-right">
              <p className="text-xs text-muted-foreground">
                Tổng tiền đối soát
              </p>
              <p className="text-base font-semibold text-primary tabular-nums">
                {formatVnd(allocTotalAmount)}
              </p>
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="alloc-note">Ghi chú</Label>
            <Textarea
              id="alloc-note"
              rows={2}
              value={allocNote}
              onChange={(e) => setAllocNote(e.target.value)}
              placeholder="Ghi chú thêm (không bắt buộc)"
            />
          </div>

          {isMobile ? (
            <SheetFooter className="px-0 pb-0">
              <Button
                type="submit"
                disabled={!canSaveAllocation}
                className="w-full cursor-pointer"
              >
                Lưu phiếu
              </Button>
              <Button
                type="button"
                variant="outline"
                onClick={() => setAllocDialogOpen(false)}
                className="w-full cursor-pointer"
              >
                Hủy
              </Button>
            </SheetFooter>
          ) : (
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setAllocDialogOpen(false)}
                className="cursor-pointer"
              >
                Hủy
              </Button>
              <Button
                type="submit"
                disabled={!canSaveAllocation}
                className="cursor-pointer"
              >
                Lưu phiếu
              </Button>
            </DialogFooter>
          )}
        </form>
      </ResponsiveModal>

      {/* Create Manual Dialog / Sheet */}
      <ResponsiveModal
        open={manualDialogOpen}
        onOpenChange={setManualDialogOpen}
        isMobile={isMobile}
        desktopClassName="max-h-[90vh] overflow-y-auto sm:max-w-lg"
        title="Tạo phiếu cua chết thủ công"
        description="Ghi nhận hàng chết trực tiếp với xưởng khi không truy xuất từ phiếu khách."
      >
        <form
          onSubmit={handleManualSubmit}
          data-entry-nav
          onKeyDownCapture={(e) => onEntryKeyDown(e)}
          className="space-y-4"
        >
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="manual-supplier">Xưởng</Label>
              <SupplierCombobox
                id="manual-supplier"
                value={manualSupplierId}
                onChange={setManualSupplierId}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="manual-record-date">Ngày ghi nhận</Label>
              <DatePicker
                id="manual-record-date"
                value={manualRecordDate}
                onChange={setManualRecordDate}
                invalid={!manualRecordDate}
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="manual-seafood">Hải sản</Label>
            <SeafoodCombobox
              id="manual-seafood"
              value={manualSeafoodId}
              onChange={setManualSeafoodId}
              allowCreate
            />
          </div>

          {manualDuplicates.length > 0 ? (
            <Alert className="border-[var(--warning)]/40 bg-[var(--warning-bg)] text-foreground">
              <AlertTriangle
                className="size-4 text-[var(--warning)]"
                aria-hidden="true"
              />
              <AlertTitle>Cảnh báo trùng phiếu</AlertTitle>
              <AlertDescription className="text-foreground/90">
                Đã có phiếu cùng xưởng, hải sản và ngày ghi nhận:{' '}
                <span className="font-semibold">
                  {manualDuplicates.map((d) => d.id).join(', ')}
                </span>
                . Bạn vẫn có thể lưu nếu cần.
              </AlertDescription>
            </Alert>
          ) : null}

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="manual-dead-qty">SL chết</Label>
              <QuantityInput
                id="manual-dead-qty"
                value={manualDeadQty}
                onChange={setManualDeadQty}
                invalid={manualDeadQtyInvalid}
                placeholder="0"
              />
              {manualDeadQtyInvalid ? (
                <p className="text-xs text-destructive">
                  Số lượng chết phải lớn hơn 0
                </p>
              ) : null}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="manual-unit-price">Đơn giá đối soát</Label>
              <CurrencyInput
                id="manual-unit-price"
                unit="thousand"
                value={manualUnitPrice}
                onChange={setManualUnitPrice}
                invalid={manualUnitPriceInvalid}
                placeholder="Nhập đơn giá (nghìn ₫/kg)"
              />
              {manualUnitPriceInvalid ? (
                <p className="text-xs text-destructive">
                  Đơn giá đối soát không được âm
                </p>
              ) : null}
            </div>
          </div>

          <div className="flex items-center justify-between rounded-xl border border-border bg-muted/40 px-4 py-3">
            <span className="text-xs text-muted-foreground">
              Thành tiền đối soát
            </span>
            <span className="text-base font-semibold text-primary tabular-nums">
              {formatVnd(
                lineAmount(manualDeadQty ?? 0, manualUnitPrice ?? 0),
              )}
            </span>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="manual-note">Ghi chú</Label>
            <Textarea
              id="manual-note"
              rows={2}
              value={manualNote}
              onChange={(e) => setManualNote(e.target.value)}
              placeholder="Ghi chú thêm (không bắt buộc)"
            />
          </div>

          {isMobile ? (
            <SheetFooter className="px-0 pb-0">
              <Button
                type="submit"
                disabled={!canSaveManual}
                className="w-full cursor-pointer"
              >
                Lưu phiếu
              </Button>
              <Button
                type="button"
                variant="outline"
                onClick={() => setManualDialogOpen(false)}
                className="w-full cursor-pointer"
              >
                Hủy
              </Button>
            </SheetFooter>
          ) : (
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setManualDialogOpen(false)}
                className="cursor-pointer"
              >
                Hủy
              </Button>
              <Button
                type="submit"
                disabled={!canSaveManual}
                className="cursor-pointer"
              >
                Lưu phiếu
              </Button>
            </DialogFooter>
          )}
        </form>
      </ResponsiveModal>

      {/* Delete confirmation */}
      <DeleteDialog
        open={Boolean(deleteTarget)}
        onOpenChange={(open) => {
          if (!open) setDeleteTarget(null)
        }}
        itemName={deleteTarget ? `phiếu ${deleteTarget.id}` : ''}
        blockedReason={
          deleteBlockedStmt
            ? `Phiếu đã thuộc bảng kê ${deleteBlockedStmt.id} và không thể xóa.`
            : undefined
        }
        onConfirm={handleDeleteConfirm}
      />
    </div>
  )
}
