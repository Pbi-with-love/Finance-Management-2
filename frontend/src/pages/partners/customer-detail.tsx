import { useMemo, useState, type FormEvent } from 'react'
import { ArrowLeft, Pencil } from 'lucide-react'
import { Link, useLocation, useNavigate, useParams } from 'react-router'
import { toast } from 'sonner'
import { ConfirmDialog } from '@/components/shared/ConfirmDialog'
import { DataTable, type DataTableColumn } from '@/components/shared/DataTable'
import {
  DateRangePicker,
  type DateRangeValue,
} from '@/components/shared/DateRangePicker'
import { EmptyState } from '@/components/shared/EmptyState'
import { ErrorState } from '@/components/shared/ErrorState'
import { FinancialSummary } from '@/components/shared/FinancialSummary'
import { LoadingSkeleton } from '@/components/shared/LoadingSkeleton'
import { PageHeader } from '@/components/shared/PageHeader'
import {
  StatusBadge,
  type StatusBadgeTone,
} from '@/components/shared/StatusBadge'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  findDailyPrice,
  lineAmount,
  netQuantity,
} from '@/lib/calc'
import { onEntryKeyDown } from '@/lib/entryNav'
import { formatDate, formatVnd, labels } from '@/lib/format'
import { useDemoState, useStore } from '@/mock/store'
import type {
  DailyPrice,
  Sale,
  Statement,
  StatementStatus,
} from '@/mock/types'
import { customerStats, outstandingByCustomer } from '../dashboard/metrics'
import { DefaultSupplierField } from './DefaultSupplierField'

const STATEMENT_TONE: Record<StatementStatus, StatusBadgeTone> = {
  CLOSED: 'info',
  SETTLED: 'success',
  CANCELLED: 'neutral',
}

function inRange(date: string, range: DateRangeValue | null): boolean {
  if (!range) return true
  return date >= range.from && date <= range.to
}

