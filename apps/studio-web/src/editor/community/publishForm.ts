import type { Project3DSettings } from '@pxlb/document'

export type CommunityPublishOutputMode = '2d' | '3d' | 'both'

export interface CommunityColorUsageEntry {
  readonly hex: string
  readonly count: number
  readonly percentage: number
}

export interface CommunityColorUsageSummary {
  readonly totalOpaquePixels: number
  readonly uniqueColors: number
  readonly colors: readonly CommunityColorUsageEntry[]
}

function byteToHex(value: number): string {
  return value.toString(16).padStart(2, '0')
}

export function computeColorUsageFromPixels(
  pixels: Uint8ClampedArray,
  maxColors = 32,
): CommunityColorUsageSummary {
  const counts = new Map<string, number>()
  let totalOpaquePixels = 0

  for (let i = 0; i + 3 < pixels.length; i += 4) {
    const a = pixels[i + 3] ?? 0
    if (a === 0) continue
    totalOpaquePixels += 1
    const hex = `#${byteToHex(pixels[i] ?? 0)}${byteToHex(pixels[i + 1] ?? 0)}${byteToHex(pixels[i + 2] ?? 0)}`
    counts.set(hex, (counts.get(hex) ?? 0) + 1)
  }

  const sorted = [...counts.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
  const limit = Math.max(1, Math.min(256, maxColors))
  const colors: CommunityColorUsageEntry[] = sorted.slice(0, limit).map(([hex, count]) => ({
    hex,
    count,
    percentage: totalOpaquePixels > 0 ? Math.round((count / totalOpaquePixels) * 10_000) / 100 : 0,
  }))

  return {
    totalOpaquePixels,
    uniqueColors: counts.size,
    colors,
  }
}

export function normalizePublishTags(raw: string | readonly string[] | undefined): string[] {
  const parts = Array.isArray(raw) ? raw : typeof raw === 'string' ? raw.split(',') : []
  const seen = new Set<string>()
  const out: string[] = []
  for (const part of parts) {
    const clean = part
      .trim()
      .replace(/^#+/, '')
      .toLowerCase()
      .replace(/\s+/g, '-')
      .slice(0, 32)
    if (clean.length === 0 || seen.has(clean)) continue
    seen.add(clean)
    out.push(clean)
    if (out.length >= 12) break
  }
  return out
}

const COMMUNITY_UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const COMMUNITY_SLUG = /^[a-z0-9][a-z0-9-]{1,48}[a-z0-9]$/

function setCommunityRef(body: FormData, idField: string, slugField: string, raw: string): void {
  const value = raw.trim()
  if (COMMUNITY_UUID.test(value)) {
    body.set(idField, value.toLowerCase())
    return
  }
  const slug = value.toLowerCase()
  if (COMMUNITY_SLUG.test(slug)) {
    body.set(slugField, slug)
    return
  }
  body.set(idField, value)
}
export function buildPublishForm(input: {
  title: string
  caption: string
  projectId: string
  epoch: number
  png: Blob
  outputMode?: CommunityPublishOutputMode
  glb?: Blob
  threeDSettings?: Project3DSettings
  tags?: string | readonly string[]
  colorUsage?: CommunityColorUsageSummary | readonly CommunityColorUsageEntry[]
  allowPngDownload?: boolean
  forkedFrom?: string | null
  challengeId?: string | null
  groupId?: string | null
}): FormData {
  const body = new FormData()
  body.set('title', input.title)
  body.set('caption', input.caption)
  body.set('projectId', input.projectId)
  body.set('epoch', String(input.epoch))
  body.set('cover', input.png, 'cover.png')

  if (input.glb !== undefined) {
    body.set('model3d', input.glb, 'model.glb')
    body.set('outputMode', input.outputMode ?? 'both')
    if (input.threeDSettings !== undefined) {
      body.set('threeDSettings', JSON.stringify(input.threeDSettings))
    }
  } else if (input.outputMode !== undefined && input.outputMode !== '2d') {
    body.set('outputMode', input.outputMode)
  }

  if (input.tags !== undefined) {
    const normalizedTags = normalizePublishTags(input.tags)
    if (normalizedTags.length > 0) {
      body.set('tags', JSON.stringify(normalizedTags))
    }
  }
  if (input.colorUsage !== undefined) {
    body.set('colorUsage', JSON.stringify(input.colorUsage))
  }
  if (input.allowPngDownload !== undefined) {
    body.set('allowPngDownload', input.allowPngDownload ? 'true' : 'false')
  }
  if (typeof input.forkedFrom === 'string' && input.forkedFrom.trim().length > 0) {
    body.set('forkedFrom', input.forkedFrom.trim())
  }
  if (typeof input.challengeId === 'string' && input.challengeId.trim().length > 0) {
    setCommunityRef(body, 'challengeId', 'challengeSlug', input.challengeId)
  }
  if (typeof input.groupId === 'string' && input.groupId.trim().length > 0) {
    setCommunityRef(body, 'groupId', 'groupSlug', input.groupId)
  }

  return body
}
