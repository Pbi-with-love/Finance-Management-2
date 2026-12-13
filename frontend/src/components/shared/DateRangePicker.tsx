import * as React from 'react'
import { vi } from 'date-fns/locale/vi'
import { Calendar as CalendarIcon } from 'lucide-react'
import type { DateRange } from 'react-day-picker'
import { Button } from '@/components/ui/button'
import { Calendar } from '@/components/ui/calendar'
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@/components/ui/popover'
import { addDays, formatDate, todayBusinessDate } from '@/lib/format'
import { cn } from '@/lib/utils'

export interface DateRangeValue {
  from: string
  to: string
}

export interface DateRangePickerProps {
  value: DateRangeValue | null
  onChange: (range: DateRangeValue | null) => void
  presets?: boolean
}

function parseIsoDate(dateStr: string): Date {
  const [y, m, d] = dateStr.split('-').map(Number)
  return new Date(y, m - 1, d)
}

function toIsoDate(date: Date): string {
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

function pad2(n: number): string {
  return String(n).padStart(2, '0')
}

function lastDayOfMonth(year: number, month: number): number {
  return new Date(Date.UTC(year, month, 0)).getUTCDate()
}

function buildPresets(): { label: string; range: DateRangeValue }[] {
  const today = todayBusinessDate()
  const year = Number(today.slice(0, 4))
  const month = Number(today.slice(5, 7))
  const monthPrefix = `${year}-${pad2(month)}`
  const monthEnd = `${monthPrefix}-${pad2(lastDayOfMonth(year, month))}`

  const prevYear = month === 1 ? year - 1 : year
  const prevMonth = month === 1 ? 12 : month - 1
  const prevPrefix = `${prevYear}-${pad2(prevMonth)}`
  const prevEnd = `${prevPrefix}-${pad2(lastDayOfMonth(prevYear, prevMonth))}`

  return [
    { label: 'Hôm nay', range: { from: today, to: today } },
    { label: '7 ngày qua', range: { from: addDays(today, -6), to: today } },
    { label: '15 ngày qua', range: { from: addDays(today, -14), to: today } },
    {
      label: 'Nửa đầu tháng',
      range: { from: `${monthPrefix}-01`, to: `${monthPrefix}-15` },
    },
    {
      label: 'Nửa cuối tháng',
      range: { from: `${monthPrefix}-16`, to: monthEnd },
    },
    { label: 'Cả tháng', range: { from: `${monthPrefix}-01`, to: monthEnd } },
    {
      label: 'Tháng trước',
      range: { from: `${prevPrefix}-01`, to: prevEnd },
    },
  ]
}

export function DateRangePicker({
  value,
  onChange,
  presets = false,
}: DateRangePickerProps) {
  const [open, setOpen] = React.useState(false)

  const selected: DateRange | undefined = value
    ? { from: parseIsoDate(value.from), to: parseIsoDate(value.to) }
    : undefined

  const presetItems = React.useMemo(
    () => (presets ? buildPresets() : []),
    [presets],
  )

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          type="button"
          variant="outline"
          className={cn(
            'w-full cursor-pointer justify-start bg-card text-left font-normal tabular-nums sm:w-auto',
            !value && 'text-muted-foreground',
          )}
        >
          <CalendarIcon className="size-4 shrink-0 text-muted-foreground" />
          <span className="truncate">
            {value
              ? `${formatDate(value.from)} – ${formatDate(value.to)}`
              : 'Chọn khoảng ngày'}
          </span>
        </Button>
      </PopoverTrigger>
      <PopoverContent
        align="start"
        className="w-auto max-w-[calc(100vw-2rem)] p-0"
      >
        <div className="flex flex-col sm:flex-row">
          {presets ? (
            <div className="flex flex-row flex-wrap gap-1 border-b border-border p-2 sm:w-40 sm:flex-col sm:border-r sm:border-b-0">
              {presetItems.map((preset) => {
                const active =
                  value?.from === preset.range.from &&
                  value?.to === preset.range.to
                return (
                  <Button
                    key={preset.label}
                    type="button"
                    variant={active ? 'secondary' : 'ghost'}
                    size="sm"
                    onClick={() => {
                      onChange(preset.range)
                      setOpen(false)
                    }}
                    className="h-8 cursor-pointer justify-start px-2.5 text-xs font-normal"
                  >
                    {preset.label}
                  </Button>
                )
              })}
            </div>
          ) : null}
          <div className="flex flex-col">
            <Calendar
              mode="range"
              locale={vi}
              weekStartsOn={1}
              numberOfMonths={2}
              selected={selected}
              defaultMonth={selected?.from}
              onSelect={(next) => {
                if (!next?.from) {
                  onChange(null)
                  return
                }
                onChange({
                  from: toIsoDate(next.from),
                  to: toIsoDate(next.to ?? next.from),
                })
              }}
            />
            <div className="flex items-center justify-end gap-2 border-t border-border px-3 py-2">
              {value ? (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => {
                    onChange(null)
                    setOpen(false)
                  }}
                  className="cursor-pointer text-xs text-muted-foreground"
                >
                  Xóa
                </Button>
              ) : null}
              <Button
                type="button"
                size="sm"
                onClick={() => setOpen(false)}
                className="cursor-pointer text-xs"
              >
                Áp dụng
              </Button>
            </div>
          </div>
        </div>
      </PopoverContent>
    </Popover>
  )
}
