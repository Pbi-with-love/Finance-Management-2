import * as React from 'react'
import {
  Link,
  useBlocker,
  useNavigate,
  useParams,
  useSearchParams,
} from 'react-router'
import {
  ArrowLeft,
  CheckCircle2,
  Clock,
  Lock,
  Pencil,
  Trash2,
  type LucideIcon,
} from 'lucide-react'
import { toast } from 'sonner'
import { ConfirmDialog } from '@/components/shared/ConfirmDialog'
import { DataTable, type DataTableColumn } from '@/components/shared/DataTable'
import { DeleteDialog } from '@/components/shared/DeleteDialog'
import { EmptyState } from '@/components/shared/EmptyState'
import { ErrorState } from '@/components/shared/ErrorState'
import {
  FinancialSummary,
  type FinancialSummaryItem,
} from '@/components/shared/FinancialSummary'
import { LoadingSkeleton } from '@/components/shared/LoadingSkeleton'
import { PageHeader } from '@/components/shared/PageHeader'
import {
  StatusBadge,
  type StatusBadgeTone,
} from '@/components/shared/StatusBadge'
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import {
  findDailyPrice,
  lineAmount,
  netQuantity,
  saleSettlementState,
} from '@/lib/calc'
import {
  formatDate,
  formatDateLong,
  formatQuantity,
  formatVnd,
  labels,
} from '@/lib/format'
import { cn } from '@/lib/utils'
import { useDemoState, useStore, type SaleInput } from '@/mock/store'
import type { SaleItem, SettlementState } from '@/mock/types'
import { createEmptySaleDraftItem, SaleForm } from './SaleForm'
import { saleLockReason, saleTotals } from './saleLogic'

interface DetailItemRow {
  item: SaleItem
  index: number
  seafoodName: string
  categoryLabel: string
  supplierName: string
  net: number
  amount: number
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

export default function SaleDetailPage() {
  const { id } = useParams<{ id: string }>()
  const navigate = useNavigate()
  const [searchParams, setSearchParams] = useSearchParams()
  const store = useStore()
  const demoState = useDemoState()

  const sale = React.useMemo(
    () => (id ? store.sales.find((s) => s.id === id) : undefined),
    [store.sales, id],
  )

  const lockReason = React.useMemo(
    () => (sale ? saleLockReason(store, sale.id) : null),
    [store, sale],
  )

  const wantsEditFromQuery = searchParams.get('edit') === '1'
  const [isEditing, setIsEditing] = React.useState(
    () => wantsEditFromQuery && Boolean(sale) && lockReason === null,
  )
  const [isDirty, setIsDirty] = React.useState(false)
  const [deleteOpen, setDeleteOpen] = React.useState(false)
  const [cancelEditOpen, setCancelEditOpen] = React.useState(false)
  const bypassBlockerRef = React.useRef(false)

  React.useEffect(() => {
    if (wantsEditFromQuery && sale && !lockReason) {
      setIsEditing(true)
    }
  }, [wantsEditFromQuery, sale, lockReason])

  React.useEffect(() => {
    if (lockReason && isEditing) {
      setIsEditing(false)
    }
  }, [lockReason, isEditing])

  const blocker = useBlocker(
    ({ currentLocation, nextLocation }) =>
      isEditing &&
      isDirty &&
      !bypassBlockerRef.current &&
      currentLocation.pathname !== nextLocation.pathname,
  )

  React.useEffect(() => {
    if (!isEditing || !isDirty) return
    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault()
    }
    window.addEventListener('beforeunload', handleBeforeUnload)
    return () => window.removeEventListener('beforeunload', handleBeforeUnload)
  }, [isEditing, isDirty])

  const items = React.useMemo(
    () => (sale ? store.saleItems.filter((i) => i.saleId === sale.id) : []),
    [store.saleItems, sale],
  )

  const customer = React.useMemo(
    () =>
      sale ? store.customers.find((c) => c.id === sale.customerId) : undefined,
    [store.customers, sale],
  )

  const seafoodMap = React.useMemo(
    () => new Map(store.seafood.map((s) => [s.id, s])),
    [store.seafood],
  )

  const supplierMap = React.useMemo(
    () => new Map(store.suppliers.map((s) => [s.id, s])),
    [store.suppliers],
  )

  const detailRows = React.useMemo<DetailItemRow[]>(() => {
    return items.map((item, idx) => {
      const sf = seafoodMap.get(item.seafoodId)
      const sup = supplierMap.get(item.supplierId)
      const net = netQuantity(item.soldQuantity, item.deadQuantity)
      return {
        item,
        index: idx + 1,
        seafoodName: sf?.name ?? item.seafoodId,
        categoryLabel: sf ? labels.category[sf.category] : '',
        supplierName: sup?.name ?? item.supplierId,
        net,
        amount: lineAmount(net, item.unitPrice),
      }
    })
  }, [items, seafoodMap, supplierMap])

