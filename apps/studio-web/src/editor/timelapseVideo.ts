import {
  TIMELAPSE_VIDEO_FPS,
  animatedContainerExtension,
  animatedContainerMime,
  encodeConstantFpsApng,
  encodeConstantFpsMov,
  encodeConstantFpsVideoAsync,
  type VideoRecorderDeps,
} from './animatedContainers'
import { encodeAnimatedGif, scaleRgbaNearest } from './export'
import type { TimelapseFrame } from './pxtl'
import { encodeConstantFpsApngAsync, encodeGifAsync } from './workers/encodeClient'

export const TIMELAPSE_CONSTANT_FPS = TIMELAPSE_VIDEO_FPS
export const TIMELAPSE_SPEED_PRESETS = [0.25, 0.5, 1, 2, 4, 8, 16] as const

export type TimelapseVideoFormat = 'mov' | 'webm' | 'mp4' | 'apng' | 'gif'

export interface TimelapseVideoOptions {
  readonly format?: TimelapseVideoFormat
  readonly speedMultiplier: number
  readonly scale: number
  readonly watermark?: boolean
}

export interface TimelapseVideoSummary {
  readonly fps: number
  readonly speedMultiplier: number
  readonly sourceFrames: number
  readonly outputFrames: number
  readonly durationSeconds: number
  readonly width: number
  readonly height: number
}

export interface EncodedTimelapseVideo {
  readonly bytes: Uint8Array
  readonly mime: string
  readonly extension: string
  readonly format: TimelapseVideoFormat
  readonly fps: number
  readonly speedMultiplier: number
  readonly sourceFrameCount: number
  readonly outputFrameCount: number
  readonly durationSeconds: number
  readonly width: number
  readonly height: number
}

export type WatermarkStampFn = (
  pixels: Uint8ClampedArray,
  width: number,
  height: number,
) => { readonly pixels: Uint8ClampedArray; readonly width: number; readonly height: number }

export function normalizeTimelapseSpeed(speed: number): number {
  if (!Number.isFinite(speed) || speed <= 0) return 1
  return Math.max(0.25, Math.min(16, speed))
}

export function normalizeTimelapseScale(scale: number): number {
  if (!Number.isFinite(scale) || scale < 1) return 1
  return Math.max(1, Math.min(16, Math.round(scale)))
}

/**
 * Resamples `.pxtl` frames for constant 24fps playback at `speedMultiplier`.
 * Values below 1× repeat frames; values above 1× skip intermediate frames while
 * preserving the initial and final artwork states whenever 2+ frames are emitted.
 */
export function resampleTimelapseFrames(
  frames: readonly TimelapseFrame[],
  speedMultiplier: number,
): TimelapseFrame[] {
  if (frames.length === 0) {
    throw new Error('Timelapse export requires at least one frame')
  }
  const speed = normalizeTimelapseSpeed(speedMultiplier)
  const sourceCount = frames.length
  const targetCount = Math.max(1, Math.round(sourceCount / speed))
  if (targetCount === 1) {
    return [frames[sourceCount - 1]!]
  }
  if (sourceCount === 1) {
    return Array.from({ length: targetCount }, () => frames[0]!)
  }
  if (targetCount === sourceCount) {
    return [...frames]
  }
  const sampled: TimelapseFrame[] = []
  for (let i = 0; i < targetCount; i += 1) {
    const srcIdx = Math.round((i * (sourceCount - 1)) / (targetCount - 1))
    sampled.push(frames[srcIdx]!)
  }
  return sampled
}

export function normalizeTimelapseFrameToCanvas(
  frame: TimelapseFrame,
  targetWidth: number,
  targetHeight: number,
): Uint8ClampedArray {
  const safeW = Math.max(1, Math.round(targetWidth))
  const safeH = Math.max(1, Math.round(targetHeight))
  if (frame.width === safeW && frame.height === safeH && frame.rgba.length === safeW * safeH * 4) {
    return new Uint8ClampedArray(frame.rgba)
  }
  const out = new Uint8ClampedArray(safeW * safeH * 4)
  const copyW = Math.min(safeW, Math.max(0, frame.width))
  const copyH = Math.min(safeH, Math.max(0, frame.height))
  for (let y = 0; y < copyH; y += 1) {
    const srcStart = y * frame.width * 4
    const dstStart = y * safeW * 4
    const rowBytes = copyW * 4
    if (srcStart + rowBytes <= frame.rgba.length) {
      out.set(frame.rgba.subarray(srcStart, srcStart + rowBytes), dstStart)
    }
  }
  return out
}

export function computeTimelapseVideoSummary(
  sourceFrameCount: number,
  canvasWidth: number,
  canvasHeight: number,
  speedMultiplier: number,
  scale: number,
  watermark = false,
): TimelapseVideoSummary {
  const safeSourceFrames = Math.max(1, Math.round(sourceFrameCount))
  const safeSpeed = normalizeTimelapseSpeed(speedMultiplier)
  const safeScale = normalizeTimelapseScale(scale)
  const safeW = Math.max(1, Math.round(canvasWidth)) * safeScale
  const safeH = Math.max(1, Math.round(canvasHeight)) * safeScale + (watermark ? 14 : 0)
  const outputFrames = Math.max(1, Math.round(safeSourceFrames / safeSpeed))
  return {
    fps: TIMELAPSE_CONSTANT_FPS,
    speedMultiplier: safeSpeed,
    sourceFrames: safeSourceFrames,
    outputFrames,
    durationSeconds: outputFrames / TIMELAPSE_CONSTANT_FPS,
    width: safeW,
    height: safeH,
  }
}

