import { expect, type Page } from '@playwright/test'

export interface CanvasSize {
  readonly width: number
  readonly height: number
}

export interface OpenEditorOptions {
  readonly backgroundKind?: 'solid' | 'transparent'
  readonly backgroundColor?: string
  readonly colorMode?: 'indexed8' | 'rgba8'
}

export async function openEditor(page: Page, options?: OpenEditorOptions): Promise<void> {
  await page.goto('/')
  await expect(page.getByTestId('studio-landing-page')).toBeVisible()
  await page.getByTestId('landing-start-creating').click()

  const onboarding = page.getByTestId('onboarding-modal')
  const dashboard = page.getByTestId('studio-dashboard-page')
  await Promise.race([
    onboarding.waitFor({ state: 'visible' }),
    dashboard.waitFor({ state: 'visible' }),
  ])
  if (await onboarding.isVisible()) {
    await page.getByTestId('onboarding-continue-guest').click()
    await page.getByTestId('onboarding-finish').click()
  }

  await expect(dashboard).toBeVisible()
  await page.getByTestId('dashboard-create-project').click()
  await expect(page.getByTestId('create-project-page')).toBeVisible()
  if (options?.colorMode) {
    await page.getByTestId('create-project-color-mode').selectOption(options.colorMode)
  }
  if (options?.backgroundKind === 'transparent') {
    await page.getByTestId('create-bg-transparent').click()
  } else if (options?.backgroundColor) {
    await page.getByTestId('create-bg-solid').click()
    await page.getByTestId('create-bg-color').fill(options.backgroundColor)
  }
  await page.getByTestId('create-project-submit').click()
  await expect(page.getByTestId('editor-canvas')).toBeVisible()
}

export function toolDialog(page: Page, title: string) {
  return page.getByRole('dialog', { name: title, exact: true })
}

export async function parkToolDialog(page: Page, title: string): Promise<void> {
  const panel = toolDialog(page, title)
  const head = panel.locator('.draggable-head')
  const box = await head.boundingBox()
  expect(box).not.toBeNull()
  await page.mouse.move(box!.x + 28, box!.y + box!.height / 2)
  await page.mouse.down()
  await page.mouse.move(40, 64, { steps: 6 })
  await page.mouse.up()
  await expect.poll(async () => (await panel.boundingBox())?.x ?? 999).toBeLessThan(80)
}

export async function canvasSize(page: Page): Promise<CanvasSize> {
  const statusSize = page.getByTestId('status-size')
  if ((await statusSize.count()) > 0 && (await statusSize.isVisible())) {
    const text = await statusSize.textContent()
    const match = /CANVAS\s+(\d+)\s*×\s*(\d+)/.exec(text ?? '')
    if (match === null) throw new Error(`Cannot read canvas size from: ${text ?? ''}`)
    return { width: Number(match[1]), height: Number(match[2]) }
  }
  const canvas = page.getByTestId('editor-canvas')
  const [dw, dh] = await Promise.all([
    canvas.getAttribute('data-doc-width'),
    canvas.getAttribute('data-doc-height'),
  ])
  if (dw !== null && dh !== null) {
    return { width: Number(dw), height: Number(dh) }
  }
  throw new Error('Cannot read canvas size from status-size or editor-canvas')
}

export async function pixelCenter(page: Page, x: number, y: number): Promise<{ x: number; y: number }> {
  const box = await page.getByTestId('editor-canvas').boundingBox()
  if (box === null) throw new Error('Canvas has no bounding box')
  const size = await canvasSize(page)
  return {
    x: box.x + ((x + 0.5) * box.width) / size.width,
    y: box.y + ((y + 0.5) * box.height) / size.height,
  }
}

export async function readPixel(page: Page, x: number, y: number): Promise<number[]> {
  const size = await canvasSize(page)
  return page.getByTestId('editor-canvas').evaluate(
    (element, args) => {
      const canvas = element as HTMLCanvasElement
      const context = canvas.getContext('2d')
      if (context === null) throw new Error('Canvas 2D context is unavailable')
      const backingX = Math.floor(((args.x + 0.5) * canvas.width) / args.width)
      const backingY = Math.floor(((args.y + 0.5) * canvas.height) / args.height)
      return Array.from(context.getImageData(backingX, backingY, 1, 1).data)
    },
    { x, y, width: size.width, height: size.height },
  )
}

export async function expectPixel(
  page: Page,
  x: number,
  y: number,
  expected: readonly [number, number, number, number],
): Promise<void> {
  expect(await readPixel(page, x, y)).toEqual([...expected])
}

export async function clickPixel(page: Page, x: number, y: number): Promise<void> {
  const center = await pixelCenter(page, x, y)
  await page.mouse.click(center.x, center.y)
}

export async function dragPixels(
  page: Page,
  from: { readonly x: number; readonly y: number },
  to: { readonly x: number; readonly y: number },
): Promise<void> {
  const start = await pixelCenter(page, from.x, from.y)
  const end = await pixelCenter(page, to.x, to.y)
  await page.mouse.move(start.x, start.y)
  await page.mouse.down()
  await page.mouse.move(end.x, end.y, { steps: 12 })
  await page.mouse.up()
}

export async function zoomPercent(page: Page): Promise<number> {
  const text = await page.getByTestId('zoom-value').textContent()
  return Number((text ?? '0').replace('%', '').trim())
}

export async function surfaceTransform(page: Page): Promise<string> {
  return page.locator('.canvas-surface').evaluate((element) => getComputedStyle(element).transform)
}
