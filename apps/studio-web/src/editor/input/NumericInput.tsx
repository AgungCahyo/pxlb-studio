import {
  useEffect,
  useRef,
  useState,
  type InputHTMLAttributes,
  type KeyboardEvent,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
  type WheelEvent,
} from 'react'
import {
  computeSteppedNumericValue,
  evaluateNumericDraft,
  type NumericConstraint,
} from './numericDraft'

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
  /** Fine step applied when Alt is held (ArrowUp/ArrowDown/Wheel). */
  readonly fineStep?: number
  /** Coarse multiplier applied when Shift is held (default 10). */
  readonly coarseMultiplier?: number
  /** Enables mouse-wheel stepping while focused (default true). */
  readonly allowWheel?: boolean
  /** Also allow mouse-wheel stepping when hovered even without prior focus. */
  readonly wheelOnHover?: boolean
  /** Optional unit badge rendered inside a compact wrapper beside the input. */
  readonly unit?: string
  /** Optional default value enabling reset via double-click on wrapper/label or reset button. */
  readonly defaultValue?: number
  /** When true, calls onCommit during typing whenever the draft parses into a valid value. */
  readonly commitOnValidChange?: boolean
  /** Called only with a value that already satisfies the constraints. */
  readonly onCommit: (value: number) => void
  /** Optional raw-draft listener invoked as the user types or reverts on Escape. */
  readonly onRawChange?: (raw: string) => void
  /** Invoked when Escape is pressed and the draft already equals value. */
  readonly onEscapeClean?: (event: KeyboardEvent<HTMLInputElement>) => void
  /** Invoked when Enter is pressed and the draft already equals value. */
  readonly onEnterClean?: (event: KeyboardEvent<HTMLInputElement>) => void
}