export function encodeTimelapseVideo(
  sourceFrames: readonly TimelapseFrame[],
  options: TimelapseVideoOptions,
  watermarkFn?: WatermarkStampFn,
): EncodedTimelapseVideo {
  if (sourceFrames.length === 0) {
    throw new Error('Timelapse export requires at least one frame')
  }
  const format: TimelapseVideoFormat = options.format ?? 'mov'
  const speed = normalizeTimelapseSpeed(options.speedMultiplier)
  const scale = normalizeTimelapseScale(options.scale)
  const lastFrame = sourceFrames[sourceFrames.length - 1]!
  const baseWidth = Math.max(1, lastFrame.width)
  const baseHeight = Math.max(1, lastFrame.height)

  const resampled = resampleTimelapseFrames(sourceFrames, speed)
  let outW = baseWidth * scale
  let outH = baseHeight * scale
  const preparedFrames: Uint8ClampedArray[] = resampled.map((frame) => {
    const normalized = normalizeTimelapseFrameToCanvas(frame, baseWidth, baseHeight)
    const scaled = scaleRgbaNearest(normalized, baseWidth, baseHeight, scale)
    if (options.watermark && watermarkFn !== undefined) {
      const stamped = watermarkFn(scaled.pixels, scaled.width, scaled.height)
      outW = stamped.width
      outH = stamped.height
      return stamped.pixels
    }
    outW = scaled.width
    outH = scaled.height
    return scaled.pixels
  })

  let bytes: Uint8Array
  if (format === 'webm' || format === 'mp4') {
    throw new Error(`${format.toUpperCase()} timelapse export requires async browser encoding`)
  } else if (format === 'apng') {
    bytes = encodeConstantFpsApng(preparedFrames, outW, outH, TIMELAPSE_CONSTANT_FPS, 1)
  } else if (format === 'gif') {
    const frameDelayMs = Math.round(1000 / TIMELAPSE_CONSTANT_FPS)
    bytes = encodeAnimatedGif(
      preparedFrames.map((pixels) => ({ pixels, delayMs: frameDelayMs })),
      outW,
      outH,
      1,
    )
  } else {
    bytes = encodeConstantFpsMov(preparedFrames, outW, outH, TIMELAPSE_CONSTANT_FPS, 1)
  }

  return {
    bytes,
    mime: animatedContainerMime(format),
    extension: animatedContainerExtension(format),
    format,
    fps: TIMELAPSE_CONSTANT_FPS,
    speedMultiplier: speed,
    sourceFrameCount: sourceFrames.length,
    outputFrameCount: preparedFrames.length,
    durationSeconds: preparedFrames.length / TIMELAPSE_CONSTANT_FPS,
    width: outW,
    height: outH,
  }
}

export async function encodeTimelapseVideoAsync(
  sourceFrames: readonly TimelapseFrame[],
  options: TimelapseVideoOptions,
  watermarkFn?: (
    pixels: Uint8ClampedArray,
    width: number,
    height: number,
  ) => { readonly pixels: Uint8ClampedArray; readonly width: number; readonly height: number },
  videoDeps?: VideoRecorderDeps,
): Promise<EncodedTimelapseVideo> {
  if (sourceFrames.length === 0) {
    throw new Error('Timelapse has no recorded frames yet')
  }
  const format = options.format ?? 'mov'
  const speed = normalizeTimelapseSpeed(options.speedMultiplier)
  const scale = normalizeTimelapseScale(options.scale)
  const lastFrame = sourceFrames[sourceFrames.length - 1]!
  const baseWidth = Math.max(1, lastFrame.width)
  const baseHeight = Math.max(1, lastFrame.height)

  const resampled = resampleTimelapseFrames(sourceFrames, speed)
  let outW = baseWidth * scale
  let outH = baseHeight * scale
  const preparedFrames: Uint8ClampedArray[] = resampled.map((frame) => {
    const normalized = normalizeTimelapseFrameToCanvas(frame, baseWidth, baseHeight)
    const scaled = scaleRgbaNearest(normalized, baseWidth, baseHeight, scale)
    if (options.watermark && watermarkFn !== undefined) {
      const stamped = watermarkFn(scaled.pixels, scaled.width, scaled.height)
      outW = stamped.width
      outH = stamped.height
      return stamped.pixels
    }
    outW = scaled.width
    outH = scaled.height
    return scaled.pixels
  })

  let bytes: Uint8Array
  if (format === 'webm' || format === 'mp4') {
    bytes = await encodeConstantFpsVideoAsync(
      preparedFrames,
      outW,
      outH,
      format,
      TIMELAPSE_CONSTANT_FPS,
      1,
      videoDeps,
    )
  } else if (format === 'apng') {
    bytes = await encodeConstantFpsApngAsync(preparedFrames, outW, outH, TIMELAPSE_CONSTANT_FPS, 1)
  } else if (format === 'gif') {
    const frameDelayMs = Math.round(1000 / TIMELAPSE_CONSTANT_FPS)
    bytes = await encodeGifAsync(
      preparedFrames.map((pixels) => ({ pixels, delayMs: frameDelayMs })),
      outW,
      outH,
      1,
    )
  } else {
    bytes = encodeConstantFpsMov(preparedFrames, outW, outH, TIMELAPSE_CONSTANT_FPS, 1)
  }

  return {
    bytes,
    mime: animatedContainerMime(format),
    extension: animatedContainerExtension(format),
    format,
    fps: TIMELAPSE_CONSTANT_FPS,
    speedMultiplier: speed,
    sourceFrameCount: sourceFrames.length,
    outputFrameCount: preparedFrames.length,
    durationSeconds: preparedFrames.length / TIMELAPSE_CONSTANT_FPS,
    width: outW,
    height: outH,
  }
}
