import { SupplierCombobox } from '@/components/shared/SupplierCombobox'
import { Button } from '@/components/ui/button'
import { Label } from '@/components/ui/label'
import { useStore } from '@/mock/store'

export interface DefaultSupplierFieldProps {
  id: string
  value: string | null
  onChange: (id: string | null) => void
}

export function DefaultSupplierField({
  id,
  value,
  onChange,
}: DefaultSupplierFieldProps) {
  const { suppliers } = useStore()
  const selectedSupplier = value
    ? (suppliers.find((s) => s.id === value) ?? null)
    : null
  const isInactive = selectedSupplier !== null && !selectedSupplier.isActive

  return (
    <div className="space-y-2">
      <Label htmlFor={id}>
        Xưởng mặc định{' '}
        <span className="font-normal text-muted-foreground">
          (không bắt buộc)
        </span>
      </Label>
      <div className="flex items-center gap-2">
        <div className="min-w-0 flex-1">
          <SupplierCombobox
            id={id}
            value={value}
            onChange={onChange}
            placeholder="Chưa chọn xưởng mặc định"
          />
        </div>
        {value !== null ? (
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="h-9 shrink-0 cursor-pointer"
            onClick={() => {
              onChange(null)
              document.getElementById(id)?.focus()
              requestAnimationFrame(() => document.getElementById(id)?.focus())
            }}
          >
            Bỏ chọn
          </Button>
        ) : null}
      </div>
      {isInactive ? (
        <p className="text-xs text-muted-foreground">
          Xưởng này đã ngừng hoạt động — sẽ không tự điền vào phiếu mới.
        </p>
      ) : null}
    </div>
  )
}
