import { useEffect, useRef, useState, type InputHTMLAttributes, type KeyboardEvent } from 'react'
import { evaluateNumericDraft, type NumericConstraint } from './numericDraft'

type NativeInputProps = Omit<
  InputHTMLAttributes<HTMLInputElement>,
  'value' | 'onChange' | 'type' | 'min' | 'max' | 'inputMode'
>

export interface NumericInputProps extends NativeInputProps {
  readonly value: number
  readonly min?: number
  readonly max?: number
  readonly integer?: boolean
  readonly step?: number
  /** When true, calls onCommit during typing whenever the draft parses into a valid value. */
  readonly commitOnValidChange?: boolean
  /** Called only with a value that already satisfies the constraints. */
  readonly onCommit: (value: number) => void
  /** Optional raw-draft listener invoked as the user types or reverts on Escape. */
  readonly onRawChange?: (raw: string) => void
}

export function NumericInput({
  value,
  min,
  max,
  integer = true,
  step = 1,
  commitOnValidChange = false,
  onCommit,
  onRawChange,
  className,
  title,
  onBlur,
  onKeyDown,
  onFocus,
  ...rest
}: NumericInputProps) {
  const constraint: NumericConstraint = {
    ...(min !== undefined ? { min } : {}),
    ...(max !== undefined ? { max } : {}),
    integer,
  }
  const [draft, setDraft] = useState(String(value))
  const [error, setError] = useState<string | null>(null)
  const focused = useRef(false)

  useEffect(() => {
    if (!focused.current) {
      setDraft(String(value))
      setError(null)
    }
  }, [value])

  function commit(raw: string): boolean {
    const result = evaluateNumericDraft(raw, constraint)
    if (!result.ok) {
      setError(result.message)
      return false
    }
    setError(null)
    setDraft(String(result.value))
    if (result.value !== value) onCommit(result.value)
    return true
  }

  function stepBy(direction: 1 | -1): void {
    const current = evaluateNumericDraft(draft, { integer })
    const start = current.ok ? current.value : value
    const next = start + direction * step
    const stepped = evaluateNumericDraft(String(next), constraint)
    if (!stepped.ok) {
      setError(stepped.message)
      return
    }
    setError(null)
    setDraft(String(stepped.value))
    if (stepped.value !== value) onCommit(stepped.value)
  }

  function handleKeyDown(event: KeyboardEvent<HTMLInputElement>): void {
    onKeyDown?.(event)
    if (event.defaultPrevented) return
    if (event.key === 'Escape') {
      const dirty = draft !== String(value) || error !== null
      if (dirty) {
        event.preventDefault()
        event.stopPropagation()
        setDraft(String(value))
        setError(null)
        onRawChange?.(String(value))
      }
      return
    }
    if (event.key === 'Enter') {
      event.preventDefault()
      commit(draft)
      return
    }
    if (event.key === 'ArrowUp' || event.key === 'ArrowDown') {
      event.preventDefault()
      stepBy(event.key === 'ArrowUp' ? 1 : -1)
    }
  }

  return (
    <input
      {...rest}
      className={className === undefined ? 'numeric-input' : `numeric-input ${className}`}
      type="text"
      inputMode={integer ? 'numeric' : 'decimal'}
      autoComplete="off"
      enterKeyHint="done"
      aria-invalid={error !== null || undefined}
      title={error ?? title}
      data-numeric-error={error ?? ''}
      value={draft}
      onFocus={(event) => {
        focused.current = true
        onFocus?.(event)
      }}
      onChange={(event) => {
        const nextRaw = event.target.value
        setDraft(nextRaw)
        setError(null)
        onRawChange?.(nextRaw)
        if (commitOnValidChange) {
          const parsed = evaluateNumericDraft(nextRaw, constraint)
          if (parsed.ok && parsed.value !== value) {
            onCommit(parsed.value)
          }
        }
      }}
      onBlur={(event) => {
        focused.current = false
        commit(draft)
        onBlur?.(event)
      }}
      onKeyDown={handleKeyDown}
    />
  )
}
