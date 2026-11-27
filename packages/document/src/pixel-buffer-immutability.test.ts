import { describe, expect, it } from 'vitest'
import { createDeterministicIdFactory } from './ids'
import {
  clonePixelBuffer,
  createEmptyPixelBuffer,
  createPixelBufferFromBytes,
  pixelBufferEquals,
} from './pixel-buffer'
import {
  createDocument,
  duplicateFrame,
  findCel,
  setCelBuffer,
} from './document'

describe('PixelBuffer immutability', () => {
  it('does not expose mutating typed-array methods', () => {
    const buffer = createEmptyPixelBuffer('indexed8', 8, 8, 'palette-1')
    expect(Object.isFrozen(buffer.data)).toBe(true)
    expect('fill' in buffer.data).toBe(false)
    expect('set' in buffer.data).toBe(false)
    expect('sort' in buffer.data).toBe(false)
    expect('setByte' in buffer.data).toBe(false)
  })

  it('returns a defensive copy from toUint8Array', () => {
    const buffer = createEmptyPixelBuffer('indexed8', 8, 8, 'palette-1')
    const leaked = buffer.data.toUint8Array()
    leaked[0] = 7
    expect(buffer.data.byteAt(0)).toBe(0)
  })

  it('clones bytes so external mutation cannot change another buffer', () => {
    const original = createEmptyPixelBuffer('indexed8', 8, 8, 'palette-1')
    const clone = clonePixelBuffer(original)
    const leaked = clone.data.toUint8Array()
    leaked.fill(3)

    expect(clone.data.byteAt(0)).toBe(0)
    expect(original.data.byteAt(0)).toBe(0)
    expect(clone).not.toBe(original)
    expect(pixelBufferEquals(clone, original)).toBe(true)
  })

  it('copies constructor input instead of retaining the caller reference', () => {
    const source = new Uint8Array(64)
    source.fill(5)
    const buffer = createPixelBufferFromBytes('indexed8', 8, 8, 'palette-1', source)
    source.fill(9)
    expect(buffer.data.byteAt(0)).toBe(5)
  })

  it('applies the same defensive-copy rule to rgba8', () => {
    const buffer = createEmptyPixelBuffer('rgba8', 8, 8)
    const leaked = buffer.data.toUint8Array()
    leaked[0] = 255
    expect(buffer.data.byteAt(0)).toBe(0)
  })

  it('keeps document writes isolated from linked cels', () => {
    const base = createDocument({ idFactory: createDeterministicIdFactory(300) })
    const layerId = base.rootLayerIds[0]
    if (!layerId) throw new Error('Fixture is incomplete')

    const duplicated = duplicateFrame(base, base.activeFrameId, { link: true })
    const sourceCel = findCel(duplicated, layerId, base.activeFrameId)
    const linkedCel = findCel(duplicated, layerId, duplicated.activeFrameId)
    if (!sourceCel || !linkedCel) throw new Error('Fixture is incomplete')

    const bytes = new Uint8Array(base.canvas.width * base.canvas.height)
    bytes[0] = 1
    const replacement = createPixelBufferFromBytes(
      'indexed8',
      base.canvas.width,
      base.canvas.height,
      base.palette.id,
      bytes,
    )
    const next = setCelBuffer(duplicated, linkedCel.id, replacement)
    const edited = next.cels[linkedCel.id]
    const source = next.cels[sourceCel.id]
    if (!edited || !source) throw new Error('Fixture is incomplete')

    expect(edited.buffer.data.byteAt(0)).toBe(1)
    expect(source.buffer.data.byteAt(0)).toBe(0)
    expect(edited.buffer).not.toBe(source.buffer)
  })
})
