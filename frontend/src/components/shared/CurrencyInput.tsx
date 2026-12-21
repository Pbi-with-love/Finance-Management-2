import * as React from 'react'
import { Input } from '@/components/ui/input'
import {
  formatDecimal,
  formatPriceThousands,
  parseDecimal,
  parsePriceThousands,
} from '@/lib/format'
import { cn } from '@/lib/utils'

export interface CurrencyInputProps
  extends Omit<
    React.ComponentProps<'input'>,
    'value' | 'onChange' | 'type' | 'inputMode'
  > {
  value: number | null
  onChange: (vnd: number | null) => void
  unit?: 'thousand' | 'vnd'
  invalid?: boolean
  hideUnit?: boolean
}

function parseVndText(raw: string): number | null {
  const trimmed = raw.trim()
  if (!trimmed) return null
  const normalized = /^\d{1,3}(\.\d{3})+$/.test(trimmed)
    ? trimmed.replace(/\./g, '')
    : trimmed
  return parseDecimal(normalized, 0)
}

export const CurrencyInput = React.forwardRef<
  HTMLInputElement,
  CurrencyInputProps
>(function CurrencyInput(
  {
    value,
    onChange,
    unit = 'thousand',
    invalid = false,
    hideUnit = false,
    className,
    onBlur,
    onFocus,
    disabled,
    ...rest
  },
  ref,
) {
  const formatValue = React.useCallback(
    (v: number | null) => {
      if (v === null) return ''
      return unit === 'thousand'
        ? formatPriceThousands(v)
        : formatDecimal(Math.round(v))
    },
    [unit],
  )

  const parseValue = React.useCallback(
    (raw: string) =>
      unit === 'thousand' ? parsePriceThousands(raw) : parseVndText(raw),
    [unit],
  )

  const [text, setText] = React.useState<string>(() => formatValue(value))

  React.useEffect(() => {
    if (parseValue(text) !== value) {
      setText(formatValue(value))
    }
  }, [value, text, parseValue, formatValue])

  const suffix = unit === 'thousand' ? 'nghìn ₫/kg' : '₫'

  return (
    <div className="relative flex items-center">
      <Input
        ref={ref}
        type="text"
        inputMode="decimal"
        disabled={disabled}
        aria-invalid={invalid || rest['aria-invalid'] || undefined}
        value={text}
        onFocus={(e) => {
          e.currentTarget.select()
          onFocus?.(e)
        }}
        onBlur={(e) => {
          if (value !== null) {
            setText(formatValue(value))
          }
          onBlur?.(e)
        }}
        onChange={(e) => {
          const next = e.target.value
          setText(next)
          onChange(parseValue(next))
        }}
        className={cn(
          'bg-card text-right tabular-nums',
          hideUnit ? 'pr-3' : unit === 'thousand' ? 'pr-24' : 'pr-8',
          invalid &&
            'border-destructive focus-visible:border-destructive focus-visible:ring-destructive/20',
          className,
        )}
        {...rest}
      />
      {!hideUnit ? (
        <span
          className={cn(
            'pointer-events-none absolute right-3 text-xs text-muted-foreground select-none',
            disabled && 'opacity-50',
          )}
        >
          {suffix}
        </span>
      ) : null}
    </div>
  )
})