  const totals = React.useMemo(() => saleTotals(items), [items])

  const settlementState = React.useMemo(
    () => (sale ? saleSettlementState(store, sale.id) : 'OPEN'),
    [store, sale],
  )

  const editInitialValue = React.useMemo(() => {
    if (!sale) return undefined
    return {
      customerId: sale.customerId,
      saleDate: sale.saleDate,
      note: sale.note,
      items: items.map((item) => {
        const match = findDailyPrice(store.dailyPrices, {
          seafoodId: item.seafoodId,
          customerId: sale.customerId,
          date: sale.saleDate,
        })
        return {
          ...createEmptySaleDraftItem(),
          seafoodId: item.seafoodId,
          supplierId: item.supplierId,
          soldQuantity: item.soldQuantity,
          deadQuantity: item.deadQuantity,
          unitPrice: item.unitPrice,
          suggestedPrice: match?.unitPrice ?? null,
          priceSource: 'MANUAL' as const,
        }
      }),
    }
  }, [sale, items, store.dailyPrices])

  const clearEditParam = () => {
    if (searchParams.has('edit')) {
      const next = new URLSearchParams(searchParams)
      next.delete('edit')
      setSearchParams(next, { replace: true })
    }
  }

  const handleSaveEdit = (input: SaleInput) => {
    if (!sale) return
    store.updateSale(sale.id, input)
    toast.success(`Đã cập nhật phiếu ${sale.id}`)
    setIsDirty(false)
    setIsEditing(false)
    clearEditParam()
  }

  const handleCancelEdit = () => {
    if (isDirty) {
      setCancelEditOpen(true)
      return
    }
    setIsEditing(false)
    clearEditParam()
  }

  const handleConfirmDelete = () => {
    if (!sale) return
    try {
      store.deleteSale(sale.id)
      toast.success(`Đã xóa phiếu ${sale.id}`)
      bypassBlockerRef.current = true
      navigate('/sales')
    } catch (err) {
      toast.error(
        err instanceof Error ? err.message : `Không thể xóa phiếu ${sale.id}`,
      )
    }
  }

  if (demoState === 'loading') {
    return (
      <div className="space-y-6">
        <PageHeader title={id ? `Phiếu ${id}` : 'Chi tiết phiếu'} />
        <LoadingSkeleton variant="form" />
      </div>
    )
  }

  if (demoState === 'error') {
    return (
      <div className="space-y-6">
        <PageHeader title={id ? `Phiếu ${id}` : 'Chi tiết phiếu'} />
        <ErrorState onRetry={() => setSearchParams({})} />
      </div>
    )
  }

  if (demoState === 'empty') {
    return (
      <div className="space-y-6">
        <PageHeader title={id ? `Phiếu ${id}` : 'Chi tiết phiếu'} />
        <EmptyState
          title="Chưa có dữ liệu phiếu"
          description="Không có dòng hải sản nào được ghi nhận."
          action={
            <Button asChild variant="outline" className="cursor-pointer">
              <Link to="/sales">
                <ArrowLeft className="size-4" />
                <span>Quay lại danh sách</span>
              </Link>
            </Button>
          }
        />
      </div>
    )
  }

  if (!sale) {
    return (
      <div className="space-y-6">
        <PageHeader title="Chi tiết phiếu" />
        <ErrorState
          title="Không tìm thấy phiếu khách"
          description={`Phiếu "${id ?? ''}" không tồn tại hoặc đã bị xóa.`}
        />
        <div className="flex justify-center">
          <Button asChild variant="outline" className="cursor-pointer">
            <Link to="/sales">
              <ArrowLeft className="size-4" />
              <span>Quay lại danh sách phiếu</span>
            </Link>
          </Button>
        </div>
      </div>
    )
  }

  const summaryItems: FinancialSummaryItem[] = [
    {
      label: 'Tổng bán',
      value: formatQuantity(totals.sold),
    },
    {
      label: 'Tổng chết',
      value: formatQuantity(totals.dead),
      tone: totals.dead > 0 ? 'warning' : 'default',
    },
    {
      label: 'Tổng tính tiền (kg)',
      value: formatQuantity(totals.net),
    },
    {
      label: 'Khách phải trả',
      value: formatVnd(totals.amount),
      tone: 'success',
    },
  ]

