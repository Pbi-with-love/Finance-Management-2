import { useMemo, useState, type FormEvent } from 'react'
import { MoreHorizontal, Plus } from 'lucide-react'
import { useLocation, useNavigate } from 'react-router'
import { toast } from 'sonner'
import { ConfirmDialog } from '@/components/shared/ConfirmDialog'
import { DataTable, type DataTableColumn } from '@/components/shared/DataTable'
import { EmptyState } from '@/components/shared/EmptyState'
import { ErrorState } from '@/components/shared/ErrorState'
import { FilterBar } from '@/components/shared/FilterBar'
import { LoadingSkeleton } from '@/components/shared/LoadingSkeleton'
import { PageHeader } from '@/components/shared/PageHeader'
import { SearchInput } from '@/components/shared/SearchInput'
import { StatusBadge } from '@/components/shared/StatusBadge'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { onEntryKeyDown } from '@/lib/entryNav'
import { formatDate, formatQuantity, formatVnd } from '@/lib/format'
import { cn } from '@/lib/utils'
import { useDemoState, useStore } from '@/mock/store'
import type { Customer, Supplier } from '@/mock/types'
import {
  customerStats,
  outstandingByCustomer,
  supplierStats,
} from '../dashboard/metrics'

type PartnerTab = 'customers' | 'suppliers'
type StatusFilter = 'all' | 'active' | 'inactive'

interface FormModalState {
  open: boolean
  kind: 'customer' | 'supplier'
  editing: Customer | Supplier | null
  name: string
  error: string | null
}

interface DeactivateTarget {
  kind: 'customer' | 'supplier'
  partner: Customer | Supplier
}

function ActiveBadge({ isActive }: { isActive: boolean }) {
  return (
    <StatusBadge tone={isActive ? 'success' : 'neutral'}>
      {isActive ? 'Đang hoạt động' : 'Ngừng hoạt động'}
    </StatusBadge>
  )
}

