import { existsSync, readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import {
  addFrame,
  addFrameTag,
  createDocument,
  createPixelBufferFromBytes,
  setCelBuffer,
} from '@pxlb/document'
import { encodePxBinary, zlibDecompress } from './pxFormat'

const REPO_ROOT = resolve(__dirname, '../../../..')

interface ReferenceParsedPx {
  readonly docId: string
  readonly compatVersion: number
  readonly width: number
  readonly height: number
  readonly colorDepth: number
  readonly layerNames: readonly string[]
  readonly groupNames: readonly string[]
  readonly paletteCount: number
  readonly tagNames: readonly string[]
  readonly frameContents: ReadonlyMap<string, Uint8Array>
}

class StrictPxStreamWalker {
  private readonly view: DataView
  private pos = 0

  constructor(private readonly buf: Uint8Array) {
    this.view = new DataView(buf.buffer, buf.byteOffset, buf.byteLength)
  }

  get remaining(): number {
    return Math.max(0, this.buf.length - this.pos)
  }

  readU8(): number {
    const v = this.view.getUint8(this.pos)
    this.pos += 1
    return v
  }

  readU16(): number {
    const v = this.view.getUint16(this.pos, true)
    this.pos += 2
    return v
  }

  readU32(): number {
    const v = this.view.getUint32(this.pos, true)
    this.pos += 4
    return v
  }

  readU64(): number {
    const lo = this.readU32()
    const hi = this.readU32()
    return hi * 0x100000000 + lo
  }

  readBytes(len: number): Uint8Array {
    const out = this.buf.slice(this.pos, this.pos + len)
    this.pos += len
    return out
  }

  readUtf8(len: number): string {
    return new TextDecoder().decode(this.readBytes(len))
  }

  skip(len: number): void {
    this.pos += len
  }
}

function walkBinaryStreamUsingPluginOffsets(bytes: Uint8Array): ReferenceParsedPx {
  const r = new StrictPxStreamWalker(bytes)
  // 64B Artwork header: u64 totalSize, u8 docIdLen, u16 compatVersion, 53 zeros
  const totalSize = r.readU64()
  expect(totalSize).toBe(bytes.length)
  const docIdLen = r.readU8()
  const compatVersion = r.readU16()
  r.skip(53)

  const docId = r.readUtf8(docIdLen)
  const width = r.readU32()
  const height = r.readU32()

  // Root entries: 16B header + 1B idLen + id
  const rootCount = r.readU64()
  for (let i = 0; i < rootCount; i += 1) {
    const size = r.readU32()
    r.skip(12)
    r.skip(size)
  }

  // Groups: 32B header (u32 size, u8 idLen, u8 nameLen, ...)
  const groupCount = r.readU64()
  const groupNames: string[] = []
  for (let i = 0; i < groupCount; i += 1) {
    const gSize = r.readU32()
    const idLen = r.readU8()
    const nameLen = r.readU8()
    r.skip(26)
    const gc = new StrictPxStreamWalker(r.readBytes(gSize))
    gc.skip(idLen)
    groupNames.push(gc.readUtf8(nameLen))
  }

  // Regular layers: 32B header (u32 size, u8 idLen, u8 nameLen, ...)
  const layerCount = r.readU64()
  const layerNames: string[] = []
  for (let i = 0; i < layerCount; i += 1) {
    const lSize = r.readU32()
    const idLen = r.readU8()
    const nameLen = r.readU8()
    r.skip(26)
    const lc = new StrictPxStreamWalker(r.readBytes(lSize))
    lc.skip(idLen)
    layerNames.push(lc.readUtf8(nameLen))
  }

  // FrameContents: 32B header (u64 contentSize, u8 idLen, u32 uncompressedLen, u32 compressedLen, ...)
  const fcCount = r.readU64()
  const frameContents = new Map<string, Uint8Array>()
  for (let i = 0; i < fcCount; i += 1) {
    const contentSize = r.readU64()
    const idLen = r.readU8()
    const uncompressedLen = r.readU32()
    const compressedLen = r.readU32()
    r.skip(15)
    const fcc = new StrictPxStreamWalker(r.readBytes(contentSize))
    const cid = fcc.readUtf8(idLen)
    const compressed = fcc.readBytes(compressedLen)
    const raw = compressed.length > 0 ? zlibDecompress(compressed) : new Uint8Array(uncompressedLen)
    expect(raw.length).toBe(uncompressedLen)
    frameContents.set(cid, raw)
  }

  // Palette: u64 count * 4B RGBA
  const paletteCount = r.readU64()
  r.skip(paletteCount * 4)

  // ReferenceLayers: u64 count * (32B header + content)
  const refCount = r.readU64()
  for (let i = 0; i < refCount; i += 1) {
    const rSize = r.readU32()
    r.skip(28)
    r.skip(rSize)
  }

  // RefPNGs
  const refPngCount = r.readU64()
  for (let i = 0; i < refPngCount; i += 1) {
    const pngLen = r.readU64()
    r.skip(pngLen)
  }

  // SymmetryLines: 16B header + content
  const symCount = r.readU64()
  for (let i = 0; i < symCount; i += 1) {
    const sSize = r.readU32()
    r.skip(12)
    r.skip(sSize)
  }

  // Tags: 16B header (u32 size, u8 idLen, u8 nameLen, 10 zeros)
  const tagCount = r.readU64()
  const tagNames: string[] = []
  for (let i = 0; i < tagCount; i += 1) {
    const tSize = r.readU32()
    const tidLen = r.readU8()
    const tnameLen = r.readU8()
    r.skip(10)
    const tc = new StrictPxStreamWalker(r.readBytes(tSize))
    tc.skip(tidLen)
    tagNames.push(tc.readUtf8(tnameLen))
  }

  // Tilesets, TilemapLayers, TilemapFrameContents
  const tsCount = r.readU64()
  for (let i = 0; i < tsCount; i += 1) {
    const tSize = r.readU32()
    r.skip(28)
    r.skip(tSize)
  }
  const tmLayerCount = r.readU64()
  for (let i = 0; i < tmLayerCount; i += 1) {
    const tlSize = r.readU32()
    r.skip(28)
    r.skip(tlSize)
  }
  const tmContentCount = r.readU64()
  for (let i = 0; i < tmContentCount; i += 1) {
    const tcSize = r.readU64()
    r.skip(24)
    r.skip(tcSize)
  }

  const colorDepth = r.readU8()
  return {
    docId,
    compatVersion,
    width,
    height,
    colorDepth,
    layerNames,
    groupNames,
    paletteCount,
    tagNames,
    frameContents,
  }
}

describe('FIO-ECO-002 Godot & Unity .px importer plugins', () => {
  it('ships complete Godot 4 EditorImportPlugin and Unity UPM ScriptedImporter packages', () => {
    const requiredFiles = [
      'integrations/godot-px-importer/README.md',
      'integrations/godot-px-importer/addons/pxlb_px_importer/plugin.cfg',
      'integrations/godot-px-importer/addons/pxlb_px_importer/px_plugin.gd',
      'integrations/godot-px-importer/addons/pxlb_px_importer/px_binary_parser.gd',
      'integrations/godot-px-importer/addons/pxlb_px_importer/px_import_plugin.gd',
      'integrations/unity-px-importer/README.md',
      'integrations/unity-px-importer/package.json',
      'integrations/unity-px-importer/Runtime/Pxlb.PxImporter.Runtime.asmdef',
      'integrations/unity-px-importer/Runtime/PxDocument.cs',
      'integrations/unity-px-importer/Editor/Pxlb.PxImporter.Editor.asmdef',
      'integrations/unity-px-importer/Editor/PxBinaryParser.cs',
      'integrations/unity-px-importer/Editor/PxScriptedImporter.cs',
    ]
    for (const rel of requiredFiles) {
      expect(existsSync(resolve(REPO_ROOT, rel)), `missing ${rel}`).toBe(true)
    }

    const godotCfg = readFileSync(
      resolve(REPO_ROOT, 'integrations/godot-px-importer/addons/pxlb_px_importer/plugin.cfg'),
      'utf8',
    )
    expect(godotCfg).toContain('script="px_plugin.gd"')

    const unityPkg = JSON.parse(
      readFileSync(resolve(REPO_ROOT, 'integrations/unity-px-importer/package.json'), 'utf8'),
    ) as { name: string; unity: string }
    expect(unityPkg.name).toBe('com.pxlb.px-importer')
    expect(unityPkg.unity).toBe('2021.3')

    const unityImporter = readFileSync(
      resolve(REPO_ROOT, 'integrations/unity-px-importer/Editor/PxScriptedImporter.cs'),
      'utf8',
    )
    expect(unityImporter).toContain('[ScriptedImporter(1, "px")]')
    expect(unityImporter).toContain('int unityY = h - 1 - y')
  })

  it('keeps header/record byte constants aligned across pxFormat.ts, Godot GDScript, and Unity C# parsers', () => {
    const gd = readFileSync(
      resolve(REPO_ROOT, 'integrations/godot-px-importer/addons/pxlb_px_importer/px_binary_parser.gd'),
      'utf8',
    )
    const cs = readFileSync(
      resolve(REPO_ROOT, 'integrations/unity-px-importer/Editor/PxBinaryParser.cs'),
      'utf8',
    )

    const gdExpectedConstants = [
      'ARTWORK_HEADER_SIZE := 64',
      'ENTRY_HEADER_SIZE := 16',
      'GROUP_HEADER_SIZE := 32',
      'LAYER_HEADER_SIZE := 32',
      'FRAME_HEADER_SIZE := 32',
      'FRAME_CONTENT_HEADER_SIZE := 32',
      'REF_LAYER_HEADER_SIZE := 32',
      'SYMMETRY_HEADER_SIZE := 16',
      'TAG_HEADER_SIZE := 16',
      'TILESET_HEADER_SIZE := 32',
      'TILEMAP_LAYER_HEADER_SIZE := 32',
      'TILEMAP_CONTENT_HEADER_SIZE := 32',
      'COLOR_DEPTH_RGBA8 := 0',
      'COLOR_DEPTH_INDEXED8 := 1',
    ]
    for (const token of gdExpectedConstants) {
      expect(gd).toContain(token)
    }

    const csExpectedConstants = [
      'ArtworkHeaderSize = 64;',
      'EntryHeaderSize = 16;',
      'GroupHeaderSize = 32;',
      'LayerHeaderSize = 32;',
      'FrameHeaderSize = 32;',
      'FrameContentHeaderSize = 32;',
      'ReferenceLayerHeaderSize = 32;',
      'SymmetryHeaderSize = 16;',
      'TagHeaderSize = 16;',
      'TilesetHeaderSize = 32;',
      'TilemapLayerHeaderSize = 32;',
      'TilemapContentHeaderSize = 32;',
    ]
    for (const token of csExpectedConstants) {
      expect(cs).toContain(token)
    }
  })

  it('walks encoded RGBA8 and Indexed8 multi-layer/multi-frame/tagged .px fixtures with zero offset drift', () => {
    let rgbaDoc = createDocument({
      id: 'hero_rgba',
      title: 'Hero RGBA',
      width: 8,
      height: 8,
      colorMode: 'rgba8',
      paletteColors: ['#ffffff', '#e5484d', '#2f6fed'],
    })
    const l1Id = rgbaDoc.rootLayerIds[0]!
    const rgbaBytes = new Uint8Array(8 * 8 * 4)
    rgbaBytes[0] = 229
    rgbaBytes[1] = 72
    rgbaBytes[2] = 77
    rgbaBytes[3] = 128 // semi-transparent premul source test
    const celId = Object.keys(rgbaDoc.cels)[0]!
    rgbaDoc = setCelBuffer(rgbaDoc, celId, createPixelBufferFromBytes('rgba8', 8, 8, rgbaBytes))
    rgbaDoc = addFrame(rgbaDoc, { durationMs: 140 })
    rgbaDoc = { ...rgbaDoc, symmetry: { ...rgbaDoc.symmetry, x: true, y: false } }
    rgbaDoc = addFrameTag(rgbaDoc, {
      label: 'Idle',
      start: 0,
      end: 1,
      color: '#30a46c',
    })

    const encodedRgba = encodePxBinary(rgbaDoc)
    const parsedRgba = walkBinaryStreamUsingPluginOffsets(encodedRgba)
    expect(parsedRgba.docId).toBe('hero_rgba')
    expect(parsedRgba.compatVersion).toBe(2)
    expect(parsedRgba.width).toBe(8)
    expect(parsedRgba.height).toBe(8)
    expect(parsedRgba.colorDepth).toBe(0)
    expect(parsedRgba.layerNames).toEqual([rgbaDoc.layers[l1Id]!.name])
    expect(parsedRgba.tagNames).toEqual(['Idle'])
    const decompressedRgba = [...parsedRgba.frameContents.values()][0]!
    // Premultiplied pixel (229 * 128 / 255 = 115) encoded per pxFormat spec
    expect(decompressedRgba[0]).toBe(Math.round((229 * 128) / 255))
    expect(decompressedRgba[3]).toBe(128)

    let idxDoc = createDocument({
      id: 'hero_idx',
      title: 'Hero Indexed',
      width: 8,
      height: 8,
      colorMode: 'indexed8',
      paletteColors: ['#ffffff', '#000000', '#30a46c'],
    })
    const idxCelId = Object.keys(idxDoc.cels)[0]!
    const idxBytes = new Uint8Array(8 * 8)
    idxBytes[0] = 2
    idxDoc = setCelBuffer(
      idxDoc,
      idxCelId,
      createPixelBufferFromBytes('indexed8', 8, 8, idxDoc.palette.id, idxBytes),
    )
    idxDoc = addFrameTag(idxDoc, {
      label: 'Run',
      start: 0,
      end: 0,
      color: '#2f6fed',
    })
    const encodedIdx = encodePxBinary(idxDoc)
    const parsedIdx = walkBinaryStreamUsingPluginOffsets(encodedIdx)
    expect(parsedIdx.colorDepth).toBe(1)
    expect(parsedIdx.paletteCount).toBe(3)
    expect(parsedIdx.tagNames).toEqual(['Run'])
    expect([...parsedIdx.frameContents.values()][0]![0]).toBe(2)
  })
})
