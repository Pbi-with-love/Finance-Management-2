import { useMemo, useState, type FormEvent } from 'react'
import { MoreHorizontal, Pencil, Plus, Power, PowerOff } from 'lucide-react'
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
import { onEntryKeyDown } from '@/lib/entryNav'
import { formatDate, labels } from '@/lib/format'
import { useDemoState, useStore } from '@/mock/store'
import type { Seafood, SeafoodCategory } from '@/mock/types'

type CategoryFilter = 'ALL' | SeafoodCategory
type StatusFilter = 'ALL' | 'ACTIVE' | 'INACTIVE'

const CATEGORIES: SeafoodCategory[] = ['CRAB', 'SHRIMP', 'OTHER']

export default function SeafoodPage() {
  const { seafood, addSeafood, updateSeafood, setSeafoodActive } = useStore()
  const demo = useDemoState()
  const navigate = useNavigate()
  const location = useLocation()

  const [query, setQuery] = useState('')
  const [categoryFilter, setCategoryFilter] = useState<CategoryFilter>('ALL')
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('ALL')

  const [dialogOpen, setDialogOpen] = useState(false)
  const [editing, setEditing] = useState<Seafood | null>(null)
  const [nameInput, setNameInput] = useState('')
  const [categoryInput, setCategoryInput] = useState<SeafoodCategory>('CRAB')
  const [formError, setFormError] = useState<string | null>(null)

  const [confirmTarget, setConfirmTarget] = useState<Seafood | null>(null)

  const hasFilter =
    query.trim() !== '' || categoryFilter !== 'ALL' || statusFilter !== 'ALL'

  const resetFilters = () => {
    setQuery('')
    setCategoryFilter('ALL')
    setStatusFilter('ALL')
  }

  const openAdd = () => {
    setEditing(null)
    setNameInput('')
    setCategoryInput('CRAB')
    setFormError(null)
    setDialogOpen(true)
  }

  const openEdit = (sf: Seafood) => {
    setEditing(sf)
    setNameInput(sf.name)
    setCategoryInput(sf.category)
    setFormError(null)
    setDialogOpen(true)
  }

  const handleReactivate = (sf: Seafood) => {
    setSeafoodActive(sf.id, true)
    toast.success(`Đã kích hoạt lại "${sf.name}"`)
  }

  const handleSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    try {
      if (editing) {
        const updated = updateSeafood(editing.id, {
          name: nameInput,
          category: categoryInput,
        })
        toast.success(`Đã cập nhật "${updated.name}"`)
      } else {
        const created = addSeafood({
          name: nameInput,
          category: categoryInput,
        })
        toast.success(`Đã thêm hải sản "${created.name}"`)
      }
      setDialogOpen(false)
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Không thể lưu hải sản')
    }
  }

  const filteredRows = useMemo(() => {
    const q = query.trim().toLowerCase()
    return seafood.filter((sf) => {
      if (q && !sf.name.toLowerCase().includes(q)) return false
      if (categoryFilter !== 'ALL' && sf.category !== categoryFilter) {
        return false
      }
      if (statusFilter === 'ACTIVE' && !sf.isActive) return false
      if (statusFilter === 'INACTIVE' && sf.isActive) return false
      return true
    })
  }, [seafood, query, categoryFilter, statusFilter])

  const renderActionMenu = (sf: Seafood) => (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          aria-label="Thao tác"
          className="cursor-pointer"
          onClick={(e) => e.stopPropagation()}
        >
          <MoreHorizontal className="size-4" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" onClick={(e) => e.stopPropagation()}>
        <DropdownMenuItem
          onSelect={() => openEdit(sf)}
          className="cursor-pointer"
        >
          <Pencil className="size-4" />
          <span>Sửa</span>
        </DropdownMenuItem>
        {sf.isActive ? (
          <DropdownMenuItem
            variant="destructive"
            onSelect={() => setConfirmTarget(sf)}
            className="cursor-pointer"
          >
            <PowerOff className="size-4" />
            <span>Ngừng hoạt động</span>
          </DropdownMenuItem>
        ) : (
          <DropdownMenuItem
            onSelect={() => handleReactivate(sf)}
            className="cursor-pointer"
          >
            <Power className="size-4" />
            <span>Kích hoạt lại</span>
          </DropdownMenuItem>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  )

  const columns: DataTableColumn<Seafood>[] = [
    {
      key: 'name',
      header: 'Tên hải sản',
      cell: (sf) => (
        <span className="font-medium text-foreground">{sf.name}</span>
      ),
    },
    {
      key: 'category',
      header: 'Nhóm',
      cell: (sf) => (
        <StatusBadge tone="info">{labels.category[sf.category]}</StatusBadge>
      ),
    },
    {
      key: 'unit',
      header: 'Đơn vị',
      cell: () => <span className="text-muted-foreground">kg</span>,
    },
    {
      key: 'status',
      header: 'Trạng thái',
      cell: (sf) => (
        <StatusBadge tone={sf.isActive ? 'success' : 'neutral'}>
          {sf.isActive ? 'Đang hoạt động' : 'Ngừng hoạt động'}
        </StatusBadge>
      ),
    },
    {
      key: 'updatedAt',
      header: 'Cập nhật lần cuối',
      cell: (sf) => (
        <span className="tabular-nums text-muted-foreground">
          {formatDate(sf.updatedAt.slice(0, 10))}
        </span>
      ),
    },
    {
      key: 'actions',
      header: 'Thao tác',
      align: 'right',
      cell: (sf) => renderActionMenu(sf),
    },
  ]

  const headerActions = (
    <Button type="button" onClick={openAdd} className="cursor-pointer">
      <Plus className="size-4" />
      <span>Thêm hải sản</span>
    </Button>
  )

  const renderBody = () => {
    if (demo === 'loading') {
      return <LoadingSkeleton variant="table" />
    }

    if (demo === 'error') {
      return (
        <ErrorState
          onRetry={() => navigate(location.pathname, { replace: true })}
        />
      )
    }

    if (demo === 'empty' || seafood.length === 0) {
      return (
        <EmptyState
          title="Chưa có loại hải sản nào"
          description="Thêm loại hải sản đầu tiên để sử dụng trong bảng giá và phiếu khách."
          action={
            <Button type="button" onClick={openAdd} className="cursor-pointer">
              Thêm hải sản
            </Button>
          }
        />
      )
    }

    return (
      <div className="space-y-4">
        <FilterBar onReset={hasFilter ? resetFilters : undefined}>
          <SearchInput
            value={query}
            onChange={setQuery}
            placeholder="Tìm theo tên hải sản…"
            aria-label="Tìm theo tên hải sản"
          />

          <Select
            value={categoryFilter}
            onValueChange={(val) => setCategoryFilter(val as CategoryFilter)}
          >
            <SelectTrigger
              aria-label="Lọc theo nhóm"
              className="w-full cursor-pointer bg-card sm:w-44"
            >
              <span className="text-muted-foreground">Nhóm:</span>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="ALL" className="cursor-pointer">
                Tất cả
              </SelectItem>
              {CATEGORIES.map((cat) => (
                <SelectItem key={cat} value={cat} className="cursor-pointer">
                  {labels.category[cat]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          <Select
            value={statusFilter}
            onValueChange={(val) => setStatusFilter(val as StatusFilter)}
          >
            <SelectTrigger
              aria-label="Lọc theo trạng thái"
              className="w-full cursor-pointer bg-card sm:w-52"
            >
              <span className="text-muted-foreground">Trạng thái:</span>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="ALL" className="cursor-pointer">
                Tất cả
              </SelectItem>
              <SelectItem value="ACTIVE" className="cursor-pointer">
                Đang hoạt động
              </SelectItem>
              <SelectItem value="INACTIVE" className="cursor-pointer">
                Ngừng hoạt động
              </SelectItem>
            </SelectContent>
          </Select>
        </FilterBar>

        <DataTable
          columns={columns}
          rows={filteredRows}
          getRowId={(sf) => sf.id}
          empty={
            <EmptyState
              title="Không tìm thấy loại hải sản phù hợp"
              description="Thử thay đổi từ khóa hoặc bộ lọc để xem các loại hải sản khác."
              action={
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={resetFilters}
                  className="cursor-pointer"
                >
                  Xóa lọc
                </Button>
              }
            />
          }
          mobileCard={(sf) => (
            <div className="space-y-3 rounded-xl border border-border bg-card p-4">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0 space-y-1.5">
                  <p className="truncate font-medium text-foreground">
                    {sf.name}
                  </p>
                  <div className="flex flex-wrap items-center gap-2">
                    <StatusBadge tone="info">
                      {labels.category[sf.category]}
                    </StatusBadge>
                    <span className="text-xs text-muted-foreground">
                      Đơn vị: kg
                    </span>
                  </div>
                </div>
                <div className="shrink-0">{renderActionMenu(sf)}</div>
              </div>

              <div className="flex items-center justify-between gap-2 border-t border-border pt-2.5 text-xs">
                <StatusBadge tone={sf.isActive ? 'success' : 'neutral'}>
                  {sf.isActive ? 'Đang hoạt động' : 'Ngừng hoạt động'}
                </StatusBadge>
                <span className="tabular-nums text-muted-foreground">
                  Cập nhật: {formatDate(sf.updatedAt.slice(0, 10))}
                </span>
              </div>
            </div>
          )}
        />
      </div>
    )
  }

  return (
    <div className="space-y-6">
      <PageHeader title="Danh mục hải sản" actions={headerActions} />

      {renderBody()}

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="sm:max-w-md">
          <form
            onSubmit={handleSubmit}
            data-entry-nav
            onKeyDownCapture={(e) => onEntryKeyDown(e)}
            className="space-y-4"
          >
            <DialogHeader>
              <DialogTitle>
                {editing ? 'Sửa loại hải sản' : 'Thêm loại hải sản'}
              </DialogTitle>
              <DialogDescription>
                Nhập tên và chọn nhóm phân loại cho hải sản.
              </DialogDescription>
            </DialogHeader>

            <div className="space-y-4 py-1">
              <div className="space-y-1.5">
                <Label htmlFor="seafood-name">Tên hải sản</Label>
                <Input
                  id="seafood-name"
                  value={nameInput}
                  onChange={(e) => {
                    setNameInput(e.target.value)
                    if (formError) setFormError(null)
                  }}
                  placeholder="Ví dụ: Cua gạch, Tôm sú…"
                  aria-invalid={Boolean(formError)}
                  aria-describedby={formError ? 'seafood-name-error' : undefined}
                  autoFocus
                />
                {formError ? (
                  <p
                    id="seafood-name-error"
                    role="alert"
                    className="text-xs font-medium text-destructive"
                  >
                    {formError}
                  </p>
                ) : null}
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="seafood-category">Nhóm</Label>
                <Select
                  value={categoryInput}
                  onValueChange={(val) => setCategoryInput(val as SeafoodCategory)}
                >
                  <SelectTrigger
                    id="seafood-category"
                    className="w-full cursor-pointer"
                  >
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {CATEGORIES.map((cat) => (
                      <SelectItem
                        key={cat}
                        value={cat}
                        className="cursor-pointer"
                      >
                        {labels.category[cat]}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setDialogOpen(false)}
                className="cursor-pointer"
              >
                Hủy
              </Button>
              <Button type="submit" className="cursor-pointer">
                {editing ? 'Lưu thay đổi' : 'Thêm mới'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={Boolean(confirmTarget)}
        onOpenChange={(open) => {
          if (!open) setConfirmTarget(null)
        }}
        tone="destructive"
        title="Ngừng hoạt động hải sản?"
        description={
          confirmTarget
            ? `"${confirmTarget.name}" sẽ không còn xuất hiện trong các biểu mẫu tạo mới, nhưng toàn bộ lịch sử bảng giá, phiếu khách và bảng kê trước đây vẫn được giữ nguyên.`
            : undefined
        }
        confirmLabel="Ngừng hoạt động"
        onConfirm={() => {
          if (!confirmTarget) return
          setSeafoodActive(confirmTarget.id, false)
          toast.success(`Đã ngừng hoạt động "${confirmTarget.name}"`)
          setConfirmTarget(null)
        }}
      />
    </div>
  )
}
