import * as React from 'react'
import { Link, useSearchParams } from 'react-router'
import {
  CheckCircle2,
  Clock,
  Eye,
  Lock,
  Pencil,
  Plus,
  RotateCcw,
  Trash2,
  type LucideIcon,
} from 'lucide-react'
import { toast } from 'sonner'
import { CustomerCombobox } from '@/components/shared/CustomerCombobox'
import { DataTable, type DataTableColumn } from '@/components/shared/DataTable'
import {
  DateRangePicker,
  type DateRangeValue,
} from '@/components/shared/DateRangePicker'
import { DeleteDialog } from '@/components/shared/DeleteDialog'
import { EmptyState } from '@/components/shared/EmptyState'
import { normalizeVietnamese } from '@/components/shared/EntityCombobox'
import { ErrorState } from '@/components/shared/ErrorState'
import { FilterBar } from '@/components/shared/FilterBar'
import { LoadingSkeleton } from '@/components/shared/LoadingSkeleton'
import { PageHeader } from '@/components/shared/PageHeader'
import { SeafoodCombobox } from '@/components/shared/SeafoodCombobox'
import { SearchInput } from '@/components/shared/SearchInput'
import {
  StatusBadge,
  type StatusBadgeTone,
} from '@/components/shared/StatusBadge'
import { SupplierCombobox } from '@/components/shared/SupplierCombobox'
import { Button } from '@/components/ui/button'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from '@/components/ui/tooltip'
import { saleSettlementState } from '@/lib/calc'
import { formatDate, formatQuantity, formatVnd, labels } from '@/lib/format'
import { cn } from '@/lib/utils'
import { useDemoState, useStore } from '@/mock/store'
import type { Sale, SaleItem, SettlementState } from '@/mock/types'
import { saleLockReason, saleTotals, type SaleTotalsResult } from './saleLogic'

interface SaleListRow {
  sale: Sale
  customerName: string
  items: SaleItem[]
  totals: SaleTotalsResult
  settlement: SettlementState
  lockReason: string | null
}

const SETTLEMENT_TONE: Record<SettlementState, StatusBadgeTone> = {
  OPEN: 'warning',
  CLOSED: 'info',
  SETTLED: 'success',
}

const SETTLEMENT_ICON: Record<SettlementState, LucideIcon> = {
  OPEN: Clock,
  CLOSED: Lock,
  SETTLED: CheckCircle2,
}

