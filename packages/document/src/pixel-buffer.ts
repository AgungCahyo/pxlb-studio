import type { Id } from './ids'
import { MAX_CANVAS_AREA, MAX_CANVAS_SIZE, MIN_CANVAS_SIZE } from './constants'

export type PixelBufferKind = 'indexed8' | 'rgba8'

/**
 * Read-only byte view. `toUint8Array()` always returns a defensive copy, so a
 * caller can never mutate the bytes owned by a PixelBuffer through this API.
 */
export interface PixelBytes {
  readonly length: number
  byteAt(index: number): number
  toUint8Array(): Uint8Array
}

interface PixelBytesStorage {
  readonly view: PixelBytes
  setByte(index: number, value: number): void
}

export interface Indexed8Buffer {
  readonly kind: 'indexed8'
  readonly width: number
  readonly height: number
  readonly data: PixelBytes
  readonly paletteId: Id
}

export interface Rgba8Buffer {
  readonly kind: 'rgba8'
  readonly width: number
  readonly height: number
  readonly data: PixelBytes
}

export type PixelBuffer = Indexed8Buffer | Rgba8Buffer

function createBytes(length: number, clamped: boolean): PixelBytesStorage {
  if (!Number.isInteger(length) || length < 0) {
    throw new Error('Pixel byte length must be a non-negative integer')
  }
  const data = clamped ? new Uint8ClampedArray(length) : new Uint8Array(length)
  const view: PixelBytes = Object.freeze({
    length,
    byteAt(index: number): number {
      return data[index] ?? 0
    },
    toUint8Array(): Uint8Array {
      return new Uint8Array(data)
    },
  })
  return {
    view,
    setByte(index: number, value: number): void {
      data[index] = value
    },
  }
}

function createBytesFrom(
  values: Uint8Array | Uint8ClampedArray,
  clamped: boolean,
): PixelBytes {
  const storage = createBytes(values.length, clamped)
  for (let index = 0; index < values.length; index += 1) {
    storage.setByte(index, values[index] ?? 0)
  }
  return storage.view
}

export function createImmutablePixelBytes(
  values: Uint8Array | Uint8ClampedArray,
  clamped = false,
): PixelBytes {
  return createBytesFrom(values, clamped)
}

export function assertPixelDimensions(width: number, height: number): void {
  if (!Number.isInteger(width) || !Number.isInteger(height)) {
    throw new Error('Canvas dimensions must be integers')
  }
  if (
    width < MIN_CANVAS_SIZE ||
    height < MIN_CANVAS_SIZE ||
    width > MAX_CANVAS_SIZE ||
    height > MAX_CANVAS_SIZE
  ) {
    throw new Error(
      `Canvas dimensions must be ${MIN_CANVAS_SIZE}..${MAX_CANVAS_SIZE} on each axis`,
    )
  }
  if (width * height > MAX_CANVAS_AREA) {
    throw new Error(`Canvas area must not exceed ${MAX_CANVAS_AREA} pixels`)
  }
}

export function createEmptyPixelBuffer(
  kind: 'indexed8',
  width: number,
  height: number,
  paletteId: Id,
): Indexed8Buffer
export function createEmptyPixelBuffer(
  kind: 'rgba8',
  width: number,
  height: number,
): Rgba8Buffer
export function createEmptyPixelBuffer(
  kind: PixelBufferKind,
  width: number,
  height: number,
  paletteId?: Id,
): PixelBuffer {
  assertPixelDimensions(width, height)
  const length = kind === 'indexed8' ? width * height : width * height * 4
  const bytes = createBytes(length, kind === 'rgba8').view
  if (kind === 'indexed8') {
    if (!paletteId || paletteId.length === 0) {
      throw new Error('Indexed8 buffer requires a paletteId')
    }
    return { kind, width, height, data: bytes, paletteId }
  }
  return { kind, width, height, data: bytes }
}

export function createPixelBufferFromBytes(
  kind: 'indexed8',
  width: number,
  height: number,
  paletteId: Id,
  bytes: Uint8Array | Uint8ClampedArray,
): Indexed8Buffer
export function createPixelBufferFromBytes(
  kind: 'rgba8',
  width: number,
  height: number,
  bytes: Uint8Array | Uint8ClampedArray,
): Rgba8Buffer
export function createPixelBufferFromBytes(
  kind: PixelBufferKind,
  width: number,
  height: number,
  paletteIdOrBytes: Id | Uint8Array | Uint8ClampedArray,
  maybeBytes?: Uint8Array | Uint8ClampedArray,
): PixelBuffer {
  assertPixelDimensions(width, height)
  const expected = kind === 'indexed8' ? width * height : width * height * 4
  const bytes = maybeBytes ?? (paletteIdOrBytes as Uint8Array | Uint8ClampedArray)
  if (bytes.length !== expected) {
    throw new Error(`Expected ${expected} bytes, received ${bytes.length}`)
  }
  const data = createBytesFrom(bytes, kind === 'rgba8')
  if (kind === 'indexed8') {
    const paletteId = paletteIdOrBytes
    if (typeof paletteId !== 'string' || paletteId.length === 0) {
      throw new Error('Indexed8 buffer requires a paletteId')
    }
    return { kind, width, height, data, paletteId }
  }
  return { kind, width, height, data }
}

export function clonePixelBuffer(buffer: PixelBuffer): PixelBuffer {
  if (buffer.kind === 'indexed8') {
    return {
      ...buffer,
      data: createBytesFrom(buffer.data.toUint8Array(), false),
    }
  }
  return {
    ...buffer,
    data: createBytesFrom(buffer.data.toUint8Array(), true),
  }
}

export function pixelBufferEquals(left: PixelBuffer, right: PixelBuffer): boolean {
  if (
    left.kind !== right.kind ||
    left.width !== right.width ||
    left.height !== right.height
  ) {
    return false
  }
  if (left.kind === 'indexed8' && right.kind === 'indexed8') {
    if (left.paletteId !== right.paletteId) return false
    if (left.data.length !== right.data.length) return false
    for (let index = 0; index < left.data.length; index += 1) {
      if (left.data.byteAt(index) !== right.data.byteAt(index)) return false
    }
    return true
  }
  if (left.kind === 'rgba8' && right.kind === 'rgba8') {
    if (left.data.length !== right.data.length) return false
    for (let index = 0; index < left.data.length; index += 1) {
      if (left.data.byteAt(index) !== right.data.byteAt(index)) return false
    }
    return true
  }
  return false
}

export function assertBufferMatchesCanvas(
  buffer: PixelBuffer,
  width: number,
  height: number,
  colorMode: PixelBufferKind,
): void {
  if (buffer.kind !== colorMode) {
    throw new Error(`Buffer kind ${buffer.kind} does not match color mode ${colorMode}`)
  }
  if (buffer.width !== width || buffer.height !== height) {
    throw new Error('Buffer dimensions do not match canvas')
  }
}
