import {
  createPixelBufferFromBytes,
  type Id,
  type PixelBuffer,
  type PixelBufferKind,
} from '@pxlb/document'
import {
  assertByteIndex,
  assertByteValue,
  copyBytes,
  expectedByteLength,
} from './shared'

/**
 * Mutable working storage. It is deliberately separate from the immutable
 * ProjectDocument snapshot. The internal typed array is private and never
 * exposed to callers.
 */
export interface WorkingPixelBuffer {
  readonly kind: PixelBufferKind
  readonly width: number
  readonly height: number
  readonly paletteId: Id | null
  readonly byteLength: number

  readByte(index: number): number
  writeByte(index: number, value: number): void
  copyBytesTo?(target: Uint8Array | Uint8ClampedArray): void
  clear(): void
  fill(value: number): void
  copyFrom(source: WorkingPixelBuffer): void
  clone(): WorkingPixelBuffer
  commit(): PixelBuffer
}

class WorkingPixelBufferImpl implements WorkingPixelBuffer {
  readonly kind: PixelBufferKind
  readonly width: number
  readonly height: number
  readonly paletteId: Id | null
  readonly byteLength: number
  #bytes: Uint8Array | Uint8ClampedArray

  constructor(
    kind: PixelBufferKind,
    width: number,
    height: number,
    paletteId: Id | null,
    source: Uint8Array | Uint8ClampedArray,
  ) {
    const expected = expectedByteLength(kind, width, height)
    if (source.length !== expected) {
      throw new Error(`Expected ${expected} bytes, received ${source.length}`)
    }
    if (kind === 'indexed8') {
      if (!paletteId || paletteId.length === 0) {
        throw new Error('Indexed8 working buffer requires a palette id')
      }
    } else if (paletteId !== null) {
      throw new Error('RGBA8 working buffer must not carry a palette id')
    }

    this.kind = kind
    this.width = width
    this.height = height
    this.paletteId = paletteId
    this.byteLength = expected
    this.#bytes = copyBytes(source, kind)
  }

  readByte(index: number): number {
    assertByteIndex(index, this.byteLength)
    return this.#bytes[index] ?? 0
  }

  writeByte(index: number, value: number): void {
    assertByteIndex(index, this.byteLength)
    assertByteValue(value)
    this.#bytes[index] = value
  }

  copyBytesTo(target: Uint8Array | Uint8ClampedArray): void {
    if (target.length !== this.byteLength) {
      throw new Error(`Expected ${this.byteLength} target bytes, received ${target.length}`)
    }
    target.set(this.#bytes)
  }

  clear(): void {
    this.#bytes.fill(0)
  }

  fill(value: number): void {
    assertByteValue(value)
    this.#bytes.fill(value)
  }

  copyFrom(source: WorkingPixelBuffer): void {
    if (
      source.kind !== this.kind ||
      source.width !== this.width ||
      source.height !== this.height ||
      source.paletteId !== this.paletteId
    ) {
      throw new Error('Working buffer shape mismatch')
    }
    if (source === this) return
    if (source instanceof WorkingPixelBufferImpl) {
      this.#bytes.set(source.#bytes)
      return
    }
    for (let index = 0; index < this.byteLength; index += 1) {
      this.#bytes[index] = source.readByte(index)
    }
  }

  clone(): WorkingPixelBuffer {
    return new WorkingPixelBufferImpl(
      this.kind,
      this.width,
      this.height,
      this.paletteId,
      this.#bytes,
    )
  }

  commit(): PixelBuffer {
    if (this.kind === 'indexed8') {
      return createPixelBufferFromBytes(
        'indexed8',
        this.width,
        this.height,
        this.paletteId as Id,
        this.#bytes,
      )
    }
    return createPixelBufferFromBytes('rgba8', this.width, this.height, this.#bytes)
  }
}

export function createWorkingPixelBuffer(
  kind: 'indexed8',
  width: number,
  height: number,
  paletteId: Id,
): WorkingPixelBuffer
export function createWorkingPixelBuffer(
  kind: 'rgba8',
  width: number,
  height: number,
): WorkingPixelBuffer
export function createWorkingPixelBuffer(
  kind: PixelBufferKind,
  width: number,
  height: number,
  paletteId?: Id,
): WorkingPixelBuffer {
  const byteLength = expectedByteLength(kind, width, height)
  const bytes =
    kind === 'rgba8' ? new Uint8ClampedArray(byteLength) : new Uint8Array(byteLength)
  return new WorkingPixelBufferImpl(kind, width, height, paletteId ?? null, bytes)
}

export function createWorkingFromImmutable(buffer: PixelBuffer): WorkingPixelBuffer {
  const bytes = buffer.data.toUint8Array()
  if (buffer.kind === 'indexed8') {
    return new WorkingPixelBufferImpl(
      'indexed8',
      buffer.width,
      buffer.height,
      buffer.paletteId,
      bytes,
    )
  }
  return new WorkingPixelBufferImpl('rgba8', buffer.width, buffer.height, null, bytes)
}

export function readByte(working: WorkingPixelBuffer, index: number): number {
  return working.readByte(index)
}

export function writeByte(working: WorkingPixelBuffer, index: number, value: number): void {
  working.writeByte(index, value)
}

export function clearWorkingBuffer(working: WorkingPixelBuffer): void {
  working.clear()
}

export function fillWorkingBuffer(working: WorkingPixelBuffer, value: number): void {
  working.fill(value)
}

export function copyWorkingBuffer(
  source: WorkingPixelBuffer,
  target: WorkingPixelBuffer,
): void {
  target.copyFrom(source)
}

export function cloneWorkingBuffer(working: WorkingPixelBuffer): WorkingPixelBuffer {
  return working.clone()
}

export function commitWorkingBuffer(working: WorkingPixelBuffer): PixelBuffer {
  return working.commit()
}

export function workingEquals(
  left: WorkingPixelBuffer,
  right: WorkingPixelBuffer,
): boolean {
  if (
    left.kind !== right.kind ||
    left.width !== right.width ||
    left.height !== right.height ||
    left.paletteId !== right.paletteId ||
    left.byteLength !== right.byteLength
  ) {
    return false
  }
  for (let index = 0; index < left.byteLength; index += 1) {
    if (left.readByte(index) !== right.readByte(index)) return false
  }
  return true
}
