import { crc32 } from './formats'
import { scaleRgbaNearest, type GifFrameInput } from './export'
import { zlibCompress } from './pxFormat'

/** Animated containers for FIO-EXP-009 plus modern WebM/MP4 video containers. APNG keeps the `.png` extension. */
export type AnimatedContainerFormat = 'gif' | 'apng' | 'mov' | 'webm' | 'mp4'
export type VideoContainerFormat = 'webm' | 'mp4'

export function isVideoContainerFormat(format: AnimatedContainerFormat): format is VideoContainerFormat {
  return format === 'webm' || format === 'mp4'
}

export function animatedContainerExtension(format: AnimatedContainerFormat): string {
  if (format === 'gif') return 'gif'
  if (format === 'mov') return 'mov'
  if (format === 'webm') return 'webm'
  if (format === 'mp4') return 'mp4'
  return 'png'
}

export function animatedContainerMime(format: AnimatedContainerFormat): string {
  if (format === 'gif') return 'image/gif'
  if (format === 'mov') return 'video/quicktime'
  if (format === 'webm') return 'video/webm'
  if (format === 'mp4') return 'video/mp4'
  return 'image/png'
}

/** Timeline delays below one GIF centisecond are stored as 20ms in every container. */
export function clampAnimationDelayMs(delayMs: number): number {
  if (!Number.isFinite(delayMs)) return 20
  return Math.max(20, Math.min(65535, Math.round(delayMs)))
}

function concatBytes(parts: readonly Uint8Array[]): Uint8Array {
  const total = parts.reduce((sum, part) => sum + part.length, 0)
  const out = new Uint8Array(total)
  let pos = 0
  for (const part of parts) {
    out.set(part, pos)
    pos += part.length
  }
  return out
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

function u32(value: number): Uint8Array {
  const out = new Uint8Array(4)
  new DataView(out.buffer).setUint32(0, value >>> 0, false)
  return out
}

function rgbaScanlines(pixels: Uint8ClampedArray, width: number, height: number): Uint8Array {
  const stride = width * 4
  const scan = new Uint8Array(height * (1 + stride))
  for (let y = 0; y < height; y += 1) {
    const row = y * (1 + stride)
    scan[row] = 0
    const src = y * stride
    const available = Math.min(stride, Math.max(0, pixels.length - src))
    if (available > 0) scan.set(pixels.subarray(src, src + available), row + 1)
  }
  return scan
}

interface ScaledAnimation {
  readonly width: number
  readonly height: number
  readonly frames: readonly GifFrameInput[]
}

function scaleAnimation(
  frames: readonly GifFrameInput[],
  width: number,
  height: number,
  scale: number,
): ScaledAnimation {
  if (frames.length === 0) throw new Error('Animated export needs at least one frame')
  const sourceWidth = Math.max(1, Math.round(width))
  const sourceHeight = Math.max(1, Math.round(height))
  const scaled = frames.map((frame) => {
    const next = scaleRgbaNearest(frame.pixels, sourceWidth, sourceHeight, scale)
    return {
      pixels: next.pixels,
      delayMs: clampAnimationDelayMs(frame.delayMs),
      width: next.width,
      height: next.height,
    }
  })
  const first = scaled[0]!
  return {
    width: first.width,
    height: first.height,
    frames: scaled.map((frame) => ({ pixels: frame.pixels, delayMs: frame.delayMs })),
  }
}

export function finalizeAnimatedFrames(
  frames: readonly GifFrameInput[],
  width: number,
  height: number,
  scale: number,
  watermark?: (
    pixels: Uint8ClampedArray,
    width: number,
    height: number,
  ) => { readonly pixels: Uint8ClampedArray; readonly width: number; readonly height: number },
): ScaledAnimation {
  const scaled = scaleAnimation(frames, width, height, scale)
  if (watermark === undefined) return scaled
  let outW = scaled.width
  let outH = scaled.height
  const stamped = scaled.frames.map((frame) => {
    const next = watermark(frame.pixels, scaled.width, scaled.height)
    outW = next.width
    outH = next.height
    return { pixels: next.pixels, delayMs: frame.delayMs }
  })
  return { width: outW, height: outH, frames: stamped }
}

/** Constant 24 fps frame rate used by Pixquare timelapse video exports. */
export const TIMELAPSE_VIDEO_FPS = 24

function encodeApngInternal(
  frames: readonly { readonly pixels: Uint8ClampedArray; readonly delayNum: number; readonly delayDen: number }[],
  width: number,
  height: number,
): Uint8Array {
  const ihdr = new Uint8Array(13)
  const ihdrView = new DataView(ihdr.buffer)
  ihdrView.setUint32(0, width, false)
  ihdrView.setUint32(4, height, false)
  ihdr[8] = 8
  ihdr[9] = 6
  const actl = concatBytes([
    u32(frames.length),
    u32(0),
  ])
  const chunks: Uint8Array[] = [
    new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]),
    pngChunk('IHDR', ihdr),
    pngChunk('acTL', actl),
  ]
  let sequence = 0
  for (let index = 0; index < frames.length; index += 1) {
    const frame = frames[index]!
    const fctl = new Uint8Array(26)
    const fctlView = new DataView(fctl.buffer)
    fctlView.setUint32(0, sequence, false)
    sequence += 1
    fctlView.setUint32(4, width, false)
    fctlView.setUint32(8, height, false)
    fctlView.setUint16(20, frame.delayNum, false)
    fctlView.setUint16(22, frame.delayDen, false)
    fctl[24] = 0
    fctl[25] = 0
    chunks.push(pngChunk('fcTL', fctl))
    const compressed = zlibCompress(rgbaScanlines(frame.pixels, width, height))
    if (index === 0) {
      chunks.push(pngChunk('IDAT', compressed))
    } else {
      const fdat = concatBytes([u32(sequence), compressed])
      sequence += 1
      chunks.push(pngChunk('fdAT', fdat))
    }
  }
  chunks.push(pngChunk('IEND', new Uint8Array(0)))
  return concatBytes(chunks)
}

