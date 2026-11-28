import {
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
