import { deflateSync } from 'node:zlib'
import { mkdirSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, test, type Locator, type Page } from '@playwright/test'
import { openEditor } from './helpers'

const fixtureDir = join(tmpdir(), 'pxlb-reference-rendering')
const pixelArtPath = join(fixtureDir, 'reference-pixel.png')
const gradientPath = join(fixtureDir, 'reference-gradient.png')

function crc32(bytes: Buffer): number {
  let crc = ~0
  for (const byte of bytes) {
    crc ^= byte
    for (let bit = 0; bit < 8; bit += 1) {
      crc = (crc >>> 1) ^ (0xedb88320 & -(crc & 1))
    }
  }
  return ~crc >>> 0
}

function chunk(type: string, data: Buffer): Buffer {
  const length = Buffer.alloc(4)
  length.writeUInt32BE(data.length)
  const body = Buffer.concat([Buffer.from(type), data])
  const crc = Buffer.alloc(4)
  crc.writeUInt32BE(crc32(body))
  return Buffer.concat([length, body, crc])
}

function encodePng(width: number, height: number, rgba: Uint8Array): Buffer {
  const stride = width * 4
  const raw = Buffer.alloc((stride + 1) * height)
  for (let y = 0; y < height; y += 1) {
    raw[y * (stride + 1)] = 0
    Buffer.from(rgba.buffer, rgba.byteOffset + y * stride, stride).copy(raw, y * (stride + 1) + 1)
  }
  const ihdr = Buffer.alloc(13)
  ihdr.writeUInt32BE(width, 0)
  ihdr.writeUInt32BE(height, 4)
  ihdr[8] = 8
  ihdr[9] = 6
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(raw)),
    chunk('IEND', Buffer.alloc(0)),
  ])
}

function writeFixtures(): void {
  mkdirSync(fixtureDir, { recursive: true })
  const pixels = new Uint8Array(8 * 8 * 4)
  for (let y = 0; y < 8; y += 1) {
    for (let x = 0; x < 8; x += 1) {
      const offset = (y * 8 + x) * 4
      const right = x >= 4
      const bottom = y >= 4
      if (!bottom && !right) {
        pixels.set([255, 0, 0, 255], offset)
      } else if (!bottom && right) {
        pixels.set([0, 255, 0, 255], offset)
      } else if (bottom && !right) {
        pixels.set([0, 0, 255, 255], offset)
      }
    }
  }
  writeFileSync(pixelArtPath, encodePng(8, 8, pixels))
  const gradient = new Uint8Array(80 * 20 * 4)
  for (let y = 0; y < 20; y += 1) {
    for (let x = 0; x < 80; x += 1) {
      gradient.set([Math.round((x * 255) / 79), 30, 200, 255], (y * 80 + x) * 4)
    }
  }
  writeFileSync(gradientPath, encodePng(80, 20, gradient))
}

interface Shot {
  readonly width: number
  readonly height: number
  readonly data: number[]
}

async function readShot(page: Page, locator: Locator): Promise<Shot> {
  const png = await locator.screenshot()
  return page.evaluate(async (encoded) => {
    const image = new Image()
    await new Promise<void>((resolve, reject) => {
      image.onload = () => resolve()
      image.onerror = () => reject(new Error('Could not decode screenshot'))
      image.src = `data:image/png;base64,${encoded}`
    })
    const canvas = document.createElement('canvas')
    canvas.width = image.naturalWidth
    canvas.height = image.naturalHeight
    const context = canvas.getContext('2d')
    if (context === null) throw new Error('No 2D context')
    context.imageSmoothingEnabled = false
    context.drawImage(image, 0, 0)
    return {
      width: canvas.width,
      height: canvas.height,
      data: Array.from(context.getImageData(0, 0, canvas.width, canvas.height).data),
    }
  }, png.toString('base64'))
}

function pixel(shot: Shot, x: number, y: number): number[] {
  const clampedX = Math.max(0, Math.min(shot.width - 1, Math.round(x)))
  const clampedY = Math.max(0, Math.min(shot.height - 1, Math.round(y)))
  const offset = (clampedY * shot.width + clampedX) * 4
  return [
    shot.data[offset] ?? 0,
    shot.data[offset + 1] ?? 0,
    shot.data[offset + 2] ?? 0,
    shot.data[offset + 3] ?? 0,
  ]
}