export default function CustomerDetailPage() {
  const { id } = useParams()
  const store = useStore()
  const demo = useDemoState()
  const navigate = useNavigate()
  const location = useLocation()

  const [range, setRange] = useState<DateRangeValue | null>(null)
  const [editOpen, setEditOpen] = useState(false)
  const [editName, setEditName] = useState('')
  const [editDefaultSupplierId, setEditDefaultSupplierId] = useState<
    string | null
  >(null)
  const [editError, setEditError] = useState<string | null>(null)
  const [deactivateOpen, setDeactivateOpen] = useState(false)

  const customer = useMemo(
    () => store.customers.find((c) => c.id === id) ?? null,
    [store.customers, id],
  )

  const seafoodMap = useMemo(
    () => new Map(store.seafood.map((sf) => [sf.id, sf])),
    [store.seafood],
  )

  const saleTotalsById = useMemo(() => {
    const totals = new Map<string, number>()
    for (const item of store.saleItems) {
      const amount = lineAmount(
        netQuantity(item.soldQuantity, item.deadQuantity),
        item.unitPrice,
      )
      totals.set(item.saleId, (totals.get(item.saleId) ?? 0) + amount)
    }
    return totals
  }, [store.saleItems])

  const outstanding = useMemo(() => {
    if (!customer) return 0
    return outstandingByCustomer(store).get(customer.id) ?? 0
  }, [store, customer])

  const stats = useMemo(() => {
    if (!customer) return { salesCount: 0, lastSaleDate: null }
    return customerStats(store, customer.id)
  }, [store, customer])

  const customerSales = useMemo(() => {
    if (!customer) return []
    return store.sales
      .filter(
        (s) => s.customerId === customer.id && inRange(s.saleDate, range),
      )
      .sort((a, b) => {
        if (a.saleDate !== b.saleDate) {
          return b.saleDate.localeCompare(a.saleDate)
        }
        return b.id.localeCompare(a.id)
      })
  }, [store.sales, customer, range])

  const customerPrices = useMemo(() => {
    if (!customer) return []
    return store.dailyPrices
      .filter(
        (p) => p.customerId === customer.id && inRange(p.priceDate, range),
      )
      .sort((a, b) => {
        if (a.priceDate !== b.priceDate) {
          return b.priceDate.localeCompare(a.priceDate)
        }
        const nameA = seafoodMap.get(a.seafoodId)?.name ?? a.seafoodId
        const nameB = seafoodMap.get(b.seafoodId)?.name ?? b.seafoodId
        return nameA.localeCompare(nameB, 'vi')
      })
  }, [store.dailyPrices, customer, range, seafoodMap])

  const customerStatements = useMemo(() => {
    if (!customer) return []
    return store.statements
      .filter((st) => st.type === 'CUSTOMER' && st.customerId === customer.id)
      .sort((a, b) => {
        if (a.endDate !== b.endDate) {
          return b.endDate.localeCompare(a.endDate)
        }
        return b.id.localeCompare(a.id)
      })
  }, [store.statements, customer])

  if (demo === 'loading') {
    return (
      <div className="space-y-6">
        <PageHeader title="Chi tiết khách hàng" />
        <LoadingSkeleton variant="cards" rows={3} />
        <LoadingSkeleton variant="table" />
      </div>
    )
  }

  if (demo === 'empty') {
    return (
      <div className="space-y-6">
        <PageHeader title="Chi tiết khách hàng" />
        <EmptyState
          title="Chưa có dữ liệu khách hàng"
          description="Khách hàng này chưa có phát sinh giao dịch nào."
          action={
            <Button asChild variant="outline" className="cursor-pointer">
              <Link to="/partners">
                <ArrowLeft className="size-4" aria-hidden="true" />
                Quay lại danh sách đối tác
              </Link>
            </Button>
          }
        />
      </div>
    )
  }

  if (demo === 'error') {
    return (
      <div className="space-y-6">
        <PageHeader title="Chi tiết khách hàng" />
        <ErrorState
          onRetry={() => navigate(location.pathname, { replace: true })}
        />
      </div>
    )
  }

  if (!customer) {
    return (
      <div className="space-y-6">
        <PageHeader
          title="Chi tiết khách hàng"
          actions={
            <Button asChild variant="outline" className="cursor-pointer">
              <Link to="/partners">
                <ArrowLeft className="size-4" aria-hidden="true" />
                Quay lại danh sách đối tác
              </Link>
            </Button>
          }
        />
        <ErrorState
          title="Không tìm thấy khách hàng"
          description="Khách hàng không tồn tại hoặc mã định danh không hợp lệ."
        />
        <div className="flex justify-center">
          <Button asChild variant="outline" className="cursor-pointer">
            <Link to="/partners">Quay lại danh sách đối tác</Link>
          </Button>
        </div>
      </div>
    )
  }

  const openEdit = () => {
    setEditName(customer.name)
    setEditDefaultSupplierId(customer.defaultSupplierId ?? null)
    setEditError(null)
    setEditOpen(true)
  }

  const handleEditSubmit = (e: FormEvent) => {
    e.preventDefault()
    try {
      store.updateCustomer(customer.id, {
        name: editName,
        defaultSupplierId: editDefaultSupplierId,
      })
      setEditOpen(false)
      setEditError(null)
      toast.success('Đã cập nhật khách hàng')
    } catch (err) {
      setEditError(
        err instanceof Error ? err.message : 'Không thể cập nhật khách hàng',
      )
    }
  }

  const handleReactivate = () => {
    store.setCustomerActive(customer.id, true)
    toast.success(`Đã kích hoạt lại khách hàng "${customer.name}"`)
  }

  const handleConfirmDeactivate = () => {
    store.setCustomerActive(customer.id, false)
    setDeactivateOpen(false)
    toast.success(`Đã ngừng hoạt động khách hàng "${customer.name}"`)
  }

  const saleColumns: DataTableColumn<Sale>[] = [
    {
      key: 'id',
      header: 'Mã phiếu',
      cell: (sale) => (
        <Link
          to={`/sales/${sale.id}`}
          onClick={(e) => e.stopPropagation()}
          className="font-mono text-xs font-medium text-primary hover:underline"
        >
          {sale.id}
        </Link>
      ),
    },
    {
      key: 'saleDate',
      header: 'Ngày bán',
      className: 'tabular-nums',
      cell: (sale) => formatDate(sale.saleDate),
    },
    {
      key: 'netAmount',
      header: 'Thành tiền thuần',
      align: 'right',
      cell: (sale) => formatVnd(saleTotalsById.get(sale.id) ?? 0),
    },
  ]

  const priceColumns: DataTableColumn<DailyPrice>[] = [
    {
      key: 'priceDate',
      header: 'Ngày',
      className: 'tabular-nums',
      cell: (p) => formatDate(p.priceDate),
    },
    {
      key: 'seafood',
      header: 'Hải sản',
      cell: (p) => (
        <span className="font-medium text-foreground">
          {seafoodMap.get(p.seafoodId)?.name ?? p.seafoodId}
        </span>
      ),
    },
    {
      key: 'customerPrice',
      header: 'Giá riêng khách',
      align: 'right',
      cell: (p) => (
        <span className="font-medium text-foreground">
          {formatVnd(p.unitPrice)}
        </span>
      ),
    },
    {
      key: 'generalPrice',
      header: 'Giá chung cùng ngày',
      align: 'right',
      className: 'text-muted-foreground',
      cell: (p) => {
        const general = findDailyPrice(store.dailyPrices, {
          seafoodId: p.seafoodId,
          customerId: null,
          date: p.priceDate,
        })
        return general ? formatVnd(general.unitPrice) : '—'
      },
    },
  ]

  const statementColumns: DataTableColumn<Statement>[] = [
    {
      key: 'id',
      header: 'Mã bảng kê',
      cell: (st) => (
        <Link
          to="/statements"
          onClick={(e) => e.stopPropagation()}
          className="font-mono text-xs font-medium text-primary hover:underline"
        >
          {st.id}
        </Link>
      ),
    },
    {
      key: 'period',
      header: 'Kỳ',
      className: 'tabular-nums',
      cell: (st) => `${formatDate(st.startDate)} – ${formatDate(st.endDate)}`,
    },
    {
      key: 'totalAmount',
      header: 'Tổng tiền',
      align: 'right',
      cell: (st) => (
        <span className="font-medium text-foreground">
          {formatVnd(st.totalAmount)}
        </span>
      ),
    },
    {
      key: 'status',
      header: 'Trạng thái',
      cell: (st) => (
        <StatusBadge tone={STATEMENT_TONE[st.status]}>
          {labels.statementStatus[st.status]}
        </StatusBadge>
      ),
    },
  ]

  const defaultSupplier = customer.defaultSupplierId
    ? (store.suppliers.find((s) => s.id === customer.defaultSupplierId) ??
      null)
    : null

  return (
    <div className="space-y-6">
      <PageHeader
        title={customer.name}
        actions={
          <>
            <Button
              type="button"
              variant="outline"
              onClick={openEdit}
              className="cursor-pointer"
            >
              <Pencil className="size-4" aria-hidden="true" />
              Sửa
            </Button>
            {customer.isActive ? (
              <Button
                type="button"
                variant="outline"
                onClick={() => setDeactivateOpen(true)}
                className="cursor-pointer text-[var(--destructive)] hover:text-[var(--destructive)]"
              >
                Ngừng hoạt động
              </Button>
            ) : (
              <Button
                type="button"
                onClick={handleReactivate}
                className="cursor-pointer"
              >
                Kích hoạt lại
              </Button>
            )}
          </>
        }
      >
        <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
          <StatusBadge tone={customer.isActive ? 'success' : 'neutral'}>
            {customer.isActive ? 'Đang hoạt động' : 'Ngừng hoạt động'}
          </StatusBadge>
          <span className="font-mono">{customer.id}</span>
          <span aria-hidden="true">·</span>
          <span className="tabular-nums">
            Ngày tạo: {formatDate(customer.createdAt.slice(0, 10))}
          </span>
          <span aria-hidden="true">·</span>
          <span>
            Xưởng mặc định:{' '}
            <span className="font-medium text-foreground">
              {defaultSupplier
                ? `${defaultSupplier.name}${defaultSupplier.isActive ? '' : ' (ngừng hoạt động)'}`
                : 'Chưa có'}
            </span>
          </span>
        </div>
      </PageHeader>

      <FinancialSummary
        className="lg:grid-cols-3"
        items={[
          {
            label: 'Công nợ bảng kê đã chốt (hiện tại)',
            value: formatVnd(outstanding),
            tone: outstanding > 0 ? 'warning' : 'default',
            hint: 'Bảng kê đã chốt, chưa thanh toán',
          },
          {
            label: 'Tổng số phiếu khách',
            value: stats.salesCount,
            hint: 'Tất cả phiếu khách đã ghi nhận',
          },
          {
            label: 'Giao dịch gần nhất',
            value: stats.lastSaleDate ? formatDate(stats.lastSaleDate) : '—',
            hint: 'Ngày bán gần nhất',
          },
        ]}
      />

      {/* Date Range Filter */}
      <div className="flex flex-col gap-2 rounded-xl border border-border bg-card p-3 sm:flex-row sm:items-center sm:justify-between">
        <span className="text-sm font-medium text-muted-foreground">
          Lọc theo khoảng ngày (phiếu khách & bảng giá riêng)
        </span>
        <div className="flex flex-wrap items-center gap-2">
          <DateRangePicker presets value={range} onChange={setRange} />
          {range ? (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => setRange(null)}
              className="cursor-pointer text-muted-foreground hover:text-foreground"
            >
              Xem tất cả
            </Button>
          ) : null}
        </div>
      </div>

      {/* 1. Lịch sử phiếu khách */}
      <section className="space-y-3" aria-label="Lịch sử phiếu khách">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-section-title text-foreground">
            Lịch sử phiếu khách
          </h2>
          <span className="text-xs text-muted-foreground tabular-nums">
            {customerSales.length} phiếu
          </span>
        </div>
        <DataTable
          columns={saleColumns}
          rows={customerSales}
          getRowId={(sale) => sale.id}
          onRowClick={(sale) => navigate(`/sales/${sale.id}`)}
          empty={
            <EmptyState
              title="Chưa có phiếu khách nào"
              description={
                range
                  ? 'Không có phiếu khách trong khoảng ngày đã chọn.'
                  : 'Khách hàng này chưa phát sinh phiếu bán hàng nào.'
              }
            />
          }
          mobileCard={(sale) => {
            const amount = saleTotalsById.get(sale.id) ?? 0
            return (
              <div className="space-y-2 rounded-xl border border-border bg-card p-4">
                <div className="flex items-center justify-between gap-2">
                  <Link
                    to={`/sales/${sale.id}`}
                    onClick={(e) => e.stopPropagation()}
                    className="font-mono text-xs font-medium text-primary hover:underline"
                  >
                    {sale.id}
                  </Link>
                </div>
                <div className="flex items-center justify-between gap-2 text-sm">
                  <span className="text-muted-foreground tabular-nums">
                    {formatDate(sale.saleDate)}
                  </span>
                  <span className="font-semibold text-foreground tabular-nums">
                    {formatVnd(amount)}
                  </span>
                </div>
              </div>
            )
          }}
        />
      </section>

      {/* 2. Bảng giá riêng theo ngày */}
      <section className="space-y-3" aria-label="Bảng giá riêng theo ngày">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-section-title text-foreground">
            Bảng giá riêng theo ngày
          </h2>
          <span className="text-xs text-muted-foreground tabular-nums">
            {customerPrices.length} dòng giá
          </span>
        </div>
        <DataTable
          columns={priceColumns}
          rows={customerPrices}
          getRowId={(p) => `${p.seafoodId}__${p.priceDate}`}
          empty={
            <EmptyState
              title="Chưa có bảng giá riêng"
              description={
                range
                  ? 'Không có giá riêng trong khoảng ngày đã chọn.'
                  : 'Khách hàng này đang áp dụng bảng giá chung.'
              }
            />
          }
          mobileCard={(p) => {
            const general = findDailyPrice(store.dailyPrices, {
              seafoodId: p.seafoodId,
              customerId: null,
              date: p.priceDate,
            })
            return (
              <div className="space-y-2 rounded-xl border border-border bg-card p-4">
                <div className="flex items-center justify-between gap-2">
                  <span className="truncate font-medium text-foreground">
                    {seafoodMap.get(p.seafoodId)?.name ?? p.seafoodId}
                  </span>
                  <span className="shrink-0 text-xs text-muted-foreground tabular-nums">
                    {formatDate(p.priceDate)}
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-2 border-t border-border pt-2 text-xs">
                  <div>
                    <p className="text-muted-foreground">Giá riêng khách</p>
                    <p className="font-semibold text-foreground tabular-nums">
                      {formatVnd(p.unitPrice)}
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="text-muted-foreground">Giá chung cùng ngày</p>
                    <p className="font-medium text-muted-foreground tabular-nums">
                      {general ? formatVnd(general.unitPrice) : '—'}
                    </p>
                  </div>
                </div>
              </div>
            )
          }}
        />
      </section>

      {/* 3. Lịch sử bảng kê */}
      <section className="space-y-3" aria-label="Lịch sử bảng kê">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-section-title text-foreground">
            Lịch sử bảng kê
          </h2>
          <span className="text-xs text-muted-foreground tabular-nums">
            {customerStatements.length} bảng kê
          </span>
        </div>
        <DataTable
          columns={statementColumns}
          rows={customerStatements}
          getRowId={(st) => st.id}
          onRowClick={() => navigate('/statements')}
          empty={
            <EmptyState
              title="Chưa có bảng kê nào"
              description="Khách hàng này chưa có bảng kê theo kỳ nào."
            />
          }
          mobileCard={(st) => (
            <div className="space-y-2 rounded-xl border border-border bg-card p-4">
              <div className="flex items-center justify-between gap-2">
                <Link
                  to="/statements"
                  onClick={(e) => e.stopPropagation()}
                  className="font-mono text-xs font-medium text-primary hover:underline"
                >
                  {st.id}
                </Link>
                <StatusBadge tone={STATEMENT_TONE[st.status]}>
                  {labels.statementStatus[st.status]}
                </StatusBadge>
              </div>
              <div className="flex items-center justify-between gap-2 text-sm">
                <span className="text-muted-foreground tabular-nums">
                  {formatDate(st.startDate)} – {formatDate(st.endDate)}
                </span>
                <span className="font-semibold text-foreground tabular-nums">
                  {formatVnd(st.totalAmount)}
                </span>
              </div>
            </div>
          )}
        />
      </section>

      {/* Edit Name Dialog (1 field only) */}
      <Dialog
        open={editOpen}
        onOpenChange={(open) => {
          setEditOpen(open)
          if (!open) setEditError(null)
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Sửa khách hàng</DialogTitle>
            <DialogDescription>
              Cập nhật tên hiển thị của khách hàng.
            </DialogDescription>
          </DialogHeader>
          <form
            onSubmit={handleEditSubmit}
            data-entry-nav
            onKeyDownCapture={(e) => onEntryKeyDown(e)}
            className="space-y-4"
          >
            <div className="space-y-2">
              <Label htmlFor="edit-customer-name">Tên khách hàng</Label>
              <Input
                id="edit-customer-name"
                type="text"
                autoFocus
                value={editName}
                onChange={(e) => {
                  setEditName(e.target.value)
                  setEditError(null)
                }}
                aria-invalid={Boolean(editError)}
                aria-describedby={
                  editError ? 'edit-customer-name-error' : undefined
                }
              />
              {editError ? (
                <p
                  id="edit-customer-name-error"
                  role="alert"
                  className="text-xs font-medium text-[var(--destructive)]"
                >
                  {editError}
                </p>
              ) : null}
            </div>
            <DefaultSupplierField
              id="edit-customer-default-supplier"
              value={editDefaultSupplierId}
              onChange={setEditDefaultSupplierId}
            />
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                className="cursor-pointer"
                onClick={() => setEditOpen(false)}
              >
                Hủy
              </Button>
              <Button type="submit" className="cursor-pointer">
                Lưu thay đổi
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Deactivate Confirmation */}
      <ConfirmDialog
        open={deactivateOpen}
        onOpenChange={setDeactivateOpen}
        tone="destructive"
        title="Ngừng hoạt động khách hàng?"
        description={`"${customer.name}" sẽ không xuất hiện khi tạo giao dịch mới, nhưng toàn bộ lịch sử phiếu và bảng kê vẫn được giữ nguyên.`}
        confirmLabel="Ngừng hoạt động"
        onConfirm={handleConfirmDeactivate}
      />
    </div>
  )
}