  const columns: DataTableColumn<DetailItemRow>[] = [
    {
      key: 'index',
      header: '#',
      cell: (row) => (
        <span className="text-muted-foreground tabular-nums">{row.index}</span>
      ),
    },
    {
      key: 'seafood',
      header: 'Hải sản',
      cell: (row) => (
        <div className="min-w-0">
          <span className="font-medium text-foreground">{row.seafoodName}</span>
          {row.categoryLabel ? (
            <span className="ml-2 text-xs text-muted-foreground">
              {row.categoryLabel}
            </span>
          ) : null}
        </div>
      ),
    },
    {
      key: 'supplier',
      header: 'Xưởng',
      cell: (row) => <span>{row.supplierName}</span>,
    },
    {
      key: 'sold',
      header: 'SL bán',
      align: 'right',
      cell: (row) => (
        <span className="whitespace-nowrap tabular-nums">
          {formatQuantity(row.item.soldQuantity)}
        </span>
      ),
    },
    {
      key: 'dead',
      header: 'SL chết',
      align: 'right',
      cell: (row) => (
        <span
          className={cn(
            'whitespace-nowrap tabular-nums',
            row.item.deadQuantity > 0 && 'font-medium text-[var(--warning)]',
          )}
        >
          {formatQuantity(row.item.deadQuantity)}
        </span>
      ),
    },
    {
      key: 'net',
      header: 'Tính tiền',
      align: 'right',
      cell: (row) => (
        <span className="whitespace-nowrap font-medium tabular-nums">
          {formatQuantity(row.net)}
        </span>
      ),
    },
    {
      key: 'unitPrice',
      header: 'Đơn giá',
      align: 'right',
      cell: (row) => (
        <span className="whitespace-nowrap tabular-nums">
          {formatVnd(row.item.unitPrice)}
        </span>
      ),
    },
    {
      key: 'amount',
      header: 'Thành tiền',
      align: 'right',
      cell: (row) => (
        <span className="font-semibold whitespace-nowrap text-foreground tabular-nums">
          {formatVnd(row.amount)}
        </span>
      ),
    },
  ]