/**
 * Lossless APNG (color type 6). The first frame is the default PNG image.
 * Later frames use `fdAT`. `num_plays` is 0 so the animation loops.
 * Each frame replaces the canvas (`blend` source, `dispose` none).
 */
export function encodeAnimatedApng(
  frames: readonly GifFrameInput[],
  width: number,
  height: number,
  scale = 1,
): Uint8Array {
  const animation = scaleAnimation(frames, width, height, scale)
  return encodeApngInternal(
    animation.frames.map((frame) => ({ pixels: frame.pixels, delayNum: frame.delayMs, delayDen: 1000 })),
    animation.width,
    animation.height,
  )
}

/** Lossless constant-FPS APNG (default 24fps: delay fraction 1/24s per frame). */
export function encodeConstantFpsApng(
  frames: readonly Uint8ClampedArray[],
  width: number,
  height: number,
  fps = TIMELAPSE_VIDEO_FPS,
  scale = 1,
): Uint8Array {
  if (frames.length === 0) throw new Error('Animated export needs at least one frame')
  const safeFps = Math.max(1, Math.min(240, Math.round(fps)))
  const sourceWidth = Math.max(1, Math.round(width))
  const sourceHeight = Math.max(1, Math.round(height))
  const scaled = frames.map((pixels) => scaleRgbaNearest(pixels, sourceWidth, sourceHeight, scale))
  const first = scaled[0]!
  return encodeApngInternal(
    scaled.map((frame) => ({ pixels: frame.pixels, delayNum: 1, delayDen: safeFps })),
    first.width,
    first.height,
  )
}

function beAtom(type: string, payload: Uint8Array): Uint8Array {
  const out = new Uint8Array(8 + payload.length)
  const view = new DataView(out.buffer)
  view.setUint32(0, out.length, false)
  out[4] = type.charCodeAt(0)
  out[5] = type.charCodeAt(1)
  out[6] = type.charCodeAt(2)
  out[7] = type.charCodeAt(3)
  out.set(payload, 8)
  return out
}

