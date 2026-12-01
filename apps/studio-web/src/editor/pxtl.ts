import { CANVAS_MAX_EDGE_CEILING } from './canvasLimits'
import { translateActive } from './locale'
import { zlibCompress, zlibDecompress } from './pxFormat'

/** Current timelapse frames start with this signature. Anything else is a legacy frame. */
export const TIMELAPSE_FRAME_SIGNATURE = 0xffffffff

export interface TimelapseFrame {
  readonly width: number
  readonly height: number
  /** Straight RGBA, row-major, length width * height * 4. */
  readonly rgba: Uint8Array
}

export type TimelapseDecodeFailure = 'empty' | 'legacy' | 'truncated' | 'color-size' | 'dimensions'

export type TimelapseDecodeResult =
  | { readonly ok: true; readonly frames: readonly TimelapseFrame[] }
  | { readonly ok: false; readonly reason: TimelapseDecodeFailure }

function concatBytes(parts: readonly Uint8Array[]): Uint8Array {
  const total = parts.reduce((sum, part) => sum + part.length, 0)
  const out = new Uint8Array(total)
  let offset = 0
  for (const part of parts) {
    out.set(part, offset)
    offset += part.length
  }
  return out
}

function premultiply(src: Uint8Array): Uint8Array {
  const out = new Uint8Array(src.length)
  for (let i = 0; i < src.length; i += 4) {
    const a = src[i + 3] ?? 0
    if (a === 255) {
      out[i] = src[i] ?? 0
      out[i + 1] = src[i + 1] ?? 0
      out[i + 2] = src[i + 2] ?? 0
      out[i + 3] = 255
    } else if (a === 0) {
      out[i + 3] = 0
    } else {
      out[i] = Math.round(((src[i] ?? 0) * a) / 255)
      out[i + 1] = Math.round(((src[i + 1] ?? 0) * a) / 255)
      out[i + 2] = Math.round(((src[i + 2] ?? 0) * a) / 255)
      out[i + 3] = a
    }
  }
  return out
}

function unpremultiply(src: Uint8Array): Uint8Array {
  const out = new Uint8Array(src.length)
  for (let i = 0; i < src.length; i += 4) {
    const a = src[i + 3] ?? 0
    if (a === 0 || a === 255) {
      out[i] = a === 0 ? 0 : (src[i] ?? 0)
      out[i + 1] = a === 0 ? 0 : (src[i + 1] ?? 0)
      out[i + 2] = a === 0 ? 0 : (src[i + 2] ?? 0)
      out[i + 3] = a
    } else {
      out[i] = Math.min(255, Math.round(((src[i] ?? 0) * 255) / a))
      out[i + 1] = Math.min(255, Math.round(((src[i + 1] ?? 0) * 255) / a))
      out[i + 2] = Math.min(255, Math.round(((src[i + 2] ?? 0) * 255) / a))
      out[i + 3] = a
    }
  }
  return out
}

function dimensionsFit(width: number, height: number): boolean {
  return (
    Number.isInteger(width) &&
    Number.isInteger(height) &&
    width >= 1 &&
    height >= 1 &&
    width <= CANVAS_MAX_EDGE_CEILING &&
    height <= CANVAS_MAX_EDGE_CEILING &&
    width * height <= CANVAS_MAX_EDGE_CEILING * CANVAS_MAX_EDGE_CEILING
  )
}

export function encodeTimelapseFrame(frame: TimelapseFrame): Uint8Array {
  if (!dimensionsFit(frame.width, frame.height)) {
    throw new Error(translateActive('pxtl.sizeOutsideCeiling'))
  }
  if (frame.rgba.length !== frame.width * frame.height * 4) {
    throw new Error(translateActive('pxtl.colorMismatch'))
  }
  const compressed = zlibCompress(premultiply(frame.rgba))
  const out = new Uint8Array(16 + compressed.length)
  const view = new DataView(out.buffer)
  view.setUint32(0, TIMELAPSE_FRAME_SIGNATURE, true)
  view.setUint32(4, frame.width, true)
  view.setUint32(8, frame.height, true)
  view.setUint32(12, compressed.length, true)
  out.set(compressed, 16)
  return out
}

/** A .pxtl file is TimelapseFrame records written one after another. */
export function encodeTimelapse(frames: readonly TimelapseFrame[]): Uint8Array {
  return concatBytes(frames.map((frame) => encodeTimelapseFrame(frame)))
}

/** Append one frame without rewriting the frames already in the stream. */
export function appendTimelapseFrame(existing: Uint8Array, frame: TimelapseFrame): Uint8Array {
  return concatBytes([existing, encodeTimelapseFrame(frame)])
}

export function decodeTimelapse(bytes: Uint8Array): TimelapseDecodeResult {
  if (bytes.length === 0) return { ok: false, reason: 'empty' }
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  const frames: TimelapseFrame[] = []
  let offset = 0
  while (offset < bytes.length) {
    if (bytes.length - offset < 16) return { ok: false, reason: 'truncated' }
    const signature = view.getUint32(offset, true)
    if (signature !== TIMELAPSE_FRAME_SIGNATURE) return { ok: false, reason: 'legacy' }
    const width = view.getUint32(offset + 4, true)
    const height = view.getUint32(offset + 8, true)
    const compressedLength = view.getUint32(offset + 12, true)
    if (!dimensionsFit(width, height)) return { ok: false, reason: 'dimensions' }
    const colorStart = offset + 16
    const colorEnd = colorStart + compressedLength
    if (compressedLength === 0 || colorEnd > bytes.length) return { ok: false, reason: 'truncated' }
    let raw: Uint8Array
    try {
      raw = zlibDecompress(bytes.subarray(colorStart, colorEnd))
    } catch {
      return { ok: false, reason: 'color-size' }
    }
    if (raw.length !== width * height * 4) return { ok: false, reason: 'color-size' }
    frames.push({ width, height, rgba: unpremultiply(raw) })
    offset = colorEnd
  }
  return { ok: true, frames }
}

export function timelapseStatus(result: TimelapseDecodeResult): string {
  if (!result.ok) {
    if (result.reason === 'empty') return translateActive('pxtl.status.empty')
    if (result.reason === 'legacy') return translateActive('pxtl.status.legacy', { bytes: 0 })
    if (result.reason === 'truncated') return translateActive('pxtl.status.truncated')
    if (result.reason === 'color-size') return translateActive('pxtl.status.colorSize')
    if (result.reason === 'dimensions') return translateActive('pxtl.status.dimensions')
    return translateActive('pxtl.status.colorSize')
  }
  const first = result.frames[0]
  if (first === undefined) return translateActive('pxtl.status.colorSize')
  return translateActive('pxtl.status.valid', {
    count: result.frames.length,
    unit:
      result.frames.length === 1
        ? translateActive('msg.frameUnitSingle')
        : translateActive('msg.frameUnitPlural'),
    width: first.width,
    height: first.height,
  })
}
