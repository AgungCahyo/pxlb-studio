import { describe, expect, it } from 'vitest'
import {
  encodeConstantFpsApng,
  encodeConstantFpsMov,
  encodeConstantFpsVideoAsync,
  TIMELAPSE_VIDEO_FPS,
  type VideoMediaRecorderLike,
  type VideoRecorderCanvasLike,
} from './animatedContainers'
import { decodeTimelapse, encodeTimelapse, type TimelapseFrame } from './pxtl'
import {
  TIMELAPSE_CONSTANT_FPS,
  computeTimelapseVideoSummary,
  encodeTimelapseVideo,
  encodeTimelapseVideoAsync,
  normalizeTimelapseSpeed,
  resampleTimelapseFrames,
} from './timelapseVideo'

function solidFrame(
  width: number,
  height: number,
  rgba: readonly [number, number, number, number],
): TimelapseFrame {
  const buf = new Uint8Array(width * height * 4)
  for (let i = 0; i < buf.length; i += 4) {
    buf[i] = rgba[0]
    buf[i + 1] = rgba[1]
    buf[i + 2] = rgba[2]
    buf[i + 3] = rgba[3]
  }
  return { width, height, rgba: buf }
}

interface Atom {
  readonly type: string
  readonly payload: number
  readonly end: number
}

const MOV_CONTAINERS = new Set(['moov', 'trak', 'mdia', 'minf', 'stbl', 'dinf'])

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

function findAtom(bytes: Uint8Array, type: string, start = 0, end = bytes.length): Atom {
  for (const atom of childAtoms(bytes, start, end)) {
    if (atom.type === type) return atom
    if (MOV_CONTAINERS.has(atom.type)) {
      try {
        return findAtom(bytes, type, atom.payload, atom.end)
      } catch {
        // Continue search in sibling atoms.
      }
    }
  }
  throw new Error(`Missing atom ${type}`)
}

