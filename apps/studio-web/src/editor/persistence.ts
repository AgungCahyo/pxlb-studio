import { createPixelBufferFromBytes, type ProjectDocument } from '@pxlb/document'

const GALLERY_KEY = 'pxlb.studio.gallery.v1'
const PREFS_KEY = 'pxlb.studio.prefs.v1'

export interface SavedProjectEntry {
  readonly id: string
  readonly title: string
  readonly width: number
  readonly height: number
  readonly layerCount: number
  readonly frameCount: number
  readonly updatedAt: string
  readonly thumbnailUrl: string | null
  readonly documentJson: string
}

export interface SerializedPixelBuffer {
  readonly kind: 'indexed8' | 'rgba8'
  readonly width: number
  readonly height: number
  readonly paletteId?: string
  readonly dataBase64: string
}

function uint8ToBase64(bytes: Uint8Array): string {
  let binary = ''
  const chunk = 0x8000
  for (let i = 0; i < bytes.length; i += chunk) {
    const slice = bytes.subarray(i, i + chunk)
    binary += String.fromCharCode(...slice)
  }
  return btoa(binary)
}

function base64ToUint8(base64: string): Uint8Array {
  const binary = atob(base64)
  const bytes = new Uint8Array(binary.length)
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i)
  }
  return bytes
}

export function serializeDocument(doc: ProjectDocument): string {
  const cels: Record<string, unknown> = {}
  for (const [id, cel] of Object.entries(doc.cels)) {
    const raw = cel.buffer.data.toUint8Array()
    cels[id] = {
      ...cel,
      buffer: {
        kind: cel.buffer.kind,
        width: cel.buffer.width,
        height: cel.buffer.height,
        paletteId: cel.buffer.kind === 'indexed8' ? cel.buffer.paletteId : undefined,
        dataBase64: uint8ToBase64(raw),
      },
    }
  }
  return JSON.stringify({ ...doc, cels })
}

export function deserializeDocument(json: string): ProjectDocument | null {
  try {
    const parsed = JSON.parse(json) as ProjectDocument & {
      cels: Record<
        string,
        {
          id: string
          layerId: string
          frameId: string
          opacity: number
          zIndexOverride: number | null
          linkedFrom: string | null
          buffer: SerializedPixelBuffer
        }
      >
    }
    const cels: ProjectDocument['cels'] = {}
    const rebuilt: Record<string, unknown> = {}
    for (const [id, cel] of Object.entries(parsed.cels)) {
      const bytes = base64ToUint8(cel.buffer.dataBase64)
      rebuilt[id] = {
        ...cel,
        buffer:
          cel.buffer.kind === 'indexed8'
            ? createPixelBufferFromBytes(
                'indexed8',
                cel.buffer.width,
                cel.buffer.height,
                cel.buffer.paletteId ?? parsed.palette.id,
                bytes,
              )
            : createPixelBufferFromBytes(
                'rgba8',
                cel.buffer.width,
                cel.buffer.height,
                bytes,
              ),
      }
    }
    Object.assign(cels, rebuilt)
    return { ...parsed, cels }
  } catch {
    return null
  }
}

export function renderThumbnailUrl(
  pixels: Uint8ClampedArray,
  width: number,
  height: number,
): string | null {
  try {
    const canvas = document.createElement('canvas')
    canvas.width = width
    canvas.height = height
    const ctx = canvas.getContext('2d')
    if (ctx === null) return null
    ctx.putImageData(new ImageData(new Uint8ClampedArray(pixels), width, height), 0, 0)
    return canvas.toDataURL('image/png')
  } catch {
    return null
  }
}

export function loadGalleryEntries(): SavedProjectEntry[] {
  try {
    const raw = window.localStorage.getItem(GALLERY_KEY)
    if (raw === null) return []
    const list = JSON.parse(raw)
    return Array.isArray(list) ? (list as SavedProjectEntry[]) : []
  } catch {
    return []
  }
}

export function saveProjectToGallery(
  doc: ProjectDocument,
  composite: Uint8ClampedArray,
): SavedProjectEntry[] {
  const entries = loadGalleryEntries()
  const nextEntry: SavedProjectEntry = {
    id: doc.id,
    title: doc.meta.title,
    width: doc.canvas.width,
    height: doc.canvas.height,
    layerCount: doc.rootLayerIds.length,
    frameCount: doc.frames.length,
    updatedAt: new Date().toISOString(),
    thumbnailUrl: renderThumbnailUrl(composite, doc.canvas.width, doc.canvas.height),
    documentJson: serializeDocument(doc),
  }
  const filtered = entries.filter((item) => item.id !== doc.id)
  const next = [nextEntry, ...filtered].slice(0, 24)
  try {
    window.localStorage.setItem(GALLERY_KEY, JSON.stringify(next))
  } catch {
    // Ignore quota errors cleanly.
  }
  return next
}

export function deleteProjectFromGallery(id: string): SavedProjectEntry[] {
  const next = loadGalleryEntries().filter((item) => item.id !== id)
  try {
    window.localStorage.setItem(GALLERY_KEY, JSON.stringify(next))
  } catch {
    // Ignore storage errors.
  }
  return next
}

export function loadWorkspacePrefs<T>(fallback: T): T {
  try {
    const raw = window.localStorage.getItem(PREFS_KEY)
    if (raw === null) return fallback
    return { ...fallback, ...(JSON.parse(raw) as Partial<T>) }
  } catch {
    return fallback
  }
}

export function saveWorkspacePrefs<T>(prefs: T): void {
  try {
    window.localStorage.setItem(PREFS_KEY, JSON.stringify(prefs))
  } catch {
    // Ignore storage errors.
  }
}