function ascii(value: string): Uint8Array {
  const out = new Uint8Array(value.length)
  for (let i = 0; i < value.length; i += 1) out[i] = value.charCodeAt(i)
  return out
}

function identityMatrix(): Uint8Array {
  const out = new Uint8Array(36)
  const view = new DataView(out.buffer)
  const values = [0x00010000, 0, 0, 0, 0x00010000, 0, 0, 0, 0x40000000]
  for (let i = 0; i < values.length; i += 1) view.setUint32(i * 4, values[i]!, false)
  return out
}

function argbFrame(pixels: Uint8ClampedArray, width: number, height: number): Uint8Array {
  const out = new Uint8Array(width * height * 4)
  const count = width * height
  for (let i = 0; i < count; i += 1) {
    const src = i * 4
    const dst = src
    out[dst] = pixels[src + 3] ?? 0
    out[dst + 1] = pixels[src] ?? 0
    out[dst + 2] = pixels[src + 1] ?? 0
    out[dst + 3] = pixels[src + 2] ?? 0
  }
  return out
}

function groupDelays(delays: readonly number[]): { count: number; delta: number }[] {
  const groups: { count: number; delta: number }[] = []
  for (const delay of delays) {
    const last = groups[groups.length - 1]
    if (last !== undefined && last.delta === delay) last.count += 1
    else groups.push({ count: 1, delta: delay })
  }
  return groups
}

