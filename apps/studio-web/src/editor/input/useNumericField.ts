import {
  useEffect,
  useRef,
  useState,
  type ChangeEvent,
  type KeyboardEvent,
  type WheelEvent,
} from 'react'
import {
  computeSteppedNumericValue,
  evaluateNumericDraft,
  type NumericCommit,
  type NumericConstraint,
} from './numericDraft'

/**
 * Draft text for a numeric field whose commit is an explicit action (Create, Apply, Enter).
 * Keystrokes never clamp the text and never produce a committed number.
 */
export function useNumericField(
  source: number,
  constraint: NumericConstraint,
  step = 1,
  resetToken?: unknown,
) {
  const [draft, setDraft] = useState(String(source))
  const [error, setError] = useState<string | null>(null)
  const focused = useRef(false)

  useEffect(() => {
    if (!focused.current) {
      setDraft(String(source))
      setError(null)
    }
  }, [source, resetToken])

  function validate(): NumericCommit {
    const result = evaluateNumericDraft(draft, constraint)
    setError(result.ok ? null : result.message)
    return result
  }

  function stepDraft(direction: 1 | -1, shiftKey: boolean, altKey: boolean): void {
    const current = evaluateNumericDraft(draft, {
      ...(constraint.integer !== undefined ? { integer: constraint.integer } : {}),
    })
    const start = current.ok ? current.value : source
    const next = computeSteppedNumericValue(start, direction, {
      step,
      ...(constraint.integer !== undefined ? { integer: constraint.integer } : {}),
      ...(constraint.min !== undefined ? { min: constraint.min } : {}),
      ...(constraint.max !== undefined ? { max: constraint.max } : {}),
      shiftKey,
      altKey,
    })
    const stepped = evaluateNumericDraft(String(next), constraint)
    if (!stepped.ok) {
      setError(stepped.message)
      return
    }
    setDraft(String(stepped.value))
    setError(null)
  }

  const inputProps = {
    className: 'numeric-input',
    type: 'text' as const,
    inputMode: constraint.integer === false ? ('decimal' as const) : ('numeric' as const),
    autoComplete: 'off' as const,
    enterKeyHint: 'done' as const,
    'aria-invalid': error !== null || undefined,
    title: error ?? undefined,
    'data-numeric-error': error ?? '',
    value: draft,
    onFocus: () => {
      focused.current = true
    },
    onBlur: () => {
      focused.current = false
      const result = evaluateNumericDraft(draft, constraint)
      setError(result.ok ? null : result.message)
    },
    onChange: (event: ChangeEvent<HTMLInputElement>) => {
      setDraft(event.target.value)
      setError(null)
    },
    onKeyDown: (event: KeyboardEvent<HTMLInputElement>) => {
      if (event.key === 'Escape' && (draft !== String(source) || error !== null)) {
        event.preventDefault()
        event.stopPropagation()
        setDraft(String(source))
        setError(null)
        return
      }
      if (event.key !== 'ArrowUp' && event.key !== 'ArrowDown') return
      event.preventDefault()
      event.stopPropagation()
      stepDraft(event.key === 'ArrowUp' ? 1 : -1, event.shiftKey, event.altKey)
    },
    onWheel: (event: WheelEvent<HTMLInputElement>) => {
      if (!focused.current) return
      if (Math.abs(event.deltaY) < 0.01 && Math.abs(event.deltaX) < 0.01) return
      event.preventDefault()
      event.stopPropagation()
      stepDraft(event.deltaY < 0 || event.deltaX > 0 ? 1 : -1, event.shiftKey, event.altKey)
    },
  }

  return { draft, setDraft, error, inputProps, validate }
}
