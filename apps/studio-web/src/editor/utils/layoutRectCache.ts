const rectCache = new WeakMap<Element, DOMRect>()
let listenersAttached = false
let globalEpoch = 0
const entryEpoch = new WeakMap<Element, number>()

function attachInvalidationListeners(): void {
  if (listenersAttached || typeof window === 'undefined') return
  listenersAttached = true
  const bump = (): void => {
    globalEpoch += 1
  }
  window.addEventListener('resize', bump, { passive: true })
  window.addEventListener('scroll', bump, { passive: true, capture: true })
}

export function invalidateAllCachedRects(): void {
  globalEpoch += 1
}

export function invalidateElementRect(el: Element | null | undefined): void {
  if (!el) return
  rectCache.delete(el)
}

export function getCachedBoundingClientRect(el: Element | null | undefined): DOMRect | undefined {
  if (!el) return undefined
  attachInvalidationListeners()
  if (entryEpoch.get(el) === globalEpoch) {
    const cached = rectCache.get(el)
    if (cached !== undefined) return cached
  }
  const rect = el.getBoundingClientRect()
  rectCache.set(el, rect)
  entryEpoch.set(el, globalEpoch)
  return rect
}