function encodeMovSamples(
  samples: readonly Uint8Array[],
  delays: readonly number[],
  width: number,
  height: number,
  timescale: number,
): Uint8Array {
  const sampleSize = width * height * 4
  const duration = delays.reduce((sum, delay) => sum + delay, 0)
  if (duration > 0xffffffff) throw new Error('Animation duration exceeds the QuickTime limit')

  const ftyp = beAtom('ftyp', concatBytes([ascii('qt  '), u32(0x200), ascii('qt  ')]))
  const mdat = beAtom('mdat', concatBytes(samples))
  const chunkOffset = ftyp.length + 8
  if (chunkOffset > 0xffffffff || mdat.length > 0xffffffff) {
    throw new Error('Animation is too large for a 32-bit QuickTime file')
  }

  const mvhd = new Uint8Array(100)
  const mvhdView = new DataView(mvhd.buffer)
  mvhdView.setUint32(12, timescale, false)
  mvhdView.setUint32(16, duration, false)
  mvhdView.setUint32(20, 0x00010000, false)
  mvhdView.setUint16(24, 0x0100, false)
  mvhd.set(identityMatrix(), 36)
  mvhdView.setUint32(96, 2, false)

  const tkhd = new Uint8Array(84)
  const tkhdView = new DataView(tkhd.buffer)
  tkhdView.setUint32(0, 0x00000003, false)
  tkhdView.setUint32(12, 1, false)
  tkhdView.setUint32(20, duration, false)
  tkhd.set(identityMatrix(), 40)
  tkhdView.setUint32(76, width * 0x10000, false)
  tkhdView.setUint32(80, height * 0x10000, false)

  const mdhd = new Uint8Array(24)
  const mdhdView = new DataView(mdhd.buffer)
  mdhdView.setUint32(12, timescale, false)
  mdhdView.setUint32(16, duration, false)
  mdhdView.setUint16(20, 0x15c7, false)

  const handlerName = ascii('VideoHandler')
  const hdlr = new Uint8Array(24 + 1 + handlerName.length)
  hdlr.set(ascii('mhlr'), 4)
  hdlr.set(ascii('vide'), 8)
  hdlr[24] = handlerName.length
  hdlr.set(handlerName, 25)

  const vmhd = new Uint8Array(12)
  new DataView(vmhd.buffer).setUint32(0, 1, false)

  const url = beAtom('url ', u32(0x00000001))
  const drefBody = new Uint8Array(8 + url.length)
  const drefView = new DataView(drefBody.buffer)
  drefView.setUint32(4, 1, false)
  drefBody.set(url, 8)
  const dinf = beAtom('dinf', beAtom('dref', drefBody))

  const sample = new Uint8Array(86)
  const sampleView = new DataView(sample.buffer)
  sampleView.setUint32(0, 86, false)
  sample.set(ascii('raw '), 4)
  sampleView.setUint16(14, 1, false)
  sampleView.setUint16(32, width, false)
  sampleView.setUint16(34, height, false)
  sampleView.setUint32(36, 0x00480000, false)
  sampleView.setUint32(40, 0x00480000, false)
  sampleView.setUint16(48, 1, false)
  sample[50] = 3
  sample.set(ascii('raw'), 51)
  sampleView.setUint16(82, 32, false)
  sampleView.setUint16(84, 0xffff, false)

  const stsdBody = new Uint8Array(8 + sample.length)
  const stsdView = new DataView(stsdBody.buffer)
  stsdView.setUint32(4, 1, false)
  stsdBody.set(sample, 8)

  const groups = groupDelays(delays)
  const sttsBody = new Uint8Array(8 + groups.length * 8)
  const sttsView = new DataView(sttsBody.buffer)
  sttsView.setUint32(4, groups.length, false)
  groups.forEach((group, index) => {
    sttsView.setUint32(8 + index * 8, group.count, false)
    sttsView.setUint32(12 + index * 8, group.delta, false)
  })

  const stscBody = new Uint8Array(20)
  const stscView = new DataView(stscBody.buffer)
  stscView.setUint32(4, 1, false)
  stscView.setUint32(8, 1, false)
  stscView.setUint32(12, samples.length, false)
  stscView.setUint32(16, 1, false)

  const stszBody = new Uint8Array(12)
  const stszView = new DataView(stszBody.buffer)
  stszView.setUint32(4, sampleSize, false)
  stszView.setUint32(8, samples.length, false)

  const stcoBody = new Uint8Array(12)
  const stcoView = new DataView(stcoBody.buffer)
  stcoView.setUint32(4, 1, false)
  stcoView.setUint32(8, chunkOffset, false)

  const stbl = beAtom(
    'stbl',
    concatBytes([
      beAtom('stsd', stsdBody),
      beAtom('stts', sttsBody),
      beAtom('stsc', stscBody),
      beAtom('stsz', stszBody),
      beAtom('stco', stcoBody),
    ]),
  )
  const minf = beAtom('minf', concatBytes([beAtom('vmhd', vmhd), dinf, stbl]))
  const mdia = beAtom('mdia', concatBytes([beAtom('mdhd', mdhd), beAtom('hdlr', hdlr), minf]))
  const trak = beAtom('trak', concatBytes([beAtom('tkhd', tkhd), mdia]))
  const moov = beAtom('moov', concatBytes([beAtom('mvhd', mvhd), trak]))
  return concatBytes([ftyp, mdat, moov])
}

/**
 * QuickTime `.mov` with one video track of uncompressed 32-bit ARGB (`raw `).
 * Timescale is 1000, so each sample delta is the frame delay in milliseconds.
 * The file is lossless. Browsers usually cannot play this raw video track.
 */
export function encodeAnimatedMov(
  frames: readonly GifFrameInput[],
  width: number,
  height: number,
  scale = 1,
): Uint8Array {
  const animation = scaleAnimation(frames, width, height, scale)
  const samples = animation.frames.map((frame) => argbFrame(frame.pixels, animation.width, animation.height))
  const delays = animation.frames.map((frame) => frame.delayMs)
  return encodeMovSamples(samples, delays, animation.width, animation.height, 1000)
}

/**
 * QuickTime `.mov` with exact constant frame rate (default 24fps).
 * Uses `timescale = fps` and `sampleDelta = 1` so every frame duration is exact `1/fps`s.
 */
