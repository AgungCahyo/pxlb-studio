import { describe, expect, it } from 'vitest'
import {
  createPixelBufferFromBytes,
  type PixelBuffer,
} from '@pxlb/document'
import {
  cloneImmutablePixelBuffer,
  createImmutablePixelBuffer,
  immutableByteLength,
  immutableEquals,
  immutableReadByte,
} from './immutable-buffer'
import {
  clearWorkingBuffer,
  cloneWorkingBuffer,
  commitWorkingBuffer,
  copyWorkingBuffer,
  createWorkingFromImmutable,
  createWorkingPixelBuffer,
  fillWorkingBuffer,
  readByte,
  workingEquals,
  writeByte,
} from './working-buffer'

const PALETTE_ID = 'palette-main'

function indexedSnapshot(value = 0): PixelBuffer {
  const bytes = new Uint8Array(8 * 8)
  bytes.fill(value)
  return createPixelBufferFromBytes('indexed8', 8, 8, PALETTE_ID, bytes)
}

function rgbaSnapshot(value = 0): PixelBuffer {
  const bytes = new Uint8Array(8 * 8 * 4)
  bytes.fill(value)
  return createPixelBufferFromBytes('rgba8', 8, 8, bytes)
}

describe('M1.3.1 core pixel operations', () => {
  it('allocates indexed8 and rgba8 immutable buffers with correct byte lengths', () => {
    const indexed = createImmutablePixelBuffer('indexed8', 8, 8, PALETTE_ID)
    const rgba = createImmutablePixelBuffer('rgba8', 8, 8)

    expect(immutableByteLength(indexed)).toBe(64)
    expect(immutableByteLength(rgba)).toBe(256)
    expect(immutableReadByte(indexed, 0)).toBe(0)
    expect(immutableReadByte(rgba, 255)).toBe(0)
  })

  it('validates dimensions and rejects missing palette id for indexed8', () => {
    expect(() => createImmutablePixelBuffer('rgba8', 7, 8)).toThrow(
      'Canvas dimensions must be',
    )
    expect(() =>
      createImmutablePixelBuffer('indexed8', 8, 8, ''),
    ).toThrow('requires a palette id')
  })

  it('does not expose a mutable typed array from an immutable buffer', () => {
    const buffer = createImmutablePixelBuffer('rgba8', 8, 8)
    const leaked = buffer.data.toUint8Array()
    leaked[0] = 255

    expect(immutableReadByte(buffer, 0)).toBe(0)
    expect('fill' in buffer.data).toBe(false)
    expect(Object.isFrozen(buffer.data)).toBe(true)
  })

  it('writes bytes only on a working buffer', () => {
    const working = createWorkingPixelBuffer('indexed8', 8, 8, PALETTE_ID)
    writeByte(working, 5, 3)

    expect(readByte(working, 5)).toBe(3)
  })

  it('rejects out-of-range indices and byte values', () => {
    const working = createWorkingPixelBuffer('indexed8', 8, 8, PALETTE_ID)
    expect(() => readByte(working, 64)).toThrow('Byte index out of range')
    expect(() => writeByte(working, -1, 1)).toThrow('Byte index out of range')
    expect(() => writeByte(working, 0, 256)).toThrow('Byte value must be')
    expect(() => writeByte(working, 0, 1.5)).toThrow('Byte value must be')
  })

  it('clears and fills working buffers without exposing internal bytes', () => {
    const working = createWorkingPixelBuffer('rgba8', 8, 8)
    fillWorkingBuffer(working, 200)
    expect(readByte(working, 0)).toBe(200)
    expect(readByte(working, 255)).toBe(200)

    clearWorkingBuffer(working)
    expect(readByte(working, 0)).toBe(0)
    expect(readByte(working, 255)).toBe(0)
  })

  it('clones working buffers as detached copies', () => {
    const working = createWorkingPixelBuffer('indexed8', 8, 8, PALETTE_ID)
    writeByte(working, 0, 4)
    const copy = cloneWorkingBuffer(working)

    expect(workingEquals(working, copy)).toBe(true)
    expect(copy).not.toBe(working)
    writeByte(copy, 0, 9)

    expect(readByte(working, 0)).toBe(4)
    expect(readByte(copy, 0)).toBe(9)
    expect(workingEquals(working, copy)).toBe(false)
  })

  it('copies between compatible working buffers and rejects incompatible shapes', () => {
    const source = createWorkingPixelBuffer('rgba8', 8, 8)
    fillWorkingBuffer(source, 12)
    const target = createWorkingPixelBuffer('rgba8', 8, 8)

    copyWorkingBuffer(source, target)
    expect(readByte(target, 42)).toBe(12)

    const wrongKind = createWorkingPixelBuffer('indexed8', 8, 8, PALETTE_ID)
    expect(() => copyWorkingBuffer(source, wrongKind)).toThrow('shape mismatch')

    const wrongSize = createWorkingPixelBuffer('rgba8', 9, 8)
    expect(() => copyWorkingBuffer(source, wrongSize)).toThrow('shape mismatch')
  })

  it('creates a working buffer from an immutable snapshot without aliasing', () => {
    const snapshot = indexedSnapshot(2)
    const working = createWorkingFromImmutable(snapshot)

    expect(readByte(working, 0)).toBe(2)
    writeByte(working, 0, 7)

    expect(immutableReadByte(snapshot, 0)).toBe(2)
  })

  it('commits a working buffer into a detached immutable buffer', () => {
    const working = createWorkingPixelBuffer('indexed8', 8, 8, PALETTE_ID)
    writeByte(working, 0, 5)
    const committed = commitWorkingBuffer(working)

    expect(immutableReadByte(committed, 0)).toBe(5)
    if (committed.kind !== 'indexed8') throw new Error('Unexpected buffer kind')
    expect(committed.paletteId).toBe(PALETTE_ID)

    writeByte(working, 0, 6)
    expect(immutableReadByte(committed, 0)).toBe(5)
  })

  it('preserves detached ownership across immutable clone and copy', () => {
    const original = rgbaSnapshot(3)
    const clone = cloneImmutablePixelBuffer(original)

    expect(immutableEquals(original, clone)).toBe(true)
    expect(clone).not.toBe(original)

    const working = createWorkingFromImmutable(clone)
    writeByte(working, 10, 99)
    const committed = commitWorkingBuffer(working)

    expect(immutableReadByte(original, 10)).toBe(3)
    expect(immutableReadByte(clone, 10)).toBe(3)
    expect(immutableReadByte(committed, 10)).toBe(99)
  })
})
