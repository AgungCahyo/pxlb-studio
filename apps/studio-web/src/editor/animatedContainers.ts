import { crc32 } from './formats'
import { scaleRgbaNearest, type GifFrameInput } from './export'
import { zlibCompress } from './pxFormat'

/** Animated containers for FIO-EXP-009. APNG keeps the `.png` extension. */
export type AnimatedContainerFormat = 'gif' | 'apng' | 'mov'

export function animatedContainerExtension(format: AnimatedContainerFormat): string {
  if (format === 'gif') return 'gif'
  if (format === 'mov') return 'mov'
  return 'png'
}

export function animatedContainerMime(format: AnimatedContainerFormat): string {
  if (format === 'gif') return 'image/gif'
  if (format === 'mov') return 'video/quicktime'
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
  const ihdr = new Uint8Array(13)
  const ihdrView = new DataView(ihdr.buffer)
  ihdrView.setUint32(0, animation.width, false)
  ihdrView.setUint32(4, animation.height, false)
  ihdr[8] = 8
  ihdr[9] = 6
  const actl = concatBytes([
    u32(animation.frames.length),
    u32(0),
  ])
  const chunks: Uint8Array[] = [
    new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]),
    pngChunk('IHDR', ihdr),
    pngChunk('acTL', actl),
  ]
  let sequence = 0
  for (let index = 0; index < animation.frames.length; index += 1) {
    const frame = animation.frames[index]!
    const fctl = new Uint8Array(26)
    const fctlView = new DataView(fctl.buffer)
    fctlView.setUint32(0, sequence, false)
    sequence += 1
    fctlView.setUint32(4, animation.width, false)
    fctlView.setUint32(8, animation.height, false)
    fctlView.setUint16(20, frame.delayMs, false)
    fctlView.setUint16(22, 1000, false)
    fctl[24] = 0
    fctl[25] = 0
    chunks.push(pngChunk('fcTL', fctl))
    const compressed = zlibCompress(rgbaScanlines(frame.pixels, animation.width, animation.height))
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
  const sampleSize = animation.width * animation.height * 4
  const delays = animation.frames.map((frame) => frame.delayMs)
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
  mvhdView.setUint32(12, 1000, false)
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
  tkhdView.setUint32(76, animation.width * 0x10000, false)
  tkhdView.setUint32(80, animation.height * 0x10000, false)

  const mdhd = new Uint8Array(24)
  const mdhdView = new DataView(mdhd.buffer)
  mdhdView.setUint32(12, 1000, false)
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
  sampleView.setUint16(32, animation.width, false)
  sampleView.setUint16(34, animation.height, false)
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
  stscView.setUint32(12, animation.frames.length, false)
  stscView.setUint32(16, 1, false)

  const stszBody = new Uint8Array(12)
  const stszView = new DataView(stszBody.buffer)
  stszView.setUint32(4, sampleSize, false)
  stszView.setUint32(8, animation.frames.length, false)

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
