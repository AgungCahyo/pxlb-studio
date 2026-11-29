import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type Dispatch,
  type MutableRefObject,
  type SetStateAction,
} from 'react'

export function useSyncedState<T>(
  initialState: T | (() => T),
): readonly [T, Dispatch<SetStateAction<T>>, MutableRefObject<T>] {
  const [state, setState] = useState<T>(initialState)
  const ref = useRef<T>(state)
  useEffect(() => {
    ref.current = state
  }, [state])
  return [state, setState, ref] as const
}

export function resolveStateAction<T>(action: SetStateAction<T>, previous: T): T {
  return typeof action === 'function' ? (action as (prev: T) => T)(previous) : action
}

/**
 * Like useSyncedState, but the ref is updated synchronously by the setter and is never
 * overwritten by a stale committed render. Use for state that is also written
 * imperatively (viewport zoom/pan), where an effect-based sync can roll the ref back.
 */
export function useImmediateRefState<T>(
  initialState: T | (() => T),
): readonly [T, Dispatch<SetStateAction<T>>, MutableRefObject<T>] {
  const [state, setStateRaw] = useState<T>(initialState)
  const ref = useRef<T>(state)
  const setState = useCallback<Dispatch<SetStateAction<T>>>((action) => {
    const next = resolveStateAction(action, ref.current)
    ref.current = next
    setStateRaw(next)
  }, [])
  return [state, setState, ref] as const
}
