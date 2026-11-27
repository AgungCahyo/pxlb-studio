import { describe, expect, it } from 'vitest'
import {
  createPalette,
  createPixelBufferFromBytes,
  type Palette,
  type PixelBuffer,
} from '@pxlb/document'
import {
  convertIndexed8ToRgba8,
  convertRgba8ToIndexed8,
  DEFAULT_RGBA_QUANTIZATION_POLICY,
  toHexColor,
  type Indexed8ConversionResult,
} from './conversion'
import type { IndexedTransparencyPolicy } from './transparency'

const SIZES = [64, 256, 512] as const
const FEW_COLORS = ['#000000', '#ff0000', '#00ff00', '#0000ff'] as const
const MANY_INDEXED_COLOR_COUNT = 256
const MANY_RGBA_COLOR_COUNT = 300
const EMPTY_POLICY: IndexedTransparencyPolicy = { mode: 'empty-index-0' }

interface BenchmarkReport {
  readonly label: string
  readonly iterations: number
  readonly averageMs: number
}

function manyColors(count: number): string[] {
  return Array.from({ length: count }, (_, index) =>
    toHexColor({ r: index % 256, g: Math.floor(index / 256), b: 0 }),
  )
}

function indexedInput(size: number, many: boolean): {
  buffer: PixelBuffer
  palette: Palette
} {
  const colors = many
    ? manyColors(MANY_INDEXED_COLOR_COUNT)
    : [...FEW_COLORS]
  const palette = createPalette(
    `bench-indexed-${size}-${many ? 'many' : 'few'}`,
    colors,
    true,
  )
  const bytes = new Uint8Array(size * size)
  for (let pixel = 0; pixel < bytes.length; pixel += 1) {
    bytes[pixel] = pixel % palette.colors.length
  }
  return {
    buffer: createPixelBufferFromBytes(
      'indexed8',
      size,
      size,
      palette.id,
      bytes,
    ),
    palette,
  }
}

function rgbaInput(size: number, many: boolean, partialAlpha = false): PixelBuffer {
  const bytes = new Uint8Array(size * size * 4)
  for (let pixel = 0; pixel < size * size; pixel += 1) {
    const offset = pixel * 4
    if (many) {
      const index = pixel % MANY_RGBA_COLOR_COUNT
      bytes[offset] = index % 256
      bytes[offset + 1] = Math.floor(index / 256)
      bytes[offset + 2] = 0
      bytes[offset + 3] = 255
    } else {
      const index = pixel % FEW_COLORS.length
      const color = parseHex(FEW_COLORS[index] ?? '#000000')
      bytes[offset] = color.r
      bytes[offset + 1] = color.g
      bytes[offset + 2] = color.b
      bytes[offset + 3] = index === 0 ? 0 : partialAlpha && index === 2 ? 128 : 255
    }
  }
  return createPixelBufferFromBytes('rgba8', size, size, bytes)
}

function parseHex(color: string): { r: number; g: number; b: number } {
  return {
    r: Number.parseInt(color.slice(1, 3), 16),
    g: Number.parseInt(color.slice(3, 5), 16),
    b: Number.parseInt(color.slice(5, 7), 16),
  }
}

function uniqueRgbCount(buffer: PixelBuffer): number {
  if (buffer.kind !== 'rgba8') throw new Error('Expected an rgba8 benchmark input')
  const keys = new Set<number>()
  for (let pixel = 0; pixel < buffer.width * buffer.height; pixel += 1) {
    const offset = pixel * 4
    keys.add(
      (buffer.data.byteAt(offset) << 16) |
        (buffer.data.byteAt(offset + 1) << 8) |
        buffer.data.byteAt(offset + 2),
    )
  }
  return keys.size
}

function assertValidIndexedBenchmarkInput(input: {
  buffer: PixelBuffer
  palette: Palette
}): void {
  expect(input.palette.colors.length).toBeLessThanOrEqual(256)
  for (let pixel = 0; pixel < input.buffer.data.length; pixel += 1) {
    expect(input.buffer.data.byteAt(pixel)).toBeLessThan(input.palette.colors.length)
  }
}