export default function SalesPage() {
  const store = useStore()
  const demoState = useDemoState()
  const [, setSearchParams] = useSearchParams()

  const [customerId, setCustomerId] = React.useState<string | null>(null)
  const [supplierId, setSupplierId] = React.useState<string | null>(null)
  const [seafoodId, setSeafoodId] = React.useState<string | null>(null)
  const [dateRange, setDateRange] = React.useState<DateRangeValue | null>(null)
  const [settlementFilter, setSettlementFilter] = React.useState<
    'all' | SettlementState
  >('all')
  const [search, setSearch] = React.useState('')
  const [deleteTarget, setDeleteTarget] = React.useState<Sale | null>(null)

  const customerMap = React.useMemo(
    () => new Map(store.customers.map((c) => [c.id, c])),
    [store.customers],
  )

  const itemsBySaleId = React.useMemo(() => {
    const map = new Map<string, SaleItem[]>()
    for (const item of store.saleItems) {
      const list = map.get(item.saleId)
      if (list) {
        list.push(item)
      } else {
        map.set(item.saleId, [item])
      }
    }
    return map
  }, [store.saleItems])

  const allRows = React.useMemo<SaleListRow[]>(() => {
    return store.sales
      .map((sale) => {
        const items = itemsBySaleId.get(sale.id) ?? []
        const customerName =
          customerMap.get(sale.customerId)?.name ?? sale.customerId
        const totals = saleTotals(items)
        const settlement = saleSettlementState(store, sale.id)
        const lockReason = saleLockReason(store, sale.id)
        return {
          sale,
          customerName,
          items,
          totals,
          settlement,
          lockReason,
        }
      })
      .sort((a, b) => {
        const dateCmp = b.sale.saleDate.localeCompare(a.sale.saleDate)
        if (dateCmp !== 0) return dateCmp
        return b.sale.id.localeCompare(a.sale.id)
      })
  }, [store, itemsBySaleId, customerMap])

  const filteredRows = React.useMemo(() => {
    const normQuery = normalizeVietnamese(search)
    return allRows.filter((row) => {
      if (customerId && row.sale.customerId !== customerId) return false
      if (supplierId && !row.items.some((i) => i.supplierId === supplierId)) {
        return false
      }
      if (seafoodId && !row.items.some((i) => i.seafoodId === seafoodId)) {
        return false
      }
      if (
        dateRange &&
        (row.sale.saleDate < dateRange.from || row.sale.saleDate > dateRange.to)
      ) {
        return false
      }
      if (settlementFilter !== 'all' && row.settlement !== settlementFilter) {
        return false
      }
      if (normQuery) {
        const matchesId = normalizeVietnamese(row.sale.id).includes(normQuery)
        const matchesCustomer = normalizeVietnamese(row.customerName).includes(
          normQuery,
        )
        if (!matchesId && !matchesCustomer) return false
      }
      return true
    })
  }, [
    allRows,
    customerId,
    supplierId,
    seafoodId,
    dateRange,
    settlementFilter,
    search,
  ])

  const handleResetFilters = () => {
    setCustomerId(null)
    setSupplierId(null)
    setSeafoodId(null)
    setDateRange(null)
    setSettlementFilter('all')
    setSearch('')
  }

  const handleConfirmDelete = () => {
    if (!deleteTarget) return
    const targetId = deleteTarget.id
    try {
      store.deleteSale(targetId)
      toast.success(`Đã xóa phiếu ${targetId}`)
      setDeleteTarget(null)
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : `Không thể xóa phiếu ${targetId}`,
      )
    }
  }

  const renderRowActions = (row: SaleListRow) => {
    const id = row.sale.id
    return (
      <div className="inline-flex items-center justify-end gap-1">
        <Button
          variant="ghost"
          size="icon-sm"
          asChild
          aria-label={`Xem phiếu ${id}`}
          className="cursor-pointer text-muted-foreground hover:text-foreground"
        >
          <Link to={`/sales/${id}`}>
            <Eye className="size-4" />
          </Link>
        </Button>

        {row.lockReason ? (
          <Tooltip>
            <TooltipTrigger asChild>
              <span className="inline-flex" tabIndex={0}>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-sm"
                  disabled
                  aria-label={`Sửa phiếu ${id}`}
                  className="pointer-events-none"
                >
                  <Pencil className="size-4" />
                </Button>
              </span>
            </TooltipTrigger>
            <TooltipContent>{row.lockReason}</TooltipContent>
          </Tooltip>
        ) : (
          <Button
            variant="ghost"
            size="icon-sm"
            asChild
            aria-label={`Sửa phiếu ${id}`}
            className="cursor-pointer text-muted-foreground hover:text-foreground"
          >
            <Link to={`/sales/${id}?edit=1`}>
              <Pencil className="size-4" />
            </Link>
          </Button>
        )}

        {row.lockReason ? (
          <Tooltip>
            <TooltipTrigger asChild>
              <span className="inline-flex" tabIndex={0}>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-sm"
                  disabled
                  aria-label={`Xóa phiếu ${id}`}
                  className="pointer-events-none"
                >
                  <Trash2 className="size-4" />
                </Button>
              </span>
            </TooltipTrigger>
            <TooltipContent>{row.lockReason}</TooltipContent>
          </Tooltip>
        ) : (
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            aria-label={`Xóa phiếu ${id}`}
            onClick={() => setDeleteTarget(row.sale)}
            className="cursor-pointer text-muted-foreground hover:text-destructive"
          >
            <Trash2 className="size-4" />
          </Button>
        )}
      </div>
    )
  }

  const columns: DataTableColumn<SaleListRow>[] = [
    {
      key: 'id',
      header: 'Mã phiếu',
      cell: (row) => (
        <Link
          to={`/sales/${row.sale.id}`}
          className="font-medium text-primary hover:underline tabular-nums"
        >
          {row.sale.id}
        </Link>
      ),
    },
    {
      key: 'saleDate',
      header: 'Ngày',
      cell: (row) => (
        <span className="whitespace-nowrap tabular-nums">
          {formatDate(row.sale.saleDate)}
        </span>
      ),
    },
    {
      key: 'customer',
      header: 'Khách hàng',
      cell: (row) => (
        <span className="font-medium text-foreground">{row.customerName}</span>
      ),
    },
    {
      key: 'items',
      header: 'Số dòng',
      align: 'right',
      cell: (row) => <span className="tabular-nums">{row.items.length}</span>,
    },
    {
      key: 'sold',
      header: 'Tổng bán',
      align: 'right',
      cell: (row) => (
        <span className="whitespace-nowrap tabular-nums">
          {formatQuantity(row.totals.sold)}
        </span>
      ),
    },
    {
      key: 'dead',
      header: 'Tổng chết',
      align: 'right',
      cell: (row) => (
        <span
          className={cn(
            'whitespace-nowrap tabular-nums',
            row.totals.dead > 0 && 'font-medium text-[var(--warning)]',
          )}
        >
          {formatQuantity(row.totals.dead)}
        </span>
      ),
    },
    {
      key: 'amount',
      header: 'Thành tiền',
      align: 'right',
      cell: (row) => (
        <span className="font-semibold whitespace-nowrap text-foreground tabular-nums">
          {formatVnd(row.totals.amount)}
        </span>
      ),
    },
    {
      key: 'settlement',
      header: 'Trạng thái',
      cell: (row) => (
        <StatusBadge
          tone={SETTLEMENT_TONE[row.settlement]}
          icon={SETTLEMENT_ICON[row.settlement]}
        >
          {labels.settlement[row.settlement]}
        </StatusBadge>
      ),
    },
    {
      key: 'actions',
      header: 'Thao tác',
      align: 'right',
      cell: renderRowActions,
    },
  ]

  return (
    <TooltipProvider delayDuration={0}>
      <div className="space-y-5">
        <PageHeader
          title="Phiếu khách"
          description="Quản lý phiếu bán hải sản theo ngày, theo dõi hàng chết và trạng thái chốt bảng kê."
          actions={
            <Button asChild className="cursor-pointer">
              <Link to="/sales/create">
                <Plus className="size-4" />
                <span>Tạo phiếu</span>
              </Link>
            </Button>
          }
        />

        {demoState === 'loading' ? (
          <LoadingSkeleton variant="table" />
        ) : demoState === 'error' ? (
          <ErrorState onRetry={() => setSearchParams({})} />
        ) : demoState === 'empty' ? (
          <EmptyState
            title="Chưa có phiếu khách nào"
            description="Tạo phiếu khách mới để bắt đầu ghi nhận sản lượng bán theo ngày."
            action={
              <Button asChild className="cursor-pointer">
                <Link to="/sales/create">
                  <Plus className="size-4" />
                  <span>Tạo phiếu</span>
                </Link>
              </Button>
            }
          />
        ) : (
          <>
            <FilterBar onReset={handleResetFilters}>
              <div className="w-full sm:min-w-[180px] sm:flex-1 lg:max-w-[210px]">
                <CustomerCombobox
                  value={customerId}
                  onChange={setCustomerId}
                  includeInactive
                  placeholder="Tất cả khách hàng"
                />
              </div>

              <div className="w-full sm:min-w-[170px] sm:flex-1 lg:max-w-[190px]">
                <SupplierCombobox
                  value={supplierId}
                  onChange={setSupplierId}
                  includeInactive
                  placeholder="Tất cả xưởng"
                />
              </div>

              <div className="w-full sm:min-w-[170px] sm:flex-1 lg:max-w-[190px]">
                <SeafoodCombobox
                  value={seafoodId}
                  onChange={setSeafoodId}
                  includeInactive
                  placeholder="Tất cả hải sản"
                />
              </div>

              <DateRangePicker
                value={dateRange}
                onChange={setDateRange}
                presets
              />

              <Select
                value={settlementFilter}
                onValueChange={(v) =>
                  setSettlementFilter(v as 'all' | SettlementState)
                }
              >
                <SelectTrigger
                  aria-label="Lọc trạng thái chốt"
                  className="w-full cursor-pointer bg-card sm:w-44"
                >
                  <SelectValue placeholder="Trạng thái" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">Tất cả trạng thái</SelectItem>
                  <SelectItem value="OPEN">{labels.settlement.OPEN}</SelectItem>
                  <SelectItem value="CLOSED">
                    {labels.settlement.CLOSED}
                  </SelectItem>
                  <SelectItem value="SETTLED">
                    {labels.settlement.SETTLED}
                  </SelectItem>
                </SelectContent>
              </Select>

              <SearchInput
                value={search}
                onChange={setSearch}
                placeholder="Tìm mã phiếu, khách hàng…"
                aria-label="Tìm mã phiếu hoặc khách hàng"
                className="w-full sm:w-60"
              />
            </FilterBar>

            <DataTable
              columns={columns}
              rows={filteredRows}
              getRowId={(row) => row.sale.id}
              empty={
                <EmptyState
                  title="Không tìm thấy phiếu khách phù hợp"
                  description="Thử thay đổi điều kiện lọc hoặc từ khóa tìm kiếm."
                  action={
                    <Button
                      type="button"
                      variant="outline"
                      onClick={handleResetFilters}
                      className="cursor-pointer"
                    >
                      <RotateCcw className="size-4" />
                      <span>Xóa lọc</span>
                    </Button>
                  }
                />
              }
              mobileCard={(row) => (
                <div className="space-y-3 rounded-xl border border-border bg-card p-4">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0 space-y-0.5">
                      <div className="flex items-center gap-2">
                        <Link
                          to={`/sales/${row.sale.id}`}
                          className="font-semibold text-primary hover:underline tabular-nums"
                        >
                          {row.sale.id}
                        </Link>
                        <span className="text-xs text-muted-foreground tabular-nums">
                          {formatDate(row.sale.saleDate)}
                        </span>
                      </div>
                      <p className="truncate text-sm font-medium text-foreground">
                        {row.customerName}
                      </p>
                    </div>
                    <StatusBadge
                      tone={SETTLEMENT_TONE[row.settlement]}
                      icon={SETTLEMENT_ICON[row.settlement]}
                    >
                      {labels.settlement[row.settlement]}
                    </StatusBadge>
                  </div>

                  <div className="grid grid-cols-2 gap-2 rounded-lg bg-muted/40 p-2.5 text-xs">
                    <div>
                      <span className="text-muted-foreground">Số dòng: </span>
                      <span className="font-medium text-foreground tabular-nums">
                        {row.items.length}
                      </span>
                    </div>
                    <div className="text-right">
                      <span className="text-muted-foreground">Tổng bán: </span>
                      <span className="font-medium text-foreground tabular-nums">
                        {formatQuantity(row.totals.sold)}
                      </span>
                    </div>
                    <div>
                      <span className="text-muted-foreground">Tổng chết: </span>
                      <span
                        className={cn(
                          'font-medium tabular-nums',
                          row.totals.dead > 0
                            ? 'text-[var(--warning)]'
                            : 'text-foreground',
                        )}
                      >
                        {formatQuantity(row.totals.dead)}
                      </span>
                    </div>
                    <div className="text-right">
                      <span className="text-muted-foreground">Thành tiền: </span>
                      <span className="font-semibold text-foreground tabular-nums">
                        {formatVnd(row.totals.amount)}
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-2 border-t border-border pt-2.5">
                    {row.lockReason ? (
                      <span className="min-w-0 truncate text-xs text-muted-foreground">
                        {row.lockReason}
                      </span>
                    ) : (
                      <span />
                    )}
                    {renderRowActions(row)}
                  </div>
                </div>
              )}
            />
          </>
        )}

        <DeleteDialog
          open={Boolean(deleteTarget)}
          onOpenChange={(open) => {
            if (!open) setDeleteTarget(null)
          }}
          itemName={deleteTarget?.id ?? ''}
          blockedReason={
            deleteTarget
              ? (saleLockReason(store, deleteTarget.id) ?? undefined)
              : undefined
          }
          onConfirm={handleConfirmDelete}
        />
      </div>
    </TooltipProvider>
  )
}