export default function PartnersPage() {
  const store = useStore()
  const demo = useDemoState()
  const navigate = useNavigate()
  const location = useLocation()

  const [activeTab, setActiveTab] = useState<PartnerTab>('customers')

  const [customerQuery, setCustomerQuery] = useState('')
  const [customerStatus, setCustomerStatus] = useState<StatusFilter>('all')

  const [supplierQuery, setSupplierQuery] = useState('')
  const [supplierStatus, setSupplierStatus] = useState<StatusFilter>('all')

  const [formModal, setFormModal] = useState<FormModalState>({
    open: false,
    kind: 'customer',
    editing: null,
    name: '',
    error: null,
  })

  const [deactivateTarget, setDeactivateTarget] =
    useState<DeactivateTarget | null>(null)

  const outstandingMap = useMemo(() => outstandingByCustomer(store), [store])

  const customerRows = useMemo(() => {
    const q = customerQuery.trim().toLowerCase()
    return store.customers.filter((c) => {
      if (q && !c.name.toLowerCase().includes(q)) return false
      if (customerStatus === 'active' && !c.isActive) return false
      if (customerStatus === 'inactive' && c.isActive) return false
      return true
    })
  }, [store.customers, customerQuery, customerStatus])

  const supplierRows = useMemo(() => {
    const q = supplierQuery.trim().toLowerCase()
    return store.suppliers.filter((s) => {
      if (q && !s.name.toLowerCase().includes(q)) return false
      if (supplierStatus === 'active' && !s.isActive) return false
      if (supplierStatus === 'inactive' && s.isActive) return false
      return true
    })
  }, [store.suppliers, supplierQuery, supplierStatus])

  const customerFilterActive =
    customerQuery.trim() !== '' || customerStatus !== 'all'
  const supplierFilterActive =
    supplierQuery.trim() !== '' || supplierStatus !== 'all'

  const openAdd = () => {
    setFormModal({
      open: true,
      kind: activeTab === 'customers' ? 'customer' : 'supplier',
      editing: null,
      name: '',
      error: null,
    })
  }

  const openEdit = (
    kind: 'customer' | 'supplier',
    partner: Customer | Supplier,
  ) => {
    setFormModal({
      open: true,
      kind,
      editing: partner,
      name: partner.name,
      error: null,
    })
  }

  const handleFormSubmit = (e: FormEvent) => {
    e.preventDefault()
    try {
      if (formModal.kind === 'customer') {
        if (formModal.editing) {
          store.updateCustomer(formModal.editing.id, { name: formModal.name })
          toast.success('Đã cập nhật khách hàng')
        } else {
          store.addCustomer(formModal.name)
          toast.success('Đã thêm khách hàng mới')
        }
      } else if (formModal.editing) {
        store.updateSupplier(formModal.editing.id, { name: formModal.name })
        toast.success('Đã cập nhật xưởng')
      } else {
        store.addSupplier(formModal.name)
        toast.success('Đã thêm xưởng mới')
      }
      setFormModal((prev) => ({ ...prev, open: false, error: null }))
    } catch (err) {
      const message =
        err instanceof Error ? err.message : 'Không thể lưu thông tin'
      setFormModal((prev) => ({ ...prev, error: message }))
    }
  }

  const handleReactivate = (
    kind: 'customer' | 'supplier',
    partner: Customer | Supplier,
  ) => {
    if (kind === 'customer') {
      store.setCustomerActive(partner.id, true)
      toast.success(`Đã kích hoạt lại khách hàng "${partner.name}"`)
    } else {
      store.setSupplierActive(partner.id, true)
      toast.success(`Đã kích hoạt lại xưởng "${partner.name}"`)
    }
  }

  const handleConfirmDeactivate = () => {
    if (!deactivateTarget) return
    const { kind, partner } = deactivateTarget
    if (kind === 'customer') {
      store.setCustomerActive(partner.id, false)
      toast.success(`Đã ngừng hoạt động khách hàng "${partner.name}"`)
    } else {
      store.setSupplierActive(partner.id, false)
      toast.success(`Đã ngừng hoạt động xưởng "${partner.name}"`)
    }
    setDeactivateTarget(null)
  }

  const renderCustomerMenu = (c: Customer) => (
    <div
      className="flex justify-end"
      onClick={(e) => e.stopPropagation()}
    >
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            aria-label="Thao tác"
            className="cursor-pointer"
          >
            <MoreHorizontal className="size-4" aria-hidden="true" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          <DropdownMenuItem
            className="cursor-pointer"
            onClick={() => navigate(`/partners/customers/${c.id}`)}
          >
            Xem chi tiết
          </DropdownMenuItem>
          <DropdownMenuItem
            className="cursor-pointer"
            onClick={() => openEdit('customer', c)}
          >
            Sửa
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          {c.isActive ? (
            <DropdownMenuItem
              variant="destructive"
              className="cursor-pointer"
              onClick={() =>
                setDeactivateTarget({ kind: 'customer', partner: c })
              }
            >
              Ngừng hoạt động
            </DropdownMenuItem>
          ) : (
            <DropdownMenuItem
              className="cursor-pointer"
              onClick={() => handleReactivate('customer', c)}
            >
              Kích hoạt lại
            </DropdownMenuItem>
          )}
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  )

  const renderSupplierMenu = (s: Supplier) => (
    <div
      className="flex justify-end"
      onClick={(e) => e.stopPropagation()}
    >
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button
            type="button"
            variant="ghost"
            size="icon-sm"
            aria-label="Thao tác"
            className="cursor-pointer"
          >
            <MoreHorizontal className="size-4" aria-hidden="true" />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          <DropdownMenuItem
            className="cursor-pointer"
            onClick={() => navigate(`/partners/suppliers/${s.id}`)}
          >
            Xem chi tiết
          </DropdownMenuItem>
          <DropdownMenuItem
            className="cursor-pointer"
            onClick={() => openEdit('supplier', s)}
          >
            Sửa
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          {s.isActive ? (
            <DropdownMenuItem
              variant="destructive"
              className="cursor-pointer"
              onClick={() =>
                setDeactivateTarget({ kind: 'supplier', partner: s })
              }
            >
              Ngừng hoạt động
            </DropdownMenuItem>
          ) : (
            <DropdownMenuItem
              className="cursor-pointer"
              onClick={() => handleReactivate('supplier', s)}
            >
              Kích hoạt lại
            </DropdownMenuItem>
          )}
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  )

  const customerColumns: DataTableColumn<Customer>[] = [
    {
      key: 'name',
      header: 'Tên khách hàng',
      cell: (c) => (
        <span className="font-medium text-foreground">{c.name}</span>
      ),
    },
    {
      key: 'salesCount',
      header: 'Số phiếu khách',
      align: 'right',
      cell: (c) => customerStats(store, c.id).salesCount,
    },
    {
      key: 'outstanding',
      header: 'Công nợ đã chốt',
      align: 'right',
      cell: (c) => formatVnd(outstandingMap.get(c.id) ?? 0),
    },
    {
      key: 'status',
      header: 'Trạng thái',
      cell: (c) => <ActiveBadge isActive={c.isActive} />,
    },
    {
      key: 'lastSale',
      header: 'Giao dịch gần nhất',
      className: 'tabular-nums text-muted-foreground',
      cell: (c) => {
        const { lastSaleDate } = customerStats(store, c.id)
        return lastSaleDate ? formatDate(lastSaleDate) : '—'
      },
    },
    {
      key: 'actions',
      header: 'Thao tác',
      align: 'right',
      cell: (c) => renderCustomerMenu(c),
    },
  ]

  const supplierColumns: DataTableColumn<Supplier>[] = [
    {
      key: 'name',
      header: 'Tên xưởng',
      cell: (s) => (
        <span className="font-medium text-foreground">{s.name}</span>
      ),
    },
    {
      key: 'customersServed',
      header: 'Khách đã phục vụ',
      align: 'right',
      cell: (s) => supplierStats(store, s.id).customersServed,
    },
    {
      key: 'deadRecorded',
      header: 'Cua chết đã ghi nhận',
      align: 'right',
      cell: (s) => formatQuantity(supplierStats(store, s.id).deadRecorded),
    },
    {
      key: 'unallocated',
      header: 'Cua chết chưa phân bổ',
      align: 'right',
      cell: (s) => {
        const val = supplierStats(store, s.id).unallocated
        return (
          <span
            className={cn(
              'tabular-nums',
              val > 0
                ? 'font-semibold text-[var(--warning)]'
                : 'text-muted-foreground',
            )}
          >
            {formatQuantity(val)}
          </span>
        )
      },
    },
    {
      key: 'status',
      header: 'Trạng thái',
      cell: (s) => <ActiveBadge isActive={s.isActive} />,
    },
    {
      key: 'actions',
      header: 'Thao tác',
      align: 'right',
      cell: (s) => renderSupplierMenu(s),
    },
  ]

  const headerAction = (
    <Button type="button" onClick={openAdd} className="cursor-pointer">
      <Plus className="size-4" aria-hidden="true" />
      {activeTab === 'customers' ? 'Thêm khách hàng' : 'Thêm xưởng'}
    </Button>
  )

  if (demo === 'loading') {
    return (
      <div className="space-y-6">
        <PageHeader title="Khách & xưởng" actions={headerAction} />
        <LoadingSkeleton variant="table" />
      </div>
    )
  }

  if (demo === 'empty') {
    return (
      <div className="space-y-6">
        <PageHeader title="Khách & xưởng" actions={headerAction} />
        <EmptyState
          title="Chưa có đối tác nào"
          description="Thêm khách hàng hoặc xưởng để bắt đầu quản lý giao dịch."
          action={
            <Button type="button" onClick={openAdd} className="cursor-pointer">
              Thêm khách hàng
            </Button>
          }
        />
      </div>
    )
  }

  if (demo === 'error') {
    return (
      <div className="space-y-6">
        <PageHeader title="Khách & xưởng" actions={headerAction} />
        <ErrorState
          onRetry={() => navigate(location.pathname, { replace: true })}
        />
      </div>
    )
  }

  const dialogTitle =
    formModal.kind === 'customer'
      ? formModal.editing
        ? 'Sửa khách hàng'
        : 'Thêm khách hàng'
      : formModal.editing
        ? 'Sửa xưởng'
        : 'Thêm xưởng'

  const dialogFieldLabel =
    formModal.kind === 'customer' ? 'Tên khách hàng' : 'Tên xưởng'

  return (
    <div className="space-y-6">
      <PageHeader title="Khách & xưởng" actions={headerAction} />

      <Tabs
        value={activeTab}
        onValueChange={(v) => setActiveTab(v as PartnerTab)}
        className="space-y-4"
      >
        <TabsList>
          <TabsTrigger value="customers" className="cursor-pointer px-4">
            Khách hàng
          </TabsTrigger>
          <TabsTrigger value="suppliers" className="cursor-pointer px-4">
            Xưởng
          </TabsTrigger>
        </TabsList>

        <TabsContent value="customers" className="space-y-4">
          <FilterBar
            onReset={
              customerFilterActive
                ? () => {
                    setCustomerQuery('')
                    setCustomerStatus('all')
                  }
                : undefined
            }
          >
            <SearchInput
              value={customerQuery}
              onChange={setCustomerQuery}
              placeholder="Tìm tên khách hàng…"
            />
            <Select
              value={customerStatus}
              onValueChange={(v) => setCustomerStatus(v as StatusFilter)}
            >
              <SelectTrigger
                aria-label="Trạng thái khách hàng"
                className="w-full cursor-pointer bg-card sm:w-48"
              >
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Tất cả</SelectItem>
                <SelectItem value="active">Đang hoạt động</SelectItem>
                <SelectItem value="inactive">Ngừng hoạt động</SelectItem>
              </SelectContent>
            </Select>
          </FilterBar>

          <DataTable
            columns={customerColumns}
            rows={customerRows}
            getRowId={(c) => c.id}
            onRowClick={(c) => navigate(`/partners/customers/${c.id}`)}
            empty={
              <EmptyState
                title="Không tìm thấy khách hàng phù hợp"
                description={
                  customerFilterActive
                    ? 'Thử thay đổi từ khóa tìm kiếm hoặc bộ lọc trạng thái.'
                    : 'Thêm khách hàng đầu tiên để bắt đầu quản lý.'
                }
                action={
                  customerFilterActive ? (
                    <Button
                      type="button"
                      variant="outline"
                      className="cursor-pointer"
                      onClick={() => {
                        setCustomerQuery('')
                        setCustomerStatus('all')
                      }}
                    >
                      Xóa bộ lọc
                    </Button>
                  ) : (
                    <Button
                      type="button"
                      className="cursor-pointer"
                      onClick={openAdd}
                    >
                      Thêm khách hàng
                    </Button>
                  )
                }
              />
            }
            mobileCard={(c) => {
              const stats = customerStats(store, c.id)
              const debt = outstandingMap.get(c.id) ?? 0
              return (
                <div className="space-y-3 rounded-xl border border-border bg-card p-4">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0 space-y-1">
                      <p className="truncate font-medium text-foreground">
                        {c.name}
                      </p>
                      <ActiveBadge isActive={c.isActive} />
                    </div>
                    {renderCustomerMenu(c)}
                  </div>
                  <div className="grid grid-cols-3 gap-2 border-t border-border pt-3 text-xs">
                    <div className="min-w-0">
                      <p className="text-muted-foreground">Số phiếu</p>
                      <p className="font-medium text-foreground tabular-nums">
                        {stats.salesCount}
                      </p>
                    </div>
                    <div className="min-w-0">
                      <p className="text-muted-foreground">Công nợ</p>
                      <p className="truncate font-medium text-foreground tabular-nums">
                        {formatVnd(debt)}
                      </p>
                    </div>
                    <div className="min-w-0 text-right">
                      <p className="text-muted-foreground">Gần nhất</p>
                      <p className="font-medium text-foreground tabular-nums">
                        {stats.lastSaleDate
                          ? formatDate(stats.lastSaleDate)
                          : '—'}
                      </p>
                    </div>
                  </div>
                </div>
              )
            }}
          />
        </TabsContent>

        <TabsContent value="suppliers" className="space-y-4">
          <FilterBar
            onReset={
              supplierFilterActive
                ? () => {
                    setSupplierQuery('')
                    setSupplierStatus('all')
                  }
                : undefined
            }
          >
            <SearchInput
              value={supplierQuery}
              onChange={setSupplierQuery}
              placeholder="Tìm tên xưởng…"
            />
            <Select
              value={supplierStatus}
              onValueChange={(v) => setSupplierStatus(v as StatusFilter)}
            >
              <SelectTrigger
                aria-label="Trạng thái xưởng"
                className="w-full cursor-pointer bg-card sm:w-48"
              >
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Tất cả</SelectItem>
                <SelectItem value="active">Đang hoạt động</SelectItem>
                <SelectItem value="inactive">Ngừng hoạt động</SelectItem>
              </SelectContent>
            </Select>
          </FilterBar>

          <DataTable
            columns={supplierColumns}
            rows={supplierRows}
            getRowId={(s) => s.id}
            onRowClick={(s) => navigate(`/partners/suppliers/${s.id}`)}
            empty={
              <EmptyState
                title="Không tìm thấy xưởng phù hợp"
                description={
                  supplierFilterActive
                    ? 'Thử thay đổi từ khóa tìm kiếm hoặc bộ lọc trạng thái.'
                    : 'Thêm xưởng đầu tiên để bắt đầu quản lý.'
                }
                action={
                  supplierFilterActive ? (
                    <Button
                      type="button"
                      variant="outline"
                      className="cursor-pointer"
                      onClick={() => {
                        setSupplierQuery('')
                        setSupplierStatus('all')
                      }}
                    >
                      Xóa bộ lọc
                    </Button>
                  ) : (
                    <Button
                      type="button"
                      className="cursor-pointer"
                      onClick={openAdd}
                    >
                      Thêm xưởng
                    </Button>
                  )
                }
              />
            }
            mobileCard={(s) => {
              const stats = supplierStats(store, s.id)
              return (
                <div className="space-y-3 rounded-xl border border-border bg-card p-4">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0 space-y-1">
                      <p className="truncate font-medium text-foreground">
                        {s.name}
                      </p>
                      <ActiveBadge isActive={s.isActive} />
                    </div>
                    {renderSupplierMenu(s)}
                  </div>
                  <div className="grid grid-cols-3 gap-2 border-t border-border pt-3 text-xs">
                    <div className="min-w-0">
                      <p className="text-muted-foreground">Khách phục vụ</p>
                      <p className="font-medium text-foreground tabular-nums">
                        {stats.customersServed}
                      </p>
                    </div>
                    <div className="min-w-0">
                      <p className="text-muted-foreground">Chết ghi nhận</p>
                      <p className="font-medium text-foreground tabular-nums">
                        {formatQuantity(stats.deadRecorded)}
                      </p>
                    </div>
                    <div className="min-w-0 text-right">
                      <p className="text-muted-foreground">Chưa phân bổ</p>
                      <p
                        className={cn(
                          'font-medium tabular-nums',
                          stats.unallocated > 0
                            ? 'text-[var(--warning)]'
                            : 'text-foreground',
                        )}
                      >
                        {formatQuantity(stats.unallocated)}
                      </p>
                    </div>
                  </div>
                </div>
              )
            }}
          />
        </TabsContent>
      </Tabs>

      {/* Add / Edit Dialog (1 name field only) */}
      <Dialog
        open={formModal.open}
        onOpenChange={(open) =>
          setFormModal((prev) => ({
            ...prev,
            open,
            error: open ? prev.error : null,
          }))
        }
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{dialogTitle}</DialogTitle>
            <DialogDescription>
              {formModal.kind === 'customer'
                ? 'Nhập tên khách hàng để sử dụng trong bảng giá và phiếu khách.'
                : 'Nhập tên xưởng cung cấp để theo dõi giao dịch và đối soát cua chết.'}
            </DialogDescription>
          </DialogHeader>
          <form
            onSubmit={handleFormSubmit}
            data-entry-nav
            onKeyDownCapture={(e) => onEntryKeyDown(e)}
            className="space-y-4"
          >
            <div className="space-y-2">
              <Label htmlFor="partner-name-input">{dialogFieldLabel}</Label>
              <Input
                id="partner-name-input"
                type="text"
                autoFocus
                value={formModal.name}
                onChange={(e) =>
                  setFormModal((prev) => ({
                    ...prev,
                    name: e.target.value,
                    error: null,
                  }))
                }
                aria-invalid={Boolean(formModal.error)}
                aria-describedby={
                  formModal.error ? 'partner-name-error' : undefined
                }
                placeholder={
                  formModal.kind === 'customer'
                    ? 'Ví dụ: Nhà hàng Biển Xanh'
                    : 'Ví dụ: Xưởng Cà Mau'
                }
              />
              {formModal.error ? (
                <p
                  id="partner-name-error"
                  role="alert"
                  className="text-xs font-medium text-[var(--destructive)]"
                >
                  {formModal.error}
                </p>
              ) : null}
            </div>
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                className="cursor-pointer"
                onClick={() =>
                  setFormModal((prev) => ({ ...prev, open: false }))
                }
              >
                Hủy
              </Button>
              <Button type="submit" className="cursor-pointer">
                {formModal.editing ? 'Lưu thay đổi' : 'Thêm mới'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Deactivate Confirmation */}
      <ConfirmDialog
        open={Boolean(deactivateTarget)}
        onOpenChange={(open) => {
          if (!open) setDeactivateTarget(null)
        }}
        tone="destructive"
        title={
          deactivateTarget?.kind === 'customer'
            ? 'Ngừng hoạt động khách hàng?'
            : 'Ngừng hoạt động xưởng?'
        }
        description={
          deactivateTarget
            ? `"${deactivateTarget.partner.name}" sẽ không xuất hiện khi tạo giao dịch mới, nhưng toàn bộ lịch sử phiếu và bảng kê vẫn được giữ nguyên.`
            : undefined
        }
        confirmLabel="Ngừng hoạt động"
        onConfirm={handleConfirmDeactivate}
      />
    </div>
  )
}
