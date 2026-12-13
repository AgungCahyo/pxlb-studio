import { describe, expect, it } from 'vitest'
import {
  animatedContainerExtension,
  animatedContainerMime,
  clampAnimationDelayMs,
  encodeAnimatedApng,
  encodeAnimatedMov,
  encodeAnimatedVideoAsync,
  finalizeAnimatedFrames,
  isVideoContainerFormat,
  isVideoContainerSupported,
  resolveSupportedVideoMimeType,
  type VideoMediaRecorderLike,
  type VideoRecorderCanvasLike,
} from './animatedContainers'
import { encodeAnimatedGif, orderFramesByDirection } from './export'
import { crc32, decodePngRgbaBytes } from './formats'

function pngChunks(bytes: Uint8Array): { type: string; data: Uint8Array }[] {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  const chunks: { type: string; data: Uint8Array }[] = []
  let pos = 8
  while (pos + 12 <= bytes.length) {
    const length = view.getUint32(pos, false)
    const type = String.fromCharCode(bytes[pos + 4]!, bytes[pos + 5]!, bytes[pos + 6]!, bytes[pos + 7]!)
    chunks.push({ type, data: bytes.subarray(pos + 8, pos + 8 + length) })
    pos += 12 + length
    if (type === 'IEND') break
  }
  return chunks
}

function pngChunk(type: string, data: Uint8Array): Uint8Array {
  const out = new Uint8Array(12 + data.length)
  const view = new DataView(out.buffer)
  view.setUint32(0, data.length, false)
  out[4] = type.charCodeAt(0)
  out[5] = type.charCodeAt(1)
  out[6] = type.charCodeAt(2)
  out[7] = type.charCodeAt(3)
  out.set(data, 8)
  view.setUint32(8 + data.length, crc32(out.subarray(4, 8 + data.length)), false)
  return out
}

function concat(parts: readonly Uint8Array[]): Uint8Array {
  const out = new Uint8Array(parts.reduce((sum, part) => sum + part.length, 0))
  let pos = 0
  for (const part of parts) {
    out.set(part, pos)
    pos += part.length
  }
  return out
}

function apngFrame(file: Uint8Array, frameIndex: number): Uint8ClampedArray {
  const chunks = pngChunks(file)
  const ihdr = chunks.find((chunk) => chunk.type === 'IHDR')
  const images = chunks.flatMap((chunk) => {
    if (chunk.type === 'IDAT') return [chunk.data]
    if (chunk.type === 'fdAT') return [chunk.data.subarray(4)]
    return []
  })
  const image = images[frameIndex]
  if (ihdr === undefined || image === undefined) throw new Error('Missing APNG frame')
  const png = concat([
    file.subarray(0, 8),
    pngChunk('IHDR', ihdr.data),
    pngChunk('IDAT', image),
    pngChunk('IEND', new Uint8Array(0)),
  ])
  return decodePngRgbaBytes(png).pixels
}

interface Atom {
  readonly type: string
  readonly payload: number
  readonly end: number
}

function childAtoms(bytes: Uint8Array, start: number, end: number): Atom[] {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  const found: Atom[] = []
  let pos = start
  while (pos + 8 <= end) {
    const size = view.getUint32(pos, false)
    if (size < 8 || pos + size > end) break
    found.push({
      type: String.fromCharCode(bytes[pos + 4]!, bytes[pos + 5]!, bytes[pos + 6]!, bytes[pos + 7]!),
      payload: pos + 8,
      end: pos + size,
    })
    pos += size
  }
  return found
}

const MOV_CONTAINERS = new Set(['moov', 'trak', 'mdia', 'minf', 'stbl', 'dinf'])

function findAtom(bytes: Uint8Array, type: string, start = 0, end = bytes.length): Atom {
  for (const atom of childAtoms(bytes, start, end)) {
    if (atom.type === type) return atom
    if (MOV_CONTAINERS.has(atom.type)) {
      try {
        return findAtom(bytes, type, atom.payload, atom.end)
      } catch {
        // Keep searching sibling containers.
      }
    }
  }
  throw new Error(`Missing ${type}`)
}

