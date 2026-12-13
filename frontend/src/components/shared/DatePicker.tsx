import * as React from 'react'
import { vi } from 'date-fns/locale/vi'
import { Calendar as CalendarIcon } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Calendar } from '@/components/ui/calendar'
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@/components/ui/popover'
import { formatDate } from '@/lib/format'
import { cn } from '@/lib/utils'
import { focusNextField } from '@/lib/entryNav'

export interface DatePickerProps {
  value: string | null
  onChange: (date: string | null) => void
  placeholder?: string
  invalid?: boolean
  id?: string
  disabled?: boolean
}

function parseIsoDate(dateStr: string | null): Date | undefined {
  if (!dateStr) return undefined
  const parts = dateStr.split('-')
  if (parts.length !== 3) return undefined
  const year = Number(parts[0])
  const month = Number(parts[1])
  const day = Number(parts[2])
  if (!year || !month || !day) return undefined
  return new Date(year, month - 1, day)
}

function toIsoDate(date: Date): string {
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

export function DatePicker({
  value,
  onChange,
  placeholder = 'Chọn ngày',
  invalid = false,
  id,
  disabled = false,
}: DatePickerProps) {
  const [open, setOpen] = React.useState(false)
  const triggerRef = React.useRef<HTMLButtonElement>(null)
  const advanceOnCloseRef = React.useRef(false)
  const selected = parseIsoDate(value)

  return (
    <Popover
      open={open}
      onOpenChange={(nextOpen) => {
        if (nextOpen) {
          advanceOnCloseRef.current = false
        }
        setOpen(nextOpen)
      }}
    >
      <PopoverTrigger asChild>
        <Button
          ref={triggerRef}
          id={id}
          type="button"
          variant="outline"
          disabled={disabled}
          aria-invalid={invalid || undefined}
          data-entry-picker=""
          data-empty={!value ? '' : undefined}
          className={cn(
            'w-full cursor-pointer justify-start bg-card text-left font-normal tabular-nums',
            !value && 'text-muted-foreground',
            invalid &&
              'border-destructive focus-visible:border-destructive focus-visible:ring-destructive/20',
          )}
        >
          <CalendarIcon className="size-4 shrink-0 text-muted-foreground" />
          <span className="truncate">
            {value ? formatDate(value) : placeholder}
          </span>
        </Button>
      </PopoverTrigger>
      <PopoverContent
        className="w-auto p-0"
        align="start"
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
        <Calendar
          autoFocus
          mode="single"
          locale={vi}
          weekStartsOn={1}
          selected={selected}
          defaultMonth={selected}
          onSelect={(day) => {
            if (day) {
              onChange(toIsoDate(day))
              advanceOnCloseRef.current = true
              setOpen(false)
            }
          }}
        />
      </PopoverContent>
    </Popover>
  )
}
