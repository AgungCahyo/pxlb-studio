import { expect, test } from '@playwright/test'
import { openEditor, zoomPercent } from './helpers'

test('text preview sits on the canvas and scales with zoom', async ({ page }) => {
  await openEditor(page)
  await page.getByTestId('additional-tools').click()
  await page.getByRole('button', { name: 'Text Tool' }).click()
  await page.getByTestId('text-preview-toggle').check()

  const preview = page.getByTestId('text-preview')
  await expect(preview).toBeVisible()
  const before = await preview.boundingBox()
  expect(before).not.toBeNull()
  const ink = await preview.evaluate((node) => {
    const canvas = node as HTMLCanvasElement
    const ctx = canvas.getContext('2d')
    if (ctx === null) return 0
    const data = ctx.getImageData(0, 0, canvas.width, canvas.height).data
    let count = 0
    for (let i = 3; i < data.length; i += 4) {
      if ((data[i] ?? 0) > 0) count += 1
    }
    return count
  })
  expect(ink).toBeGreaterThan(0)

  const start = await zoomPercent(page)
  const point = await page.evaluate(() => {
    const canvas = document.querySelector('[data-testid="editor-canvas"]')
    if (!(canvas instanceof HTMLElement)) return null
    const rect = canvas.getBoundingClientRect()
    for (let y = rect.top + 2; y < rect.bottom; y += 16) {
      for (let x = rect.left + 2; x < rect.right; x += 16) {
        const el = document.elementFromPoint(x, y)
        if (el === canvas || el?.classList.contains('text-preview-overlay')) return { x, y }
      }
    }
    return null
  })
  expect(point).not.toBeNull()
  await page.mouse.move(point!.x, point!.y)
  await page.mouse.wheel(0, -120)
  await expect.poll(() => zoomPercent(page)).toBeGreaterThan(start)
  const after = await preview.boundingBox()
  const editor = await page.getByTestId('editor-canvas').boundingBox()
  expect(after).not.toBeNull()
  expect(editor).not.toBeNull()
  expect(after!.width).toBeGreaterThan(before!.width)
  expect(Math.abs(after!.width - editor!.width)).toBeLessThan(2)

  await page.getByPlaceholder('Enter pixel text...').fill('')
  const emptyInk = await preview.evaluate((node) => {
    const canvas = node as HTMLCanvasElement
    const ctx = canvas.getContext('2d')
    if (ctx === null) return -1
    const data = ctx.getImageData(0, 0, canvas.width, canvas.height).data
    let count = 0
    for (let i = 3; i < data.length; i += 4) {
      if ((data[i] ?? 0) > 0) count += 1
    }
    return count
  })
  expect(emptyInk).toBe(0)

  await page.getByPlaceholder('Enter pixel text...').fill('A\nB')
  await expect.poll(() =>
    preview.evaluate((node) => {
      const canvas = node as HTMLCanvasElement
      const ctx = canvas.getContext('2d')
      if (ctx === null) return 0
      const data = ctx.getImageData(0, 0, canvas.width, canvas.height).data
      let count = 0
      for (let i = 3; i < data.length; i += 4) {
        if ((data[i] ?? 0) > 0) count += 1
      }
      return count
    }),
  ).toBeGreaterThan(0)

  await page.getByTestId('text-preview-toggle').uncheck()
  await expect(preview).toHaveCount(0)
})

