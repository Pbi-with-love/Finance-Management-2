import * as React from 'react'
import { Plus } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { CommandItem } from '@/components/ui/command'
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
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { labels } from '@/lib/format'
import { useStore } from '@/mock/store'
import type { SeafoodCategory } from '@/mock/types'
import { EntityCombobox, normalizeVietnamese } from './EntityCombobox'

export interface SeafoodComboboxProps {
  value: string | null
  onChange: (id: string | null) => void
  includeInactive?: boolean
  placeholder?: string
  invalid?: boolean
  id?: string
  disabled?: boolean
  allowCreate?: boolean
}

export function SeafoodCombobox({
  value,
  onChange,
  includeInactive = false,
  placeholder = 'Chọn hải sản',
  invalid = false,
  id,
  disabled = false,
  allowCreate = false,
}: SeafoodComboboxProps) {
  const { seafood, addSeafood } = useStore()
  const [dialogOpen, setDialogOpen] = React.useState(false)
  const [newName, setNewName] = React.useState('')
  const [newCategory, setNewCategory] = React.useState<SeafoodCategory>('CRAB')
  const [formError, setFormError] = React.useState<string | null>(null)

  const items = React.useMemo(
    () =>
      seafood.map((item) => ({
        id: item.id,
        name: item.name,
        isActive: item.isActive,
        meta: labels.category[item.category],
      })),
    [seafood],
  )

  const handleOpenCreate = (query: string, closePopover: () => void) => {
    closePopover()
    setNewName(query.trim())
    setNewCategory('CRAB')
    setFormError(null)
    setDialogOpen(true)
  }

  const handleCreateSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    const trimmed = newName.trim()
    if (!trimmed) {
      setFormError('Vui lòng nhập tên hải sản')
      return
    }
    try {
      const created = addSeafood({ name: trimmed, category: newCategory })
      onChange(created.id)
      setDialogOpen(false)
    } catch (err) {
      setFormError(
        err instanceof Error ? err.message : 'Không thể thêm hải sản',
      )
    }
  }

  return (
    <>
      <EntityCombobox
        items={items}
        value={value}
        onChange={onChange}
        includeInactive={includeInactive}
        placeholder={placeholder}
        searchPlaceholder="Tìm hải sản…"
        invalid={invalid}
        id={id}
        disabled={disabled}
        renderCreateItem={
          allowCreate
            ? (query, closePopover) => {
                const trimmed = query.trim()
                if (!trimmed) return null
                const normalized = normalizeVietnamese(trimmed)
                const hasExact = items.some(
                  (item) => normalizeVietnamese(item.name) === normalized,
                )
                if (hasExact) return null
                return (
                  <CommandItem
                    value={`__create__${trimmed}`}
                    onSelect={() => handleOpenCreate(trimmed, closePopover)}
                    className="cursor-pointer font-medium text-primary"
                  >
                    <Plus className="size-4 shrink-0" />
                    <span>Thêm hải sản “{trimmed}”</span>
                  </CommandItem>
                )
              }
            : undefined
        }
      />

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="sm:max-w-md">
          <form onSubmit={handleCreateSubmit} className="space-y-4">
            <DialogHeader>
              <DialogTitle>Thêm hải sản mới</DialogTitle>
              <DialogDescription>
                Tạo nhanh mặt hàng hải sản mới vào danh mục.
              </DialogDescription>
            </DialogHeader>
            <div className="space-y-3">
              <div className="space-y-1.5">
                <Label htmlFor="quick-seafood-name">Tên hải sản</Label>
                <Input
                  id="quick-seafood-name"
                  value={newName}
                  onChange={(e) => {
                    setNewName(e.target.value)
                    setFormError(null)
                  }}
                  placeholder="Ví dụ: Cua gạch"
                  autoFocus
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="quick-seafood-category">Nhóm hàng</Label>
                <Select
                  value={newCategory}
                  onValueChange={(v) => setNewCategory(v as SeafoodCategory)}
                >
                  <SelectTrigger
                    id="quick-seafood-category"
                    className="w-full cursor-pointer"
                  >
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="CRAB">{labels.category.CRAB}</SelectItem>
                    <SelectItem value="SHRIMP">
                      {labels.category.SHRIMP}
                    </SelectItem>
                    <SelectItem value="OTHER">
                      {labels.category.OTHER}
                    </SelectItem>
                  </SelectContent>
                </Select>
              </div>
              {formError ? (
                <p className="text-sm text-destructive">{formError}</p>
              ) : null}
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
                Thêm hải sản
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </>
  )
}
