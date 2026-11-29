import { describe, expect, it } from 'vitest'
import { createDocument } from './document'
import { createDeterministicIdFactory } from './ids'
import { createPixelBufferFromBytes } from './pixel-buffer'
import type { ProjectDocument } from './types'
import { validateDocument } from './validation'

describe('document invariants', () => {
  it('accepts a canonical document', () => {
    const doc = createDocument({ idFactory: createDeterministicIdFactory(200) })
    expect(validateDocument(doc)).toEqual([])
  })

  it('detects duplicate frame ids', () => {
    const doc = createDocument({ idFactory: createDeterministicIdFactory(210) })
    const frame = doc.frames[0]
    if (!frame) throw new Error('Fixture is incomplete')
    const invalid: ProjectDocument = { ...doc, frames: [frame, { ...frame }] }
    expect(validateDocument(invalid).map((item) => item.code)).toContain('FRAME_DUPLICATE')
  })

  it('detects a cel with an out-of-range palette index', () => {
    const doc = createDocument({ idFactory: createDeterministicIdFactory(220) })
    const cel = Object.values(doc.cels)[0]
    if (!cel || cel.buffer.kind !== 'indexed8') throw new Error('Fixture is incomplete')
    const bytes = cel.buffer.data.toUint8Array()
    bytes[0] = doc.palette.colors.length
    const invalidBuffer = createPixelBufferFromBytes(
      'indexed8',
      cel.buffer.width,
      cel.buffer.height,
      cel.buffer.paletteId,
      bytes,
    )
    const invalid: ProjectDocument = {
      ...doc,
      cels: { [cel.id]: { ...cel, buffer: invalidBuffer } },
    }
    expect(validateDocument(invalid).map((item) => item.code)).toContain('PALETTE_INDEX')
  })

  it('detects an orphaned layer', () => {
    const doc = createDocument({ idFactory: createDeterministicIdFactory(230) })
    const layerId = doc.rootLayerIds[0]
    if (!layerId) throw new Error('Fixture is incomplete')
    const layer = doc.layers[layerId]
    if (!layer) throw new Error('Fixture is incomplete')
    const orphanId = 'orphan'
    const invalid: ProjectDocument = {
      ...doc,
      layers: { ...doc.layers, [orphanId]: { ...layer, id: orphanId, parentId: 'missing' } },
    }
    const codes = validateDocument(invalid).map((item) => item.code)
    expect(codes).toContain('LAYER_NOT_ROOT')
    expect(codes).toContain('PARENT_MISSING')
  })

  it('detects a frame tag outside the frame range', () => {
    const doc = createDocument({ idFactory: createDeterministicIdFactory(240) })
    const frame = doc.frames[0]
    if (!frame) throw new Error('Fixture is incomplete')
    const invalid: ProjectDocument = {
      ...doc,
      frames: [
        {
          ...frame,
          tags: [{ id: 'tag', label: 'bad', color: '#ff0000', start: 0, end: 5 }],
        },
      ],
    }
    expect(validateDocument(invalid).map((item) => item.code)).toContain('TAG_RANGE')
  })

  it('detects invalid cel offset and invalid off-canvas pixel entries', () => {
    const doc = createDocument({ idFactory: createDeterministicIdFactory(250) })
    const cel = Object.values(doc.cels)[0]!

    const badOffset: ProjectDocument = {
      ...doc,
      cels: { [cel.id]: { ...cel, offsetX: 1.5 } },
    }
    expect(validateDocument(badOffset).map((item) => item.code)).toContain('CEL_OFFSET')

    const badPixelCoord: ProjectDocument = {
      ...doc,
      cels: { [cel.id]: { ...cel, offCanvasPixels: [{ x: 0.5, y: -2, value: 1 }] } },
    }
    expect(validateDocument(badPixelCoord).map((item) => item.code)).toContain('CEL_OFFCANVAS_PIXEL')

    const badPaletteIndex: ProjectDocument = {
      ...doc,
      cels: {
        [cel.id]: {
          ...cel,
          offCanvasPixels: [{ x: -3, y: -1, value: doc.palette.colors.length }],
        },
      },
    }
    expect(validateDocument(badPaletteIndex).map((item) => item.code)).toContain('PALETTE_INDEX')
  })

  it('validates tileset name, tilesPerRow, arrangement, and layoutSlots', () => {
    const doc = createDocument({ idFactory: createDeterministicIdFactory(260) })
    const valid: ProjectDocument = {
      ...doc,
      tilesets: {
        ts1: {
          id: 'ts1',
          name: 'Terrain',
          tileWidth: 8,
          tileHeight: 8,
          tiles: [
            { id: 0, pixels: '' },
            { id: 1, pixels: '' },
          ],
          tilesPerRow: 4,
          arrangement: 'anywhere',
          layoutSlots: [0, null, 1],
        },
      },
    }
    expect(validateDocument(valid)).toEqual([])

    const invalid: ProjectDocument = {
      ...valid,
      tilesets: {
        ts1: {
          ...valid.tilesets!.ts1!,
          name: '   ',
          tilesPerRow: 0,
          layoutSlots: [0, 99, 0],
        },
      },
    }
    const codes = validateDocument(invalid).map((item) => item.code)
    expect(codes).toContain('TILESET_NAME')
    expect(codes).toContain('TILESET_COLUMNS')
    expect(codes).toContain('TILESET_LAYOUT_SLOT')
  })

  it('validates palette arrangement, columns, layoutSlots, and keeps addPaletteColor synced', async () => {
    const { addPaletteColor } = await import('./palette')
    const doc = createDocument({ idFactory: createDeterministicIdFactory(270) })
    const valid: ProjectDocument = {
      ...doc,
      palette: {
        ...doc.palette,
        arrangement: 'anywhere',
        columns: 6,
        layoutSlots: [doc.palette.colors[0]!, null, doc.palette.colors[1]!],
      },
    }
    expect(validateDocument(valid)).toEqual([])

    const expanded = addPaletteColor(valid.palette, '#ff00ff')
    expect(expanded.layoutSlots).toEqual([
      doc.palette.colors[0]!,
      null,
      doc.palette.colors[1]!,
      '#ff00ff',
    ])

    const invalid: ProjectDocument = {
      ...valid,
      palette: {
        ...valid.palette,
        arrangement: 'invalid' as unknown as 'packed',
        columns: 0,
        layoutSlots: ['#123456'],
      },
    }
    const codes = validateDocument(invalid).map((item) => item.code)
    expect(codes).toContain('PALETTE_ARRANGEMENT')
    expect(codes).toContain('PALETTE_COLUMNS')
    expect(codes).toContain('PALETTE_LAYOUT_SLOT')
  })

  it('validates per-artwork stats counters', () => {
    const doc = createDocument({ idFactory: createDeterministicIdFactory(280) })
    expect(doc.stats).toEqual({
      timeSpentSeconds: 0,
      strokeCount: 0,
      undoCount: 0,
      redoCount: 0,
    })
    const valid: ProjectDocument = {
      ...doc,
      stats: {
        timeSpentSeconds: 125,
        strokeCount: 42,
        undoCount: 5,
        redoCount: 2,
      },
    }
    expect(validateDocument(valid)).toEqual([])

    const invalid: ProjectDocument = {
      ...doc,
      stats: {
        timeSpentSeconds: -1,
        strokeCount: 1.5,
        undoCount: 0,
        redoCount: 0x100000000,
      },
    }
    expect(validateDocument(invalid).map((item) => item.code)).toEqual([
      'STATS_VALUE',
      'STATS_VALUE',
      'STATS_VALUE',
    ])
  })
})
