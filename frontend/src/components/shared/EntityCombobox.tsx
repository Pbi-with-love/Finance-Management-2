import * as React from 'react'
import { Check, ChevronsUpDown } from 'lucide-react'
import { Button } from '@/components/ui/button'
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from '@/components/ui/command'
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@/components/ui/popover'
import { cn } from '@/lib/utils'
import { focusNextField } from '@/lib/entryNav'

export interface ComboboxOption {
  id: string
  name: string
  isActive: boolean
  meta?: string
}

export interface EntityComboboxProps {
  items: ComboboxOption[]
  value: string | null
  onChange: (id: string | null) => void
  includeInactive?: boolean
  placeholder: string
  searchPlaceholder: string
  emptyText?: string
  invalid?: boolean
  id?: string
  disabled?: boolean
  renderCreateItem?: (
    query: string,
    closePopover: () => void,
  ) => React.ReactNode
}

export function normalizeVietnamese(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase()
    .trim()
}

export function EntityCombobox({
  items,
  value,
  onChange,
  includeInactive = false,
  placeholder,
  searchPlaceholder,
  emptyText = 'Không tìm thấy kết quả',
  invalid = false,
  id,
  disabled = false,
  renderCreateItem,
}: EntityComboboxProps) {
  const [open, setOpen] = React.useState(false)
  const [query, setQuery] = React.useState('')
  const triggerRef = React.useRef<HTMLButtonElement>(null)
  const searchInputRef = React.useRef<HTMLInputElement>(null)
  const advanceOnCloseRef = React.useRef(false)

  const selectedItem = React.useMemo(
    () => items.find((item) => item.id === value) ?? null,
    [items, value],
  )

  const visibleItems = React.useMemo(() => {
    const pool = includeInactive ? items : items.filter((item) => item.isActive)
    const normalizedQuery = normalizeVietnamese(query)
    if (!normalizedQuery) return pool
    return pool.filter(
      (item) =>
        normalizeVietnamese(item.name).includes(normalizedQuery) ||
        normalizeVietnamese(item.id).includes(normalizedQuery),
    )
  }, [items, includeInactive, query])

  const handleOpenChange = (nextOpen: boolean) => {
    if (nextOpen) {
      advanceOnCloseRef.current = false
    }
    setOpen(nextOpen)
    if (!nextOpen) {
      setQuery('')
    }
  }

  return (
    <Popover open={open} onOpenChange={handleOpenChange}>
      <PopoverTrigger asChild>
        <Button
          ref={triggerRef}
          id={id}
          type="button"
          variant="outline"
          role="combobox"
          aria-expanded={open}
          aria-invalid={invalid || undefined}
          data-empty={!selectedItem ? '' : undefined}
          disabled={disabled}
          onKeyDown={(e) => {
            if (
              !open &&
              e.key.length === 1 &&
              e.key !== ' ' &&
              !e.ctrlKey &&
              !e.metaKey &&
              !e.altKey &&
              !e.nativeEvent.isComposing &&
              e.nativeEvent.keyCode !== 229
            ) {
              e.preventDefault()
              setQuery(e.key)
              setOpen(true)
            }
          }}
          className={cn(
            'w-full cursor-pointer justify-between bg-card font-normal',
            !selectedItem && 'text-muted-foreground',
            invalid &&
              'border-destructive focus-visible:border-destructive focus-visible:ring-destructive/20',
          )}
        >
          <span className="truncate">
            {selectedItem ? selectedItem.name : placeholder}
          </span>
          <ChevronsUpDown className="ml-2 size-4 shrink-0 text-muted-foreground" />
        </Button>
      </PopoverTrigger>
      <PopoverContent
        align="start"
        className="w-[var(--radix-popover-trigger-width)] min-w-[240px] p-0"
        onOpenAutoFocus={(e) => {
          e.preventDefault()
          const input = searchInputRef.current
          if (input) {
            input.focus()
            const len = input.value.length
            input.setSelectionRange(len, len)
          }
        }}
        onCloseAutoFocus={(e) => {
          if (advanceOnCloseRef.current) {
            advanceOnCloseRef.current = false
            e.preventDefault()
            if (!triggerRef.current || !focusNextField(triggerRef.current)) {
              triggerRef.current?.focus()
            }
          }
        }}
      >
        <Command shouldFilter={false}>
          <CommandInput
            ref={searchInputRef}
            value={query}
            onValueChange={setQuery}
            placeholder={searchPlaceholder}
          />
          <CommandList>
            {visibleItems.length === 0 && !renderCreateItem ? (
              <CommandEmpty>{emptyText}</CommandEmpty>
            ) : null}
            <CommandGroup>
              {visibleItems.map((item) => (
                <CommandItem
                  key={item.id}
                  value={item.id}
                  onSelect={() => {
                    onChange(item.id)
                    advanceOnCloseRef.current = true
                    handleOpenChange(false)
                  }}
                  className="cursor-pointer"
                >
                  <Check
                    className={cn(
                      'size-4 shrink-0',
                      value === item.id ? 'opacity-100' : 'opacity-0',
                    )}
                  />
                  <span className="min-w-0 flex-1 truncate">{item.name}</span>
                  {item.meta ? (
                    <span className="shrink-0 text-xs text-muted-foreground">
                      {item.meta}
                    </span>
                  ) : null}
                  {!item.isActive ? (
                    <span className="shrink-0 text-xs text-muted-foreground">
                      Ngừng
                    </span>
                  ) : null}
                </CommandItem>
              ))}
              {renderCreateItem
                ? renderCreateItem(query, () => handleOpenChange(false))
                : null}
            </CommandGroup>
            {visibleItems.length === 0 && renderCreateItem && !query.trim() ? (
              <CommandEmpty>{emptyText}</CommandEmpty>
            ) : null}
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  )
}