export function encodeConstantFpsMov(
  frames: readonly Uint8ClampedArray[],
  width: number,
  height: number,
  fps = TIMELAPSE_VIDEO_FPS,
  scale = 1,
): Uint8Array {
  if (frames.length === 0) throw new Error('Animated export needs at least one frame')
  const safeFps = Math.max(1, Math.min(240, Math.round(fps)))
  const sourceWidth = Math.max(1, Math.round(width))
  const sourceHeight = Math.max(1, Math.round(height))
  const scaled = frames.map((pixels) => scaleRgbaNearest(pixels, sourceWidth, sourceHeight, scale))
  const first = scaled[0]!
  const samples = scaled.map((frame) => argbFrame(frame.pixels, first.width, first.height))
  const delays = scaled.map(() => 1)
  return encodeMovSamples(samples, delays, first.width, first.height, safeFps)
}

const VIDEO_MIME_CANDIDATES: Record<VideoContainerFormat, readonly string[]> = {
  webm: ['video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm'],
  mp4: ['video/mp4;codecs=avc1.42E01E', 'video/mp4;codecs=avc1', 'video/mp4;codecs=vp9', 'video/mp4'],
}

export function resolveSupportedVideoMimeType(
  format: VideoContainerFormat,
  isTypeSupported?: (mime: string) => boolean,
): string | null {
  const check =
    isTypeSupported ??
    ((mime: string) =>
      typeof MediaRecorder !== 'undefined' &&
      typeof MediaRecorder.isTypeSupported === 'function' &&
      MediaRecorder.isTypeSupported(mime))
  for (const candidate of VIDEO_MIME_CANDIDATES[format]) {
    try {
      if (check(candidate)) return candidate
    } catch {
      // Try next MIME candidate.
    }
  }
  return null
}

export function isVideoContainerSupported(
  format: VideoContainerFormat,
  isTypeSupported?: (mime: string) => boolean,
): boolean {
  return resolveSupportedVideoMimeType(format, isTypeSupported) !== null
}

export interface VideoRecorderCanvasLike {
  width: number
  height: number
  getContext(type: '2d'): VideoRecorderContext2DLike | null
  captureStream(frameRate?: number): MediaStream
}

export interface VideoRecorderContext2DLike {
  imageSmoothingEnabled: boolean
  createImageData(width: number, height: number): ImageData
  putImageData(imageData: ImageData, dx: number, dy: number): void
}

export interface VideoMediaRecorderLike {
  ondataavailable: ((event: { readonly data: Blob }) => void) | null
  onstop: (() => void) | null
  onerror: ((event: Event) => void) | null
  start(timeslice?: number): void
  stop(): void
}

export interface VideoRecorderDeps {
  readonly isTypeSupported?: (mime: string) => boolean
  readonly createCanvas?: (width: number, height: number) => VideoRecorderCanvasLike
  readonly createRecorder?: (
    stream: MediaStream,
    options: { readonly mimeType: string; readonly videoBitsPerSecond: number },
  ) => VideoMediaRecorderLike
  readonly waitMs?: (ms: number) => Promise<void>
}

