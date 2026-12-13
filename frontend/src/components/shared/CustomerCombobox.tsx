import { useStore } from '@/mock/store'
import { EntityCombobox } from './EntityCombobox'

export interface CustomerComboboxProps {
  value: string | null
  onChange: (id: string | null) => void
  includeInactive?: boolean
  placeholder?: string
  invalid?: boolean
  id?: string
  disabled?: boolean
}

export function CustomerCombobox({
  value,
  onChange,
  includeInactive = false,
  placeholder = 'Chọn khách hàng',
  invalid = false,
  id,
  disabled = false,
}: CustomerComboboxProps) {
  const { customers } = useStore()

  return (
    <EntityCombobox
      items={customers}
      value={value}
      onChange={onChange}
      includeInactive={includeInactive}
      placeholder={placeholder}
      searchPlaceholder="Tìm khách hàng…"
      invalid={invalid}
      id={id}
      disabled={disabled}
    />
  )
}