describe('FIO-EXP-009 animated containers', () => {
  const frame1 = new Uint8ClampedArray(2 * 2 * 4)
  frame1[0] = 255
  frame1[3] = 255
  const frame2 = new Uint8ClampedArray(2 * 2 * 4)
  frame2[4] = 0
  frame2[5] = 255
  frame2[6] = 0
  frame2[7] = 255
  const frames = [
    { pixels: frame1, delayMs: 100 },
    { pixels: frame2, delayMs: 40 },
  ]

  it('orders frames forward, reverse, and ping-pong without duplicating the ends', () => {
    expect(orderFramesByDirection(['a', 'b', 'c'], 'forward')).toEqual(['a', 'b', 'c'])
    expect(orderFramesByDirection(['a', 'b', 'c'], 'reverse')).toEqual(['c', 'b', 'a'])
    expect(orderFramesByDirection(['a', 'b', 'c'], 'ping-pong')).toEqual(['a', 'b', 'c', 'b'])
    expect(orderFramesByDirection(['a'], 'ping-pong')).toEqual(['a'])
  })

  it('stores GIF89a delays in centiseconds with a 20ms floor', () => {
    const gif = encodeAnimatedGif(
      [
        { pixels: frame1, delayMs: 100 },
        { pixels: frame2, delayMs: 5 },
      ],
      2,
      2,
      1,
    )
    expect(String.fromCharCode(...gif.subarray(0, 6))).toBe('GIF89a')
    const controls: number[] = []
    for (let i = 0; i < gif.length - 6; i += 1) {
      if (gif[i] === 0x21 && gif[i + 1] === 0xf9 && gif[i + 2] === 0x04) {
        controls.push((gif[i + 4] ?? 0) | ((gif[i + 5] ?? 0) << 8))
      }
    }
    expect(controls).toEqual([10, 2])
    expect(clampAnimationDelayMs(5)).toBe(20)
    expect(animatedContainerExtension('gif')).toBe('gif')
  })

  it('encodes a looping lossless APNG and keeps each frame', () => {
    const apng = encodeAnimatedApng(frames, 2, 2, 1)
    expect(Array.from(apng.subarray(0, 8))).toEqual([137, 80, 78, 71, 13, 10, 26, 10])
    const chunks = pngChunks(apng)
    const actl = chunks.find((chunk) => chunk.type === 'acTL')
    expect(actl).toBeDefined()
    const actlView = new DataView(actl!.data.buffer, actl!.data.byteOffset, actl!.data.byteLength)
    expect(actlView.getUint32(0, false)).toBe(2)
    expect(actlView.getUint32(4, false)).toBe(0)
    const controls = chunks.filter((chunk) => chunk.type === 'fcTL')
    expect(controls).toHaveLength(2)
    const firstControl = new DataView(controls[0]!.data.buffer, controls[0]!.data.byteOffset, controls[0]!.data.byteLength)
    const secondControl = new DataView(controls[1]!.data.buffer, controls[1]!.data.byteOffset, controls[1]!.data.byteLength)
    expect(firstControl.getUint32(0, false)).toBe(0)
    expect(firstControl.getUint16(20, false)).toBe(100)
    expect(firstControl.getUint16(22, false)).toBe(1000)
    expect(secondControl.getUint32(0, false)).toBe(1)
    expect(secondControl.getUint16(20, false)).toBe(40)
    const fdat = chunks.find((chunk) => chunk.type === 'fdAT')
    expect(new DataView(fdat!.data.buffer, fdat!.data.byteOffset, fdat!.data.byteLength).getUint32(0, false)).toBe(2)
    expect(Array.from(apngFrame(apng, 0).subarray(0, 4))).toEqual([255, 0, 0, 255])
    expect(Array.from(apngFrame(apng, 1).subarray(4, 8))).toEqual([0, 255, 0, 255])
    const scaled = encodeAnimatedApng(frames, 2, 2, 2)
    const scaledHeader = new DataView(scaled.buffer, scaled.byteOffset, scaled.byteLength)
    expect(scaledHeader.getUint32(16, false)).toBe(4)
    expect(scaledHeader.getUint32(20, false)).toBe(4)
    expect(animatedContainerExtension('apng')).toBe('png')
  })

  it('encodes a QuickTime raw ARGB movie with per-frame durations', () => {
    const mov = encodeAnimatedMov(
      [
        { pixels: frame1, delayMs: 100 },
        { pixels: frame2, delayMs: 0 },
      ],
      2,
      2,
      1,
    )
    expect(String.fromCharCode(...mov.subarray(4, 8))).toBe('ftyp')
    expect(String.fromCharCode(...mov.subarray(8, 12))).toBe('qt  ')
    const moov = findAtom(mov, 'moov')
    const mdhd = findAtom(mov, 'mdhd', moov.payload, moov.end)
    const view = new DataView(mov.buffer, mov.byteOffset, mov.byteLength)
    expect(view.getUint32(mdhd.payload + 12, false)).toBe(1000)
    expect(view.getUint32(mdhd.payload + 16, false)).toBe(120)
    const stts = findAtom(mov, 'stts', moov.payload, moov.end)
    expect(view.getUint32(stts.payload + 4, false)).toBe(2)
    expect(view.getUint32(stts.payload + 12, false)).toBe(100)
    expect(view.getUint32(stts.payload + 20, false)).toBe(20)
    const stsd = findAtom(mov, 'stsd', moov.payload, moov.end)
    expect(String.fromCharCode(...mov.subarray(stsd.payload + 12, stsd.payload + 16))).toBe('raw ')
    expect(view.getUint16(stsd.payload + 40, false)).toBe(2)
    expect(view.getUint16(stsd.payload + 42, false)).toBe(2)
    const stco = findAtom(mov, 'stco', moov.payload, moov.end)
    const offset = view.getUint32(stco.payload + 8, false)
    expect(Array.from(mov.subarray(offset, offset + 4))).toEqual([255, 255, 0, 0])
    expect(Array.from(mov.subarray(offset + 16 + 4, offset + 16 + 8))).toEqual([255, 0, 255, 0])
    const hdlr = findAtom(mov, 'hdlr', moov.payload, moov.end)
    expect(mov[hdlr.payload + 24]).toBe('VideoHandler'.length)
    expect(hdlr.end - (hdlr.payload + 25)).toBe('VideoHandler'.length)
    expect(animatedContainerExtension('mov')).toBe('mov')
  })

  it('scales animated frames before stamping a fixed-height watermark bar', () => {
    const finalized = finalizeAnimatedFrames(frames, 2, 2, 4, (_pixels, w, h) => {
      const nextH = h + 14
      return { pixels: new Uint8ClampedArray(w * nextH * 4), width: w, height: nextH }
    })
    expect(finalized.width).toBe(8)
    expect(finalized.height).toBe(22)
    expect(finalized.frames).toHaveLength(2)
    expect(finalized.frames[0]!.pixels.length).toBe(8 * 22 * 4)
  })

  it('resolves WebM/MP4 codecs, scales with nearest-neighbor, and encodes via MediaRecorder deps', async () => {
    expect(isVideoContainerFormat('webm')).toBe(true)
    expect(isVideoContainerFormat('mp4')).toBe(true)
    expect(isVideoContainerFormat('mov')).toBe(false)
    expect(animatedContainerExtension('webm')).toBe('webm')
    expect(animatedContainerExtension('mp4')).toBe('mp4')
    expect(animatedContainerMime('webm')).toBe('video/webm')
    expect(animatedContainerMime('mp4')).toBe('video/mp4')

    expect(
      resolveSupportedVideoMimeType('webm', (mime) => mime === 'video/webm;codecs=vp8'),
    ).toBe('video/webm;codecs=vp8')
    expect(resolveSupportedVideoMimeType('mp4', () => false)).toBeNull()
    expect(isVideoContainerSupported('mp4', () => false)).toBe(false)

    const delays: number[] = []
    let requestedFrames = 0
    let stoppedTracks = 0
    let smoothingAfterInit = true
    const createdCtxSizes: { width: number; height: number }[] = []

    const bytes = await encodeAnimatedVideoAsync(frames, 2, 2, 'webm', 2, {
      isTypeSupported: (mime) => mime === 'video/webm',
      waitMs: async (ms) => {
        delays.push(ms)
      },
      createCanvas: (w, h): VideoRecorderCanvasLike => ({
        width: w,
        height: h,
        getContext: () => ({
          set imageSmoothingEnabled(v: boolean) {
            smoothingAfterInit = v
          },
          get imageSmoothingEnabled() {
            return smoothingAfterInit
          },
          createImageData: (iw, ih) => {
            createdCtxSizes.push({ width: iw, height: ih })
            return { data: new Uint8ClampedArray(iw * ih * 4), width: iw, height: ih } as ImageData
          },
          putImageData: () => {},
        }),
        captureStream: () =>
          ({
            getVideoTracks: () => [
              {
                requestFrame: () => {
                  requestedFrames += 1
                },
                stop: () => {
                  stoppedTracks += 1
                },
              },
            ],
            getTracks: () => [
              {
                stop: () => {
                  stoppedTracks += 1
                },
              },
            ],
          }) as unknown as MediaStream,
      }),
      createRecorder: (): VideoMediaRecorderLike => {
        const rec: VideoMediaRecorderLike = {
          ondataavailable: null,
          onstop: null,
          onerror: null,
          start: () => {},
          stop: () => {
            rec.ondataavailable?.({ data: new Blob([new Uint8Array([0x1a, 0x45, 0xdf, 0xa3])]) })
            rec.onstop?.()
          },
        }
        return rec
      },
    })

    expect(smoothingAfterInit).toBe(false)
    expect(createdCtxSizes[0]).toEqual({ width: 4, height: 4 })
    expect(requestedFrames).toBe(2)
    expect(delays).toEqual([100, 40])
    expect(stoppedTracks).toBe(1)
    expect(Array.from(bytes)).toEqual([0x1a, 0x45, 0xdf, 0xa3])

    await expect(
      encodeAnimatedVideoAsync(frames, 2, 2, 'mp4', 1, {
        isTypeSupported: () => false,
      }),
    ).rejects.toThrow(/MP4 recording is not supported/)
  })
})