describe('FIO-EXP-008 timelapse video export (24fps constant + speed multiplier)', () => {
  const sequence: TimelapseFrame[] = [
    solidFrame(2, 2, [255, 0, 0, 255]),
    solidFrame(2, 2, [0, 255, 0, 255]),
    solidFrame(2, 2, [0, 0, 255, 255]),
    solidFrame(2, 2, [255, 255, 0, 255]),
  ]

  it('keeps constant 24fps while repeating (<1x) or skipping (>1x) frames', () => {
    expect(TIMELAPSE_CONSTANT_FPS).toBe(24)
    expect(TIMELAPSE_VIDEO_FPS).toBe(24)

    const at1x = resampleTimelapseFrames(sequence, 1)
    expect(at1x).toHaveLength(4)
    expect(at1x.map((f) => f.rgba[0])).toEqual([255, 0, 0, 255])

    const at05x = resampleTimelapseFrames(sequence, 0.5)
    expect(at05x).toHaveLength(8)
    expect(at05x[0]).toBe(sequence[0])
    expect(at05x[at05x.length - 1]).toBe(sequence[3])

    const at2x = resampleTimelapseFrames(sequence, 2)
    expect(at2x).toHaveLength(2)
    expect(at2x[0]).toBe(sequence[0])
    expect(at2x[1]).toBe(sequence[3])

    const extreme = resampleTimelapseFrames(sequence, 16)
    expect(extreme).toHaveLength(1)
    expect(extreme[0]).toBe(sequence[3])

    expect(normalizeTimelapseSpeed(0)).toBe(1)
    expect(normalizeTimelapseSpeed(Number.NaN)).toBe(1)
    expect(normalizeTimelapseSpeed(32)).toBe(16)
    expect(normalizeTimelapseSpeed(0.1)).toBe(0.25)
  })

  it('writes constant 24fps MOV timing atoms and scaled uncompressed ARGB samples', () => {
    const mov = encodeConstantFpsMov(
      sequence.map((f) => new Uint8ClampedArray(f.rgba)),
      2,
      2,
      24,
      2,
    )
    const view = new DataView(mov.buffer, mov.byteOffset, mov.byteLength)
    const moov = findAtom(mov, 'moov')
    const mvhd = findAtom(mov, 'mvhd', moov.payload, moov.end)
    const mdhd = findAtom(mov, 'mdhd', moov.payload, moov.end)
    const stts = findAtom(mov, 'stts', moov.payload, moov.end)
    const stsz = findAtom(mov, 'stsz', moov.payload, moov.end)
    const stsd = findAtom(mov, 'stsd', moov.payload, moov.end)

    expect(view.getUint32(mvhd.payload + 12, false)).toBe(24)
    expect(view.getUint32(mvhd.payload + 16, false)).toBe(4)
    expect(view.getUint32(mdhd.payload + 12, false)).toBe(24)
    expect(view.getUint32(mdhd.payload + 16, false)).toBe(4)
    expect(view.getUint32(stts.payload + 4, false)).toBe(1)
    expect(view.getUint32(stts.payload + 8, false)).toBe(4)
    expect(view.getUint32(stts.payload + 12, false)).toBe(1)
    expect(view.getUint32(stsz.payload + 8, false)).toBe(4)
    expect(view.getUint16(stsd.payload + 40, false)).toBe(4)
    expect(view.getUint16(stsd.payload + 42, false)).toBe(4)
  })

  it('writes exact 1/24s frame timing in constant-fps APNG', () => {
    const apng = encodeConstantFpsApng(
      sequence.slice(0, 2).map((f) => new Uint8ClampedArray(f.rgba)),
      2,
      2,
      24,
      1,
    )
    const idx = apng.indexOf(0x66) // ensure fcTL exists via ASCII search
    expect(idx).toBeGreaterThan(0)
    const pos = Buffer.from(apng).indexOf(Buffer.from('fcTL'))
    expect(pos).toBeGreaterThan(0)
    const view = new DataView(apng.buffer, apng.byteOffset, apng.byteLength)
    expect(view.getUint16(pos + 4 + 20, false)).toBe(1)
    expect(view.getUint16(pos + 4 + 22, false)).toBe(24)
  })

  it('decodes .pxtl stream, handles canvas resize frames, applies speed & watermark, and encodes MOV/APNG/GIF', () => {
    const mixed: TimelapseFrame[] = [
      solidFrame(2, 2, [229, 72, 77, 255]),
      solidFrame(4, 3, [62, 99, 221, 255]),
      solidFrame(4, 3, [48, 164, 108, 255]),
      solidFrame(4, 3, [255, 197, 61, 255]),
    ]
    const pxtl = encodeTimelapse(mixed)
    const decoded = decodeTimelapse(pxtl)
    expect(decoded.ok).toBe(true)
    if (!decoded.ok) return

    const movResult = encodeTimelapseVideo(
      decoded.frames,
      { format: 'mov', speedMultiplier: 2, scale: 3, watermark: true },
      (pixels, w, h) => {
        const nextH = h + 14
        const out = new Uint8ClampedArray(w * nextH * 4)
        out.set(pixels, 0)
        return { pixels: out, width: w, height: nextH }
      },
    )
    expect(movResult.extension).toBe('mov')
    expect(movResult.fps).toBe(24)
    expect(movResult.sourceFrameCount).toBe(4)
    expect(movResult.outputFrameCount).toBe(2)
    expect(movResult.durationSeconds).toBeCloseTo(2 / 24, 5)
    expect(movResult.width).toBe(12)
    expect(movResult.height).toBe(9 + 14)

    const apngResult = encodeTimelapseVideo(decoded.frames, {
      format: 'apng',
      speedMultiplier: 0.5,
      scale: 2,
    })
    expect(apngResult.extension).toBe('png')
    expect(apngResult.outputFrameCount).toBe(8)
    expect(apngResult.width).toBe(8)
    expect(apngResult.height).toBe(6)

    const gifResult = encodeTimelapseVideo(decoded.frames, {
      format: 'gif',
      speedMultiplier: 1,
      scale: 2,
    })
    expect(gifResult.extension).toBe('gif')
    expect(String.fromCharCode(...gifResult.bytes.subarray(0, 6))).toBe('GIF89a')

    const summary = computeTimelapseVideoSummary(12, 32, 32, 4, 4, false)
    expect(summary).toEqual({
      fps: 24,
      speedMultiplier: 4,
      sourceFrames: 12,
      outputFrames: 3,
      durationSeconds: 3 / 24,
      width: 128,
      height: 128,
    })
  })

  it('encodes constant-fps WebM and MP4 timelapse streams asynchronously and guards sync calls', async () => {
    expect(() =>
      encodeTimelapseVideo(sequence, {
        format: 'webm',
        speedMultiplier: 1,
        scale: 1,
      }),
    ).toThrow(/async browser encoding/)

    const recordedDelays: number[] = []
    const makeDeps = (mimePrefix: string) => ({
      isTypeSupported: (mime: string) => mime.startsWith(mimePrefix),
      waitMs: async (ms: number) => {
        recordedDelays.push(ms)
      },
      createCanvas: (w: number, h: number): VideoRecorderCanvasLike => ({
        width: w,
        height: h,
        getContext: () => ({
          imageSmoothingEnabled: true,
          createImageData: (iw, ih) =>
            ({ data: new Uint8ClampedArray(iw * ih * 4), width: iw, height: ih }) as ImageData,
          putImageData: () => {},
        }),
        captureStream: () =>
          ({
            getVideoTracks: () => [{ requestFrame: () => {} }],
            getTracks: () => [{ stop: () => {} }],
          }) as unknown as MediaStream,
      }),
      createRecorder: (): VideoMediaRecorderLike => {
        const rec: VideoMediaRecorderLike = {
          ondataavailable: null,
          onstop: null,
          onerror: null,
          start: () => {},
          stop: () => {
            rec.ondataavailable?.({ data: new Blob([new Uint8Array([1, 2, 3, 4])]) })
            rec.onstop?.()
          },
        }
        return rec
      },
    })

    const directMp4 = await encodeConstantFpsVideoAsync(
      sequence.slice(0, 2).map((f) => new Uint8ClampedArray(f.rgba)),
      2,
      2,
      'mp4',
      24,
      2,
      makeDeps('video/mp4'),
    )
    expect(Array.from(directMp4)).toEqual([1, 2, 3, 4])

    const webmResult = await encodeTimelapseVideoAsync(
      sequence,
      { format: 'webm', speedMultiplier: 2, scale: 2 },
      undefined,
      makeDeps('video/webm'),
    )
    expect(webmResult.extension).toBe('webm')
    expect(webmResult.mime).toBe('video/webm')
    expect(webmResult.outputFrameCount).toBe(2)
    expect(webmResult.width).toBe(4)
    expect(webmResult.height).toBe(4)
    expect(recordedDelays.length).toBe(4)
  })
})