  if (isEditing && !lockReason && editInitialValue) {
    return (
      <div className="space-y-6">
        <PageHeader
          title={`Sửa phiếu ${sale.id}`}
          description={`${customer?.name ?? sale.customerId} • ${formatDate(sale.saleDate)}`}
        />

        <SaleForm
          mode="edit"
          initialValue={editInitialValue}
          stickyBottomClassName="bottom-16 lg:bottom-0"
          submitLabel="Lưu"
          showSaveAndNew={false}
          onSubmit={(input) => handleSaveEdit(input)}
          onCancel={handleCancelEdit}
          onDirtyChange={setIsDirty}
        />

        <ConfirmDialog
          open={cancelEditOpen}
          onOpenChange={setCancelEditOpen}
          title="Hủy chỉnh sửa?"
          description="Các thay đổi chưa lưu trên phiếu sẽ bị mất."
          confirmLabel="Hủy thay đổi"
          tone="destructive"
          onConfirm={() => {
            setCancelEditOpen(false)
            setIsDirty(false)
            setIsEditing(false)
            clearEditParam()
          }}
        />

        <ConfirmDialog
          open={blocker.state === 'blocked'}
          onOpenChange={(open) => {
            if (!open && blocker.state === 'blocked') {
              blocker.reset()
            }
          }}
          title="Rời khỏi trang?"
          description="Thay đổi trên phiếu chưa được lưu. Bạn có chắc chắn muốn rời đi?"
          confirmLabel="Rời trang"
          tone="destructive"
          onConfirm={() => {
            if (blocker.state === 'blocked') {
              blocker.proceed()
            }
          }}
        />
      </div>
    )
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title={`Phiếu ${sale.id}`}
        description={`${customer?.name ?? sale.customerId} • ${formatDateLong(sale.saleDate)}`}
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <StatusBadge
              tone={SETTLEMENT_TONE[settlementState]}
              icon={SETTLEMENT_ICON[settlementState]}
            >
              {labels.settlement[settlementState]}
            </StatusBadge>
            {!lockReason ? (
              <>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setIsEditing(true)}
                  className="cursor-pointer"
                >
                  <Pencil className="size-4" />
                  <span>Sửa</span>
                </Button>
                <Button
                  type="button"
                  variant="destructive"
                  onClick={() => setDeleteOpen(true)}
                  className="cursor-pointer"
                >
                  <Trash2 className="size-4" />
                  <span>Xóa</span>
                </Button>
              </>
            ) : null}
          </div>
        }
      />

      {lockReason ? (
        <Alert className="border-[var(--warning)]/40 bg-[var(--warning-bg)]/40 text-foreground">
          <Lock className="size-4 text-[var(--warning)]" />
          <AlertTitle>Phiếu đã bị khóa chỉnh sửa</AlertTitle>
          <AlertDescription className="text-foreground/80">
            {lockReason}
          </AlertDescription>
        </Alert>
      ) : null}

      <div className="flex flex-col gap-6 lg:flex-row lg:items-start">
        <div className="min-w-0 flex-1 space-y-6">
          {/* Header details card */}
          <section
            aria-labelledby="detail-info-heading"
            className="rounded-xl border border-border bg-card p-4 md:p-5"
          >
            <h2
              id="detail-info-heading"
              className="mb-3 text-section-title text-foreground"
            >
              Thông tin chung
            </h2>
            <dl className="grid grid-cols-1 gap-4 text-sm sm:grid-cols-2">
              <div>
                <dt className="text-xs text-muted-foreground">Khách hàng</dt>
                <dd className="mt-0.5 font-medium text-foreground">
                  {customer?.name ?? sale.customerId}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-muted-foreground">Ngày bán</dt>
                <dd className="mt-0.5 font-medium text-foreground tabular-nums">
                  {formatDate(sale.saleDate)}
                </dd>
              </div>
              <div className="sm:col-span-2">
                <dt className="text-xs text-muted-foreground">Ghi chú</dt>
                <dd className="mt-0.5 text-foreground">
                  {sale.note ? (
                    sale.note
                  ) : (
                    <span className="text-muted-foreground">
                      Không có ghi chú
                    </span>
                  )}
                </dd>
              </div>
            </dl>
          </section>

          {/* Items table */}
          <section aria-labelledby="detail-items-heading" className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h2
                id="detail-items-heading"
                className="text-section-title text-foreground"
              >
                Chi tiết mặt hàng
              </h2>
              <span className="rounded-full bg-secondary px-2.5 py-0.5 text-xs font-medium text-secondary-foreground tabular-nums">
                {detailRows.length} dòng
              </span>
            </div>

            <DataTable
              columns={columns}
              rows={detailRows}
              getRowId={(row) => row.item.id}
              mobileCard={(row) => (
                <div className="space-y-2.5 rounded-xl border border-border bg-card p-4">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="font-medium text-foreground">
                        #{row.index} · {row.seafoodName}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        {row.supplierName}
                      </p>
                    </div>
                    <p className="shrink-0 font-semibold text-foreground tabular-nums">
                      {formatVnd(row.amount)}
                    </p>
                  </div>

                  <div className="grid grid-cols-2 gap-2 rounded-lg bg-muted/40 p-2.5 text-xs">
                    <div>
                      <span className="text-muted-foreground">SL bán: </span>
                      <span className="font-medium text-foreground tabular-nums">
                        {formatQuantity(row.item.soldQuantity)}
                      </span>
                    </div>
                    <div className="text-right">
                      <span className="text-muted-foreground">SL chết: </span>
                      <span
                        className={cn(
                          'font-medium tabular-nums',
                          row.item.deadQuantity > 0
                            ? 'text-[var(--warning)]'
                            : 'text-foreground',
                        )}
                      >
                        {formatQuantity(row.item.deadQuantity)}
                      </span>
                    </div>
                    <div>
                      <span className="text-muted-foreground">Tính tiền: </span>
                      <span className="font-medium text-foreground tabular-nums">
                        {formatQuantity(row.net)}
                      </span>
                    </div>
                    <div className="text-right">
                      <span className="text-muted-foreground">Đơn giá: </span>
                      <span className="font-medium text-foreground tabular-nums">
                        {formatVnd(row.item.unitPrice)}
                      </span>
                    </div>
                  </div>
                </div>
              )}
            />
          </section>
        </div>

        {/* Sticky summary panel */}
        <aside
          aria-label="Tổng kết phiếu"
          className="space-y-4 lg:sticky lg:top-20 lg:w-80 lg:shrink-0"
        >
          <div className="space-y-4 rounded-xl border border-border bg-card p-4">
            <h2 className="text-section-title text-foreground">Tổng kết</h2>
            <FinancialSummary items={summaryItems} layout="stack" />
            <Button
              asChild
              variant="outline"
              className="w-full cursor-pointer"
            >
              <Link to="/sales">
                <ArrowLeft className="size-4" />
                <span>Danh sách phiếu khách</span>
              </Link>
            </Button>
          </div>
        </aside>
      </div>

      <DeleteDialog
        open={deleteOpen}
        onOpenChange={setDeleteOpen}
        itemName={sale.id}
        blockedReason={lockReason ?? undefined}
        onConfirm={handleConfirmDelete}
      />
    </div>
  )
}