async function encodeVideoFramesWithMediaRecorder(
  frames: readonly { readonly pixels: Uint8ClampedArray; readonly delayMs: number }[],
  width: number,
  height: number,
  format: VideoContainerFormat,
  deps?: VideoRecorderDeps,
): Promise<Uint8Array> {
  if (frames.length === 0) throw new Error('Animated export needs at least one frame')
  const mimeType = resolveSupportedVideoMimeType(format, deps?.isTypeSupported)
  if (mimeType === null) {
    throw new Error(
      `${format.toUpperCase()} recording is not supported by MediaRecorder in this browser`,
    )
  }

  const canvas =
    deps?.createCanvas?.(width, height) ??
    (() => {
      if (typeof document === 'undefined') {
        throw new Error('Canvas video encoding requires a browser document')
      }
      const el = document.createElement('canvas')
      el.width = width
      el.height = height
      return el as unknown as VideoRecorderCanvasLike
    })()

  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext('2d')
  if (ctx === null) throw new Error('Canvas 2D context is unavailable')
  ctx.imageSmoothingEnabled = false

  const drawFrame = (pixels: Uint8ClampedArray) => {
    const imgData =
      typeof ctx.createImageData === 'function'
        ? ctx.createImageData(width, height)
        : new ImageData(width, height)
    imgData.data.set(pixels.subarray(0, width * height * 4))
    ctx.putImageData(imgData, 0, 0)
  }

  // Paint frame 0 before opening the capture stream so the initial track frame is ready.
  drawFrame(frames[0]!.pixels)

  const stream = canvas.captureStream(0)
  const videoTrack = stream.getVideoTracks()[0] as
    | (MediaStreamTrack & { requestFrame?: () => void })
    | undefined

  const bitsPerSecond = Math.max(1_000_000, Math.min(20_000_000, width * height * 24))
  const recorder: VideoMediaRecorderLike =
    deps?.createRecorder?.(stream, { mimeType, videoBitsPerSecond: bitsPerSecond }) ??
    (() => {
      if (typeof MediaRecorder === 'undefined') {
        throw new Error('MediaRecorder is unavailable in this environment')
      }
      return new MediaRecorder(stream, {
        mimeType,
        videoBitsPerSecond: bitsPerSecond,
      }) as unknown as VideoMediaRecorderLike
    })()

  const waitMs =
    deps?.waitMs ?? ((ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms)))

  const chunks: Blob[] = []
  const stoppedPromise = new Promise<Uint8Array>((resolve, reject) => {
    recorder.ondataavailable = (event: { readonly data: Blob }) => {
      if (event.data && event.data.size > 0) chunks.push(event.data)
    }
    recorder.onerror = () => {
      reject(new Error(`${format.toUpperCase()} video encoding failed`))
    }
    recorder.onstop = () => {
      const blob = new Blob(chunks, { type: mimeType })
      void blob
        .arrayBuffer()
        .then((buf) => resolve(new Uint8Array(buf)))
        .catch(reject)
    }
  })

  try {
    recorder.start(100)
    for (const frame of frames) {
      drawFrame(frame.pixels)
      videoTrack?.requestFrame?.()
      await waitMs(clampAnimationDelayMs(frame.delayMs))
    }
    recorder.stop()
    return await stoppedPromise
  } finally {
    for (const track of stream.getTracks()) {
      track.stop()
    }
  }
}

export async function encodeAnimatedVideoAsync(
  frames: readonly GifFrameInput[],
  width: number,
  height: number,
  format: VideoContainerFormat,
  scale = 1,
  deps?: VideoRecorderDeps,
): Promise<Uint8Array> {
  const animation = scaleAnimation(frames, width, height, scale)
  return encodeVideoFramesWithMediaRecorder(
    animation.frames,
    animation.width,
    animation.height,
    format,
    deps,
  )
}

export async function encodeConstantFpsVideoAsync(
  frames: readonly Uint8ClampedArray[],
  width: number,
  height: number,
  format: VideoContainerFormat,
  fps = TIMELAPSE_VIDEO_FPS,
  scale = 1,
  deps?: VideoRecorderDeps,
): Promise<Uint8Array> {
  if (frames.length === 0) throw new Error('Animated export needs at least one frame')
  const safeFps = Math.max(1, Math.min(240, Math.round(fps)))
  const sourceWidth = Math.max(1, Math.round(width))
  const sourceHeight = Math.max(1, Math.round(height))
  const scaled = frames.map((pixels) => scaleRgbaNearest(pixels, sourceWidth, sourceHeight, scale))
  const first = scaled[0]!
  const delayMs = clampAnimationDelayMs(1000 / safeFps)
  return encodeVideoFramesWithMediaRecorder(
    scaled.map((frame) => ({ pixels: frame.pixels, delayMs })),
    first.width,
    first.height,
    format,
    deps,
  )
}