async function displayedSourcePixel(
  locator: Locator,
  shot: Shot,
  sourceX: number,
  sourceY: number,
): Promise<number[]> {
  const box = await locator.evaluate((element) => {
    const image = element as HTMLImageElement
    const rect = image.getBoundingClientRect()
    return {
      cssW: rect.width,
      cssH: rect.height,
      natW: image.naturalWidth,
      natH: image.naturalHeight,
    }
  })
  const fit = Math.min(box.cssW / box.natW, box.cssH / box.natH)
  const originX = (box.cssW - box.natW * fit) / 2
  const originY = (box.cssH - box.natH * fit) / 2
  const deviceX = ((originX + (sourceX + 0.5) * fit) / box.cssW) * shot.width
  const deviceY = ((originY + (sourceY + 0.5) * fit) / box.cssH) * shot.height
  return pixel(shot, deviceX, deviceY)
}

async function importReference(page: Page, filePath: string): Promise<void> {
  await page.getByLabel('Import reference images').setInputFiles(filePath)
  await expect(page.getByTestId('reference-preview')).toBeVisible()
}

test.describe('reference image rendering', () => {
  test.beforeAll(() => {
    writeFixtures()
  })

  test('keeps enlarged pixel art crisp and can switch to smooth scaling', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 })
    await openEditor(page)
    await importReference(page, pixelArtPath)
    const preview = page.getByTestId('reference-preview')
    const source = await preview.evaluate((element) => {
      const image = element as HTMLImageElement
      const rect = image.getBoundingClientRect()
      return {
        natural: [image.naturalWidth, image.naturalHeight],
        displayed: [Math.round(rect.width), Math.round(rect.height)],
        rendering: getComputedStyle(image).imageRendering,
      }
    })
    expect(source.natural).toEqual([8, 8])
    expect(source.displayed[0]).toBeGreaterThan(80)
    expect(source.rendering === 'pixelated' || source.rendering === 'crisp-edges').toBe(true)
    console.info(JSON.stringify({ pixelArt: source }))

    const sharp = await readShot(page, preview)
    const red = await displayedSourcePixel(preview, sharp, 1, 1)
    const green = await displayedSourcePixel(preview, sharp, 5, 1)
    const blue = await displayedSourcePixel(preview, sharp, 1, 5)
    expect(red[0]).toBeGreaterThan(240)
    expect(red[1]).toBeLessThan(16)
    expect(green[1]).toBeGreaterThan(240)
    expect(green[0]).toBeLessThan(16)
    expect(blue[2]).toBeGreaterThan(240)
    expect(blue[0]).toBeLessThan(16)

    const canvasRendering = await page
      .getByTestId('editor-canvas')
      .evaluate((element) => getComputedStyle(element).imageRendering)
    expect(canvasRendering === 'pixelated' || canvasRendering === 'crisp-edges').toBe(true)

    await page.getByTestId('reference-sampling').click()
    await expect(preview).toHaveAttribute('data-sampling', 'bilinear')
    const smoothRendering = await preview.evaluate((element) => getComputedStyle(element).imageRendering)
    expect(smoothRendering).toBe('auto')
    const smooth = await readShot(page, preview)
    const boundary = await preview.evaluate((element) => {
      const image = element as HTMLImageElement
      const rect = image.getBoundingClientRect()
      const fit = Math.min(rect.width / image.naturalWidth, rect.height / image.naturalHeight)
      const originX = (rect.width - image.naturalWidth * fit) / 2
      const originY = (rect.height - image.naturalHeight * fit) / 2
      return { originX, originY, fit, cssW: rect.width, cssH: rect.height }
    })
    let blends = 0
    const seam = boundary.originX + 4 * boundary.fit
    const row = boundary.originY + 1.5 * boundary.fit
    for (let delta = -6; delta <= 6; delta += 1) {
      const x = ((seam + delta) / boundary.cssW) * smooth.width
      const y = (row / boundary.cssH) * smooth.height
      const sample = pixel(smooth, x, y)
      if ((sample[0] ?? 0) > 40 && (sample[1] ?? 0) > 40) blends += 1
    }
    expect(blends).toBeGreaterThan(2)

    await page.getByRole('button', { name: 'Float' }).click()
    const board = page.getByTestId('reference-board-image')
    await expect(board).toHaveAttribute('data-sampling', 'bilinear')
    await page.getByTestId('reference-sampling').click()
    await expect(board).toHaveAttribute('data-sampling', 'nearest')
    const before = (await board.boundingBox())!
    const knob = (await page.locator('.floating-resize-knob').boundingBox())!
    await page.mouse.move(knob.x + 4, knob.y + 4)
    await page.mouse.down()
    await page.mouse.move(knob.x + 90, knob.y + 4)
    await page.mouse.up()
    const after = (await board.boundingBox())!
    expect(after.width).toBeGreaterThan(before.width + 30)
    const resized = await readShot(page, board)
    const resizedRed = await displayedSourcePixel(board, resized, 1, 1)
    expect(resizedRed[0]).toBeGreaterThan(240)
    expect(resizedRed[1]).toBeLessThan(16)
    const resizedSize = await board.evaluate((element) => {
      const image = element as HTMLImageElement
      const rect = image.getBoundingClientRect()
      return { natural: image.naturalWidth, displayed: Math.round(rect.width) }
    })
    console.info(JSON.stringify({ resizedBoard: resizedSize, blends }))
  })

  test('smooths a continuous image and keeps transparent pixels unfilled', async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 })
    await openEditor(page)
    await importReference(page, gradientPath)
    const preview = page.getByTestId('reference-preview')
    const sharp = await readShot(page, preview)
    await page.getByTestId('reference-sampling').click()
    const smooth = await readShot(page, preview)
    const unique = (shot: Shot): number => {
      const colors = new Set<string>()
      for (let y = 2; y < shot.height - 2; y += 2) {
        for (let x = 2; x < shot.width - 2; x += 2) {
          const sample = pixel(shot, x, y)
          colors.add(`${sample[0]},${sample[1]},${sample[2]}`)
        }
      }
      return colors.size
    }
    const sharpColors = unique(sharp)
    const smoothColors = unique(smooth)
    console.info(JSON.stringify({ gradientColors: { sharp: sharpColors, smooth: smoothColors } }))
    expect(smoothColors).toBeGreaterThan(sharpColors)

    await page.getByLabel('Import reference images').setInputFiles(pixelArtPath)
    await expect(preview).toHaveAttribute('data-sampling', 'nearest')
    const background = await preview.evaluate((element) => getComputedStyle(element).backgroundColor)
    const match = /rgba?\((\d+),\s*(\d+),\s*(\d+)/.exec(background)
    expect(match).not.toBeNull()
    const shot = await readShot(page, preview)
    const clear = await displayedSourcePixel(preview, shot, 6, 6)
    expect(Math.abs(clear[0]! - Number(match![1]))).toBeLessThan(12)
    expect(Math.abs(clear[1]! - Number(match![2]))).toBeLessThan(12)
    expect(Math.abs(clear[2]! - Number(match![3]))).toBeLessThan(12)
  })

  test.describe('high dpi and phone', () => {
    test.use({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 })

    test('stays sharp on a phone-sized high-dpi display', async ({ page }) => {
      await openEditor(page)
      await importReference(page, pixelArtPath)
      const preview = page.getByTestId('reference-preview')
      const info = await preview.evaluate((element) => {
        const image = element as HTMLImageElement
        const rect = image.getBoundingClientRect()
        return {
          natural: image.naturalWidth,
          cssWidth: rect.width,
          rendering: getComputedStyle(image).imageRendering,
        }
      })
      const shot = await readShot(page, preview)
      console.info(JSON.stringify({ phone: { ...info, shotWidth: shot.width, dpr: shot.width / info.cssWidth } }))
      expect(shot.width).toBeGreaterThan(info.cssWidth * 1.5)
      expect(info.rendering === 'pixelated' || info.rendering === 'crisp-edges').toBe(true)
      const red = await displayedSourcePixel(preview, shot, 1, 1)
      expect(red[0]).toBeGreaterThan(240)
      expect(red[1]).toBeLessThan(16)
    })
  })
})