export function NumericInput({
  value,
  min,
  max,
  integer = true,
  step = 1,
  fineStep,
  coarseMultiplier = 10,
  allowWheel = true,
  wheelOnHover = false,
  unit,
  defaultValue,
  commitOnValidChange = false,
  onCommit,
  onRawChange,
  onEscapeClean,
  onEnterClean,
  className,
  title,
  onBlur,
  onKeyDown,
  onFocus,
  onWheel,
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
  const inputRef = useRef<HTMLInputElement | null>(null)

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

  function stepBy(
    direction: 1 | -1,
    modifiers: { readonly shiftKey?: boolean; readonly altKey?: boolean } = {},
  ): void {
    const current = evaluateNumericDraft(draft, { integer })
    const start = current.ok ? current.value : value
    const next = computeSteppedNumericValue(start, direction, {
      step,
      ...(fineStep !== undefined ? { fineStep } : {}),
      coarseMultiplier,
      integer,
      ...(min !== undefined ? { min } : {}),
      ...(max !== undefined ? { max } : {}),
      ...(modifiers.shiftKey ? { shiftKey: true } : {}),
      ...(modifiers.altKey ? { altKey: true } : {}),
    })
    const stepped = evaluateNumericDraft(String(next), constraint)
    if (!stepped.ok) {
      setError(stepped.message)
      return
    }
    setError(null)
    setDraft(String(stepped.value))
    onRawChange?.(String(stepped.value))
    if (stepped.value !== value) onCommit(stepped.value)
  }

  function handleKeyDown(event: KeyboardEvent<HTMLInputElement>): void {
    onKeyDown?.(event)
    if (event.defaultPrevented) return
    const dirty = draft !== String(value) || error !== null
    if (event.key === 'Escape') {
      if (dirty) {
        event.preventDefault()
        event.stopPropagation()
        setDraft(String(value))
        setError(null)
        onRawChange?.(String(value))
        return
      }
      onEscapeClean?.(event)
      return
    }
    if (event.key === 'Enter') {
      event.preventDefault()
      const ok = commit(draft)
      if (ok && !dirty) {
        onEnterClean?.(event)
      }
      return
    }
    if (
      event.altKey &&
      defaultValue !== undefined &&
      (event.key === 'Backspace' || event.key === 'Delete')
    ) {
      event.preventDefault()
      event.stopPropagation()
      const resetVal = evaluateNumericDraft(String(defaultValue), constraint)
      if (resetVal.ok) {
        setError(null)
        setDraft(String(resetVal.value))
        onRawChange?.(String(resetVal.value))
        if (resetVal.value !== value) onCommit(resetVal.value)
      }
      return
    }
    if (event.key === 'ArrowUp' || event.key === 'ArrowDown') {
      event.preventDefault()
      event.stopPropagation()
      stepBy(event.key === 'ArrowUp' ? 1 : -1, {
        shiftKey: event.shiftKey,
        altKey: event.altKey,
      })
    }
  }

  function handleWheel(event: WheelEvent<HTMLInputElement>): void {
    onWheel?.(event)
    if (event.defaultPrevented || !allowWheel || rest.disabled) return
    if (!wheelOnHover && !focused.current) return
    if (Math.abs(event.deltaY) < 0.01 && Math.abs(event.deltaX) < 0.01) return
    event.preventDefault()
    event.stopPropagation()
    const direction: 1 | -1 = event.deltaY < 0 || event.deltaX > 0 ? 1 : -1
    stepBy(direction, {
      shiftKey: event.shiftKey,
      altKey: event.altKey,
    })
  }

  const inputEl = (
    <input
      {...rest}
      ref={inputRef}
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
      onWheel={handleWheel}
    />
  )

  if (unit === undefined) {
    return inputEl
  }

  return (
    <span className="numeric-input-unit-wrap">
      {inputEl}
      <span className="numeric-input-unit" aria-hidden="true">
        {unit}
      </span>
    </span>
  )
}

export interface NumericScrubLabelProps {
  readonly label: ReactNode
  readonly value: number
  readonly min?: number
  readonly max?: number
  readonly integer?: boolean
  readonly step?: number
  readonly fineStep?: number
  readonly coarseMultiplier?: number
  readonly defaultValue?: number
  readonly disabled?: boolean
  readonly className?: string
  readonly title?: string
  readonly onChange: (value: number) => void
}

/**
 * Scrubbable label for numeric fields: horizontal drag adjusts value with Shift (coarse)
 * and Alt (fine) scaling; double-click resets to defaultValue when provided.
 */
export function NumericScrubLabel({
  label,
  value,
  min,
  max,
  integer = true,
  step = 1,
  fineStep,
  coarseMultiplier = 10,
  defaultValue,
  disabled = false,
  className,
  title,
  onChange,
}: NumericScrubLabelProps) {
  const dragRef = useRef<{
    pointerId: number
    startX: number
    startValue: number
    lastCommitted: number
    moved: boolean
  } | null>(null)
  const [scrubbing, setScrubbing] = useState(false)

  useEffect(() => {
    if (!scrubbing) return
    const onKey = (event: globalThis.KeyboardEvent): void => {
      if (event.key !== 'Escape' || dragRef.current === null) return
      const initial = dragRef.current.startValue
      dragRef.current = null
      setScrubbing(false)
      onChange(initial)
    }
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  }, [scrubbing, onChange])

  const handlePointerDown = (event: ReactPointerEvent<HTMLSpanElement>): void => {
    if (disabled || event.button !== 0) return
    event.preventDefault()
    event.stopPropagation()
    try {
      event.currentTarget.setPointerCapture(event.pointerId)
    } catch {
      // ignore synthetic events
    }
    dragRef.current = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startValue: value,
      lastCommitted: value,
      moved: false,
    }
    setScrubbing(true)
  }

  const handlePointerMove = (event: ReactPointerEvent<HTMLSpanElement>): void => {
    const st = dragRef.current
    if (st === null || st.pointerId !== event.pointerId) return
    const dx = event.clientX - st.startX
    if (!st.moved && Math.abs(dx) < 3) return
    st.moved = true
    const pxPerStep = event.altKey ? 6 : 3
    const steps = Math.round(dx / pxPerStep)
    const dir: 1 | -1 = steps >= 0 ? 1 : -1
    const absSteps = Math.abs(steps)
    const unitStep =
      event.shiftKey
        ? step * coarseMultiplier
        : event.altKey
          ? (fineStep ?? (integer ? Math.min(1, step) : Math.max(0.001, Number((step / 10).toPrecision(4)))))
          : step
    const nextRaw = st.startValue + dir * absSteps * unitStep
    const next = computeSteppedNumericValue(nextRaw, 1, {
      step: 0,
      integer,
      ...(min !== undefined ? { min } : {}),
      ...(max !== undefined ? { max } : {}),
    })
    if (next !== st.lastCommitted) {
      st.lastCommitted = next
      onChange(next)
    }
  }

  const endScrub = (event: ReactPointerEvent<HTMLSpanElement>): void => {
    const st = dragRef.current
    if (st === null || st.pointerId !== event.pointerId) return
    dragRef.current = null
    setScrubbing(false)
    if (
      typeof event.currentTarget.hasPointerCapture === 'function' &&
      event.currentTarget.hasPointerCapture(event.pointerId)
    ) {
      event.currentTarget.releasePointerCapture(event.pointerId)
    }
  }

  return (
    <span
      className={`numeric-scrub-label ${scrubbing ? 'scrubbing' : ''} ${className ?? ''}`}
      title={title}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={endScrub}
      onPointerCancel={endScrub}
      onDoubleClick={(event) => {
        if (disabled || defaultValue === undefined) return
        event.preventDefault()
        event.stopPropagation()
        onChange(defaultValue)
      }}
    >
      {label}
    </span>
  )
}
