import { useStore } from '@/mock/store'
import { EntityCombobox } from './EntityCombobox'

export interface SupplierComboboxProps {
  value: string | null
  onChange: (id: string | null) => void
  includeInactive?: boolean
  placeholder?: string
  invalid?: boolean
  id?: string
  disabled?: boolean
}

export function SupplierCombobox({
  value,
  onChange,
  includeInactive = false,
  placeholder = 'Chọn xưởng',
  invalid = false,
  id,
  disabled = false,
}: SupplierComboboxProps) {
  const { suppliers } = useStore()

  return (
    <EntityCombobox
      items={suppliers}
      value={value}
      onChange={onChange}
      includeInactive={includeInactive}
      placeholder={placeholder}
      searchPlaceholder="Tìm xưởng…"
      invalid={invalid}
      id={id}
      disabled={disabled}
    />
  )
}
