import type { DocumentEffect } from '@pxlb/document'
import { currentMaxCanvasEdge } from '../canvasLimits'

export interface EffectCacheEntry {
  readonly key: string
  readonly pixels: Uint8ClampedArray
  readonly byteLength: number
}

const MAX_CACHE_ENTRIES = 24
const MAX_CACHE_BYTES = 32 * 1024 * 1024

class EffectRenderLruCache {
  private entries = new Map<string, EffectCacheEntry>()
  private totalBytes = 0

  get(key: string): Uint8ClampedArray | null {
    const hit = this.entries.get(key)
    if (!hit) return null
    // Refresh recency
    this.entries.delete(key)
    this.entries.set(key, hit)
    return hit.pixels
  }

  set(key: string, pixels: Uint8ClampedArray): void {
    const byteLength = pixels.byteLength
    if (byteLength > MAX_CACHE_BYTES * 0.5) return
    const existing = this.entries.get(key)
    if (existing) {
      this.totalBytes -= existing.byteLength
      this.entries.delete(key)
    }
    this.entries.set(key, { key, pixels, byteLength })
    this.totalBytes += byteLength
    while (this.entries.size > MAX_CACHE_ENTRIES || this.totalBytes > MAX_CACHE_BYTES) {
      const oldestKey = this.entries.keys().next().value
      if (oldestKey === undefined) break
      const oldest = this.entries.get(oldestKey)
      if (oldest) this.totalBytes -= oldest.byteLength
      this.entries.delete(oldestKey)
    }
  }

  clear(): void {
    this.entries.clear()
    this.totalBytes = 0
  }

  size(): number {
    return this.entries.size
  }
}

export const effectRenderCache = new EffectRenderLruCache()

export function hashBytesFast(bytes: Uint8Array | Uint8ClampedArray): number {
  let h = 2166136261 >>> 0
  const len = bytes.length
  const step = len > 65536 ? Math.floor(len / 4096) : 1
  h = (h ^ len) >>> 0
  h = Math.imul(h, 16777619) >>> 0
  for (let i = 0; i < len; i += step) {
    h = (h ^ (bytes[i] ?? 0)) >>> 0
    h = Math.imul(h, 16777619) >>> 0
  }
  if (step > 1 && len > 0) {
    h = (h ^ (bytes[len - 1] ?? 0)) >>> 0
    h = Math.imul(h, 16777619) >>> 0
  }
  return h
}

export function buildEffectCacheKey(
  input: Uint8ClampedArray,
  width: number,
  height: number,
  effects: readonly DocumentEffect[],
  quality: 'draft' | 'full',
  selectionMask?: Uint8Array | null,
): string {
  const pxHash = hashBytesFast(input)
  const selHash = selectionMask ? hashBytesFast(selectionMask) : 0
  const fxSig = JSON.stringify(effects)
  return `${width}x${height}:${quality}:${pxHash}:${selHash}:${fxSig}`
}

export interface EffectBudgetAssessment {
  readonly heavy: boolean
  readonly exceedsRecommended: boolean
  readonly estimatedBufferMb: number
  readonly enabledCount: number
}

export function evaluateEffectResourceBudget(
  width: number,
  height: number,
  effects: readonly DocumentEffect[],
): EffectBudgetAssessment {
  const enabled = effects.filter((fx) => fx.enabled)
  const pixels = Math.max(1, width * height)
  const rgbaMb = (pixels * 4) / (1024 * 1024)
  const floatScratchMb = (pixels * 16) / (1024 * 1024)
  const maxRadius = enabled.reduce((acc, fx) => Math.max(acc, fx.params.radius, fx.params.blur ?? 0), 0)
  const estimatedBufferMb = Math.round((rgbaMb + floatScratchMb * (enabled.length > 0 ? 1.5 : 0)) * 10) / 10
  const maxEdge = currentMaxCanvasEdge()
  const heavy =
    enabled.length >= 5 ||
    (pixels >= 512 * 512 && enabled.length >= 2 && maxRadius >= 16)
  const exceedsRecommended =
    width > maxEdge ||
    height > maxEdge ||
    (pixels >= 1024 * 1024 && enabled.length >= 4)
  return {
    heavy,
    exceedsRecommended,
    estimatedBufferMb,
    enabledCount: enabled.length,
  }
}
