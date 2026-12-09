import { useEffect, useState } from 'react'

/** Tool windows stack from here. Color picker stays above this range. */
export const FLOATING_Z_BASE = 30

let order: string[] = []
const listeners = new Set<() => void>()

function notify(): void {
  for (const listener of listeners) listener()
}

export function bringFloatingSurface(id: string): void {
  const next = order.filter((item) => item !== id)
  next.push(id)
  order = next
  notify()
}

export function releaseFloatingSurface(id: string): void {
  if (!order.includes(id)) return
  order = order.filter((item) => item !== id)
  notify()
}

export function floatingZIndex(id: string): number {
  const index = order.indexOf(id)
  return Math.min(FLOATING_Z_BASE + (index < 0 ? 0 : index), 89)
}

export function frontFloatingSurface(): string | null {
  return order[order.length - 1] ?? null
}

export function subscribeFloatingStack(listener: () => void): () => void {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

export function resetFloatingStack(): void {
  order = []
  notify()
}

export function useFloatingLayer(id: string, active: boolean): number {
  const [, setVersion] = useState(0)
  useEffect(() => {
    const unsubscribe = subscribeFloatingStack(() => setVersion((value) => value + 1))
    if (active) bringFloatingSurface(id)
    return () => {
      unsubscribe()
      if (active) releaseFloatingSurface(id)
    }
  }, [active, id])
  return active ? floatingZIndex(id) : FLOATING_Z_BASE
}