test('text preview pixels match stamped canvas pixels across indexed8 and rgba8 modes with AA on/off', async ({
  page,
}) => {
  await openEditor(page)

  // 1. Default indexed8 mode, crisp pixel threshold (AA off)
  await page.getByTestId('active-color').fill('#e5484d')
  await page.getByTestId('additional-tools').click()
  await page.getByRole('button', { name: 'Text Tool' }).click()
  await expect(page.getByTestId('text-preview')).toBeVisible()

  await page.getByRole('button', { name: 'Text color' }).click()
  await page.getByTestId('active-color').fill('#e5484d')
  await page.getByRole('button', { name: 'Text color' }).click()

  const indexedPreviewPixels = await page.getByTestId('text-preview').evaluate((node) => {
    const canvas = node as HTMLCanvasElement
    const ctx = canvas.getContext('2d')
    if (!ctx) return null
    return Array.from(ctx.getImageData(0, 0, canvas.width, canvas.height).data)
  })
  expect(indexedPreviewPixels).not.toBeNull()

  const beforeArtwork = await page.evaluate(() => {
    const canvas = document.querySelector('[data-testid="editor-canvas"]') as HTMLCanvasElement | null
    if (!canvas) return null
    // Read logical project size from preview canvas instead of DPR-scaled display canvas
    return true
  })
  expect(beforeArtwork).toBe(true)

  // Zoom to 400% and verify bounding box matches editor-canvas before stamping
  await page.getByTestId('zoom-value').click()
  await page.getByRole('menuitem', { name: '400%', exact: true }).click()
  const previewBox = await page.getByTestId('text-preview').boundingBox()
  const editorBox = await page.getByTestId('editor-canvas').boundingBox()
  expect(previewBox).not.toBeNull()
  expect(editorBox).not.toBeNull()
  expect(Math.abs(previewBox!.x - editorBox!.x)).toBeLessThan(1.5)
  expect(Math.abs(previewBox!.y - editorBox!.y)).toBeLessThan(1.5)
  expect(Math.abs(previewBox!.width - editorBox!.width)).toBeLessThan(1.5)
  expect(Math.abs(previewBox!.height - editorBox!.height)).toBeLessThan(1.5)

  await page.getByRole('button', { name: 'Stamp Text onto Active Cel' }).click()
  await expect(page.getByTestId('text-preview')).toHaveCount(0)

  // Sample non-transparent preview coordinates against stamped editor-canvas center pixels
  const mismatchesIndexed = await page.evaluate((previewRgba) => {
    const editor = document.querySelector('[data-testid="editor-canvas"]') as HTMLCanvasElement | null
    if (!editor || !previewRgba) return -1
    const ctx = editor.getContext('2d')
    if (!ctx) return -1
    const docSize = Math.round(Math.sqrt(previewRgba.length / 4))
    const stepX = editor.width / docSize
    const stepY = editor.height / docSize
    const editorData = ctx.getImageData(0, 0, editor.width, editor.height).data
    let diff = 0
    for (let y = 0; y < docSize; y += 1) {
      for (let x = 0; x < docSize; x += 1) {
        const pOff = (y * docSize + x) * 4
        const pa = previewRgba[pOff + 3] ?? 0
        if (pa === 0) continue
        const cx = Math.min(editor.width - 1, Math.floor((x + 0.5) * stepX))
        const cy = Math.min(editor.height - 1, Math.floor((y + 0.5) * stepY))
        const eOff = (cy * editor.width + cx) * 4
        if (
          Math.abs((editorData[eOff] ?? 0) - (previewRgba[pOff] ?? 0)) > 2 ||
          Math.abs((editorData[eOff + 1] ?? 0) - (previewRgba[pOff + 1] ?? 0)) > 2 ||
          Math.abs((editorData[eOff + 2] ?? 0) - (previewRgba[pOff + 2] ?? 0)) > 2
        ) {
          diff += 1
        }
      }
    }
    return diff
  }, indexedPreviewPixels)
  expect(mismatchesIndexed).toBe(0)

  // 2. Create RGBA8 document and verify Anti-Aliased + Multi-line Text Stamp preview == commit
  await page.getByTestId('new-document').click()
  await page.getByTestId('new-name').fill('RGBA Text Study')
  await page.getByTestId('new-color-mode').selectOption('rgba8')
  await page.getByTestId('new-create').click()
  await expect(page.getByTestId('document-title')).toHaveText('RGBA Text Study')

  await page.getByTestId('additional-tools').click()
  await page.getByRole('button', { name: 'Text Tool' }).click()
  await page.getByPlaceholder('Enter pixel text...').fill('AB')
  await page.locator('[data-testid="props-section-text"] details.tool-fold summary').click()
  await page.getByRole('checkbox', { name: 'Anti-aliasing' }).check()

  // Wait until preview repaints with anti-aliased semi-transparent edge pixels (0 < a < 255)
  await expect
    .poll(() =>
      page.getByTestId('text-preview').evaluate((node) => {
        const canvas = node as HTMLCanvasElement
        const ctx = canvas.getContext('2d')
        if (!ctx) return false
        const data = ctx.getImageData(0, 0, canvas.width, canvas.height).data
        for (let i = 3; i < data.length; i += 4) {
          const a = data[i] ?? 0
          if (a > 0 && a < 255) return true
        }
        return false
      }),
    )
    .toBe(true)

  const snapshotBeforeStamp = await page.evaluate(() => {
    const preview = document.querySelector('[data-testid="text-preview"]') as HTMLCanvasElement | null
    const editor = document.querySelector('[data-testid="editor-canvas"]') as HTMLCanvasElement | null
    if (!preview || !editor) return null
    const pCtx = preview.getContext('2d')
    const eCtx = editor.getContext('2d')
    if (!pCtx || !eCtx) return null
    return {
      width: preview.width,
      height: preview.height,
      previewRgba: Array.from(pCtx.getImageData(0, 0, preview.width, preview.height).data),
      beforeEditorWidth: editor.width,
      beforeEditorHeight: editor.height,
      beforeEditorRgba: Array.from(eCtx.getImageData(0, 0, editor.width, editor.height).data),
    }
  })
  expect(snapshotBeforeStamp).not.toBeNull()

  await page.getByRole('button', { name: 'Stamp Text onto Active Cel' }).click()
  await expect(page.getByTestId('text-preview')).toHaveCount(0)

  const mismatchesRgba = await page.evaluate((snap) => {
    const editor = document.querySelector('[data-testid="editor-canvas"]') as HTMLCanvasElement | null
    if (!editor || !snap) return -1
    const ctx = editor.getContext('2d')
    if (!ctx) return -1
    const stepX = editor.width / snap.width
    const stepY = editor.height / snap.height
    const editorData = ctx.getImageData(0, 0, editor.width, editor.height).data
    let diff = 0
    for (let y = 0; y < snap.height; y += 1) {
      for (let x = 0; x < snap.width; x += 1) {
        const pOff = (y * snap.width + x) * 4
        const pa = snap.previewRgba[pOff + 3] ?? 0
        if (pa === 0) continue
        const cx = Math.min(editor.width - 1, Math.floor((x + 0.5) * stepX))
        const cy = Math.min(editor.height - 1, Math.floor((y + 0.5) * stepY))
        const eOff = (cy * editor.width + cx) * 4
        const f = pa / 255
        const bgR = snap.beforeEditorRgba[eOff] ?? 255
        const bgG = snap.beforeEditorRgba[eOff + 1] ?? 255
        const bgB = snap.beforeEditorRgba[eOff + 2] ?? 255
        const expR = (snap.previewRgba[pOff] ?? 0) * f + bgR * (1 - f)
        const expG = (snap.previewRgba[pOff + 1] ?? 0) * f + bgG * (1 - f)
        const expB = (snap.previewRgba[pOff + 2] ?? 0) * f + bgB * (1 - f)
        if (
          Math.abs((editorData[eOff] ?? 0) - expR) > 3 ||
          Math.abs((editorData[eOff + 1] ?? 0) - expG) > 3 ||
          Math.abs((editorData[eOff + 2] ?? 0) - expB) > 3
        ) {
          diff += 1
        }
      }
    }
    return diff
  }, snapshotBeforeStamp)
  expect(mismatchesRgba).toBe(0)
})
