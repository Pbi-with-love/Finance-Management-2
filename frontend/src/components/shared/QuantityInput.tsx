import * as React from 'react'
import { Input } from '@/components/ui/input'
import { formatDecimal, parseDecimal } from '@/lib/format'
import { cn } from '@/lib/utils'

export interface QuantityInputProps
  extends Omit<
    React.ComponentProps<'input'>,
    'value' | 'onChange' | 'type' | 'inputMode'
  > {
  value: number | null
  onChange: (kg: number | null) => void
  invalid?: boolean
  hideUnit?: boolean
}

export const QuantityInput = React.forwardRef<
  HTMLInputElement,
  QuantityInputProps
>(function QuantityInput(
  {
    value,
    onChange,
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
    (v: number | null) => (v === null ? '' : formatDecimal(v)),
    [],
  )

  const [text, setText] = React.useState<string>(() => formatValue(value))

  React.useEffect(() => {
    if (parseDecimal(text, 3) !== value) {
      setText(formatValue(value))
    }
  }, [value, text, formatValue])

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
          onChange(parseDecimal(next, 3))
        }}
        className={cn(
          'bg-card text-right tabular-nums',
          hideUnit ? 'pr-3' : 'pr-10',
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
          kg
        </span>
      ) : null}
    </div>
  )
})