function measure(
  label: string,
  iterations: number,
  operation: () => unknown,
): BenchmarkReport {
  operation()
  const started = performance.now()
  for (let iteration = 0; iteration < iterations; iteration += 1) operation()
  const averageMs = (performance.now() - started) / iterations
  const report = { label, iterations, averageMs }
  console.log(
    `[conversion benchmark] ${label}: ${averageMs.toFixed(3)} ms/op ` +
      `(${iterations} measured iterations after 1 warm-up)`,
  )
  return report
}

function iterationsFor(size: number): number {
  if (size === 64) return 20
  if (size === 256) return 8
  return 3
}

describe('M1.3.4 conversion benchmark', () => {
  it(
    'measures indexed and rgba conversions with warm-up and repeated iterations',
    () => {
      const reports: BenchmarkReport[] = []

      const indexedMany = indexedInput(64, true)
      assertValidIndexedBenchmarkInput(indexedMany)
      expect(indexedMany.palette.colors.length).toBe(MANY_INDEXED_COLOR_COUNT)
      expect(indexedMany.palette.colors.length).toBeLessThanOrEqual(256)

      const rgbaMany = rgbaInput(64, true)
      expect(uniqueRgbCount(rgbaMany)).toBe(MANY_RGBA_COLOR_COUNT)
      expect(uniqueRgbCount(rgbaMany)).toBeGreaterThan(256)

      for (const size of SIZES) {
        const iterations = iterationsFor(size)
        for (const many of [false, true]) {
          const { buffer, palette } = indexedInput(size, many)
          reports.push(
            measure(
              `indexed8 -> rgba8 ${size}x${size} ${many ? '256' : '4'} colors`,
              iterations,
              () => convertIndexed8ToRgba8(buffer, palette, EMPTY_POLICY),
            ),
          )
        }

        for (const many of [false, true]) {
          const buffer = rgbaInput(size, many)
          reports.push(
            measure(
              `rgba8 -> indexed8 ${size}x${size} ` +
                `${many ? `${MANY_RGBA_COLOR_COUNT} (>256)` : '4'} colors`,
              iterations,
              () =>
                convertRgba8ToIndexed8(
                  buffer,
                  `bench-out-${size}`,
                  DEFAULT_RGBA_QUANTIZATION_POLICY,
                  EMPTY_POLICY,
                ),
            ),
          )
        }
      }

      const transparent = rgbaInput(256, false, true)
      reports.push(
        measure(
          'rgba8 -> indexed8 256x256 partial alpha to transparent index',
          8,
          () =>
            convertRgba8ToIndexed8(
              transparent,
              'bench-transparent',
              { partialAlpha: 'map-to-transparent-index' },
              EMPTY_POLICY,
            ),
        ),
      )
      const transparentIndexed = indexedInput(256, false)
      reports.push(
        measure(
          'indexed8 -> rgba8 256x256 empty-index-0 transparency policy',
          8,
          () =>
            convertIndexed8ToRgba8(
              transparentIndexed.buffer,
              transparentIndexed.palette,
              EMPTY_POLICY,
            ),
        ),
      )

      expect(reports.length).toBe(14)
      for (const report of reports) {
        expect(report.averageMs).toBeGreaterThanOrEqual(0)
        expect(report.iterations).toBeGreaterThan(1)
      }

      const sizes = [64, 256, 512]
      for (const size of sizes) {
        console.log(
          `[conversion benchmark] ${size}x${size}: indexed source ` +
            `${size * size} bytes, rgba source/result ${size * size * 4} bytes`,
        )
      }

      const source = rgbaInput(512, true)
      const heapBefore = process.memoryUsage().heapUsed
      const result: Indexed8ConversionResult = convertRgba8ToIndexed8(
        source,
        'bench-memory',
        DEFAULT_RGBA_QUANTIZATION_POLICY,
        EMPTY_POLICY,
      )
      const heapDelta = process.memoryUsage().heapUsed - heapBefore
      console.log(
        `[conversion benchmark] result 512x512 indexed8 buffer ` +
          `${result.buffer.data.length} bytes; palette ${result.palette.colors.length} entries; ` +
          `sampled heap delta ${heapDelta} bytes (noisy; use buffer sizes for capacity planning)`,
      )
      expect(result.buffer.data.length).toBe(512 * 512)
      expect(source.data.length).toBe(512 * 512 * 4)
    },
    120_000,
  )
})
