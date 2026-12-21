import { useMemo, useState, type FormEvent } from 'react'
import { ArrowLeft, ArrowUpRight, Pencil } from 'lucide-react'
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
import { onEntryKeyDown } from '@/lib/entryNav'
import { formatDate, formatQuantity, formatVnd, labels } from '@/lib/format'
import { useDemoState, useStore } from '@/mock/store'
import type {
  Customer,
  Sale,
  SaleItem,
  Statement,
  StatementStatus,
} from '@/mock/types'
import { supplierStats } from '../dashboard/metrics'

const STATEMENT_TONE: Record<StatementStatus, StatusBadgeTone> = {
  CLOSED: 'info',
  SETTLED: 'success',
  CANCELLED: 'neutral',
}

function inRange(date: string, range: DateRangeValue | null): boolean {
  if (!range) return true
  return date >= range.from && date <= range.to
}

interface JoinedSaleItem {
  item: SaleItem
  sale: Sale
  customerName: string
  seafoodName: string
}

export default function SupplierDetailPage() {
  const { id } = useParams()
  const store = useStore()
  const demo = useDemoState()
  const navigate = useNavigate()
  const location = useLocation()

  const [range, setRange] = useState<DateRangeValue | null>(null)
  const [editOpen, setEditOpen] = useState(false)
  const [editName, setEditName] = useState('')
  const [editError, setEditError] = useState<string | null>(null)
  const [deactivateOpen, setDeactivateOpen] = useState(false)

  const supplier = useMemo(
    () => store.suppliers.find((s) => s.id === id) ?? null,
    [store.suppliers, id],
  )

  const customerMap = useMemo(
    () => new Map(store.customers.map((c) => [c.id, c])),
    [store.customers],
  )

  const seafoodMap = useMemo(
    () => new Map(store.seafood.map((sf) => [sf.id, sf])),
    [store.seafood],
  )

  const saleMap = useMemo(
    () => new Map(store.sales.map((s) => [s.id, s])),
    [store.sales],
  )

  const stats = useMemo(() => {
    if (!supplier) {
      return { customersServed: 0, deadRecorded: 0 }
    }
    return supplierStats(store, supplier.id)
  }, [store, supplier])

  const allSupplierSaleItems = useMemo<JoinedSaleItem[]>(() => {
    if (!supplier) return []
    const rows: JoinedSaleItem[] = []
    for (const item of store.saleItems) {
      if (item.supplierId !== supplier.id) continue
      const sale = saleMap.get(item.saleId)
      if (!sale) continue
      rows.push({
        item,
        sale,
        customerName:
          customerMap.get(sale.customerId)?.name ?? sale.customerId,
        seafoodName: seafoodMap.get(item.seafoodId)?.name ?? item.seafoodId,
      })
    }
    rows.sort((a, b) => {
      if (a.sale.saleDate !== b.sale.saleDate) {
        return b.sale.saleDate.localeCompare(a.sale.saleDate)
      }
      return b.item.id.localeCompare(a.item.id)
    })
    return rows
  }, [supplier, store.saleItems, saleMap, customerMap, seafoodMap])

  const servedCustomers = useMemo<Customer[]>(() => {
    const seen = new Set<string>()
    const list: Customer[] = []
    for (const row of allSupplierSaleItems) {
      const cId = row.sale.customerId
      if (seen.has(cId)) continue
      seen.add(cId)
      const c = customerMap.get(cId)
      if (c) {
        list.push(c)
      } else {
        list.push({
          id: cId,
          name: cId,
          isActive: true,
          defaultSupplierId: null,
          createdAt: row.sale.createdAt,
          updatedAt: row.sale.updatedAt,
        })
      }
    }
    return list.sort((a, b) => a.name.localeCompare(b.name, 'vi'))
  }, [allSupplierSaleItems, customerMap])

  const filteredSaleItems = useMemo(
    () => allSupplierSaleItems.filter((r) => inRange(r.sale.saleDate, range)),
    [allSupplierSaleItems, range],
  )

  const supplierStatements = useMemo(() => {
    if (!supplier) return []
    return store.statements
      .filter((st) => st.type === 'SUPPLIER' && st.supplierId === supplier.id)
      .sort((a, b) => {
        if (a.endDate !== b.endDate) {
          return b.endDate.localeCompare(a.endDate)
        }
        return b.id.localeCompare(a.id)
      })
  }, [supplier, store.statements])

  if (demo === 'loading') {
    return (
      <div className="space-y-6">
        <PageHeader title="Chi tiết xưởng" />
        <LoadingSkeleton variant="cards" rows={3} />
        <LoadingSkeleton variant="table" />
      </div>
    )
  }

  if (demo === 'empty') {
    return (
      <div className="space-y-6">
        <PageHeader title="Chi tiết xưởng" />
        <EmptyState
          title="Chưa có dữ liệu xưởng"
          description="Xưởng này chưa có giao dịch nào."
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
        <PageHeader title="Chi tiết xưởng" />
        <ErrorState
          onRetry={() => navigate(location.pathname, { replace: true })}
        />
      </div>
    )
  }

  if (!supplier) {
    return (
      <div className="space-y-6">
        <PageHeader
          title="Chi tiết xưởng"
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
          title="Không tìm thấy xưởng"
          description="Xưởng không tồn tại hoặc mã định danh không hợp lệ."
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
    setEditName(supplier.name)
    setEditError(null)
    setEditOpen(true)
  }

  const handleEditSubmit = (e: FormEvent) => {
    e.preventDefault()
    try {
      store.updateSupplier(supplier.id, { name: editName })
      setEditOpen(false)
      setEditError(null)
      toast.success('Đã cập nhật xưởng')
    } catch (err) {
      setEditError(
        err instanceof Error ? err.message : 'Không thể cập nhật xưởng',
      )
    }
  }

  const handleReactivate = () => {
    store.setSupplierActive(supplier.id, true)
    toast.success(`Đã kích hoạt lại xưởng "${supplier.name}"`)
  }

  const handleConfirmDeactivate = () => {
    store.setSupplierActive(supplier.id, false)
    setDeactivateOpen(false)
    toast.success(`Đã ngừng hoạt động xưởng "${supplier.name}"`)
  }

  const saleItemColumns: DataTableColumn<JoinedSaleItem>[] = [
    {
      key: 'saleDate',
      header: 'Ngày',
      className: 'tabular-nums',
      cell: (r) => formatDate(r.sale.saleDate),
    },
    {
      key: 'customer',
      header: 'Khách hàng',
      cell: (r) => (
        <Link
          to={`/partners/customers/${r.sale.customerId}`}
          className="font-medium text-primary hover:underline"
        >
          {r.customerName}
        </Link>
      ),
    },
    {
      key: 'seafood',
      header: 'Hải sản',
      cell: (r) => r.seafoodName,
    },
    {
      key: 'soldQuantity',
      header: 'SL bán',
      align: 'right',
      cell: (r) => formatQuantity(r.item.soldQuantity),
    },
    {
      key: 'deadQuantity',
      header: 'SL chết',
      align: 'right',
      cell: (r) => formatQuantity(r.item.deadQuantity),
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

  return (
    <div className="space-y-6">
      <PageHeader
        title={supplier.name}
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
            {supplier.isActive ? (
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
          <StatusBadge tone={supplier.isActive ? 'success' : 'neutral'}>
            {supplier.isActive ? 'Đang hoạt động' : 'Ngừng hoạt động'}
          </StatusBadge>
          <span className="font-mono">{supplier.id}</span>
          <span aria-hidden="true">·</span>
          <span className="tabular-nums">
            Ngày tạo: {formatDate(supplier.createdAt.slice(0, 10))}
          </span>
        </div>
      </PageHeader>

      <FinancialSummary
        className="lg:grid-cols-2"
        items={[
          {
            label: 'Khách hàng đã phục vụ',
            value: stats.customersServed,
            hint: 'Khách hàng từng phát sinh dòng bán',
          },
          {
            label: 'Cua chết đã ghi nhận',
            value: formatQuantity(stats.deadRecorded),
            hint: 'Tổng SL chết trên phiếu bán',
          },
        ]}
      />

      {/* Date Range Filter */}
      <div className="flex flex-col gap-2 rounded-xl border border-border bg-card p-3 sm:flex-row sm:items-center sm:justify-between">
        <span className="text-sm font-medium text-muted-foreground">
          Lọc theo khoảng ngày (dòng bán)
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

      {/* 1. Khách hàng đã phục vụ */}
      <section className="space-y-3" aria-label="Khách hàng đã phục vụ">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-section-title text-foreground">
            Khách hàng đã phục vụ
          </h2>
          <span className="text-xs text-muted-foreground tabular-nums">
            {servedCustomers.length} khách hàng
          </span>
        </div>
        {servedCustomers.length === 0 ? (
          <EmptyState
            title="Chưa phục vụ khách hàng nào"
            description="Xưởng này chưa gắn với dòng bán hàng nào."
          />
        ) : (
          <ul className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {servedCustomers.map((c) => (
              <li key={c.id} className="min-w-0">
                <Link
                  to={`/partners/customers/${c.id}`}
                  className="flex min-w-0 items-center justify-between gap-2 rounded-xl border border-border bg-card px-4 py-3 text-sm font-medium text-foreground transition-colors outline-none hover:border-primary/40 hover:bg-muted/40 focus-visible:ring-2 focus-visible:ring-ring"
                >
                  <span className="truncate">{c.name}</span>
                  <div className="flex shrink-0 items-center gap-2">
                    {!c.isActive ? (
                      <StatusBadge tone="neutral">Ngừng hoạt động</StatusBadge>
                    ) : null}
                    <ArrowUpRight
                      className="size-4 text-muted-foreground"
                      aria-hidden="true"
                    />
                  </div>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>

      {/* 2. Chi tiết dòng bán liên quan */}
      <section className="space-y-3" aria-label="Chi tiết dòng bán liên quan">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-section-title text-foreground">
            Chi tiết dòng bán liên quan
          </h2>
          <span className="text-xs text-muted-foreground tabular-nums">
            {filteredSaleItems.length} dòng
          </span>
        </div>
        <DataTable
          columns={saleItemColumns}
          rows={filteredSaleItems}
          getRowId={(r) => r.item.id}
          empty={
            <EmptyState
              title="Chưa có dòng bán liên quan"
              description={
                range
                  ? 'Không có dòng bán trong khoảng ngày đã chọn.'
                  : 'Xưởng này chưa xuất hiện trong phiếu khách nào.'
              }
            />
          }
          mobileCard={(r) => (
            <div className="space-y-2 rounded-xl border border-border bg-card p-4">
              <div className="min-w-0 space-y-0.5">
                <Link
                  to={`/partners/customers/${r.sale.customerId}`}
                  className="block truncate font-medium text-primary hover:underline"
                >
                  {r.customerName}
                </Link>
                <p className="text-xs text-muted-foreground tabular-nums">
                  {r.seafoodName} · {formatDate(r.sale.saleDate)}
                </p>
              </div>
              <div className="grid grid-cols-2 gap-2 border-t border-border pt-2 text-xs">
                <div>
                  <span className="text-muted-foreground">SL bán: </span>
                  <span className="font-medium text-foreground tabular-nums">
                    {formatQuantity(r.item.soldQuantity)}
                  </span>
                </div>
                <div className="text-right">
                  <span className="text-muted-foreground">SL chết: </span>
                  <span className="font-medium text-foreground tabular-nums">
                    {formatQuantity(r.item.deadQuantity)}
                  </span>
                </div>
              </div>
            </div>
          )}
        />
      </section>

      {/* 3. Lịch sử bảng kê xưởng */}
      <section className="space-y-3" aria-label="Lịch sử bảng kê xưởng">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-section-title text-foreground">
            Lịch sử bảng kê xưởng
          </h2>
          <span className="text-xs text-muted-foreground tabular-nums">
            {supplierStatements.length} bảng kê
          </span>
        </div>
        <DataTable
          columns={statementColumns}
          rows={supplierStatements}
          getRowId={(st) => st.id}
          onRowClick={() => navigate('/statements')}
          empty={
            <EmptyState
              title="Chưa có bảng kê xưởng"
              description="Xưởng này chưa có bảng kê theo kỳ nào."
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
            <DialogTitle>Sửa xưởng</DialogTitle>
            <DialogDescription>
              Cập nhật tên hiển thị của xưởng cung cấp.
            </DialogDescription>
          </DialogHeader>
          <form
            onSubmit={handleEditSubmit}
            data-entry-nav
            onKeyDownCapture={(e) => onEntryKeyDown(e)}
            className="space-y-4"
          >
            <div className="space-y-2">
              <Label htmlFor="edit-supplier-name">Tên xưởng</Label>
              <Input
                id="edit-supplier-name"
                type="text"
                autoFocus
                value={editName}
                onChange={(e) => {
                  setEditName(e.target.value)
                  setEditError(null)
                }}
                aria-invalid={Boolean(editError)}
                aria-describedby={
                  editError ? 'edit-supplier-name-error' : undefined
                }
              />
              {editError ? (
                <p
                  id="edit-supplier-name-error"
                  role="alert"
                  className="text-xs font-medium text-[var(--destructive)]"
                >
                  {editError}
                </p>
              ) : null}
            </div>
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
        title="Ngừng hoạt động xưởng?"
        description={`"${supplier.name}" sẽ không xuất hiện khi tạo giao dịch mới, nhưng toàn bộ lịch sử phiếu và bảng kê vẫn được giữ nguyên.`}
        confirmLabel="Ngừng hoạt động"
        onConfirm={handleConfirmDeactivate}
      />
    </div>
  )
}
