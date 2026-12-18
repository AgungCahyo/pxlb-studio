import { expect, test } from '@playwright/test'
import {
  clickPixel,
  dragPixels,
  expectPixel,
  openEditor,
  pixelCenter,
  readPixel,
} from './helpers'

const PAPER = [255, 255, 255, 255] as const
const RED = [229, 72, 77, 255] as const
const BLUE = [47, 111, 237, 255] as const

test.describe('Selection Clipboard & Floating Paste Workflow E2E', () => {
  test('supports indexed8 Copy, Cut, Paste, Duplicate (Mod+J & buttons), FloatingPasteSession handles/nudge, and Enter/Escape/Undo', async ({
    page,
  }) => {
    test.slow()
    await page.setViewportSize({ width: 1280, height: 800 })
    await openEditor(page)

    // Paint a small red cross/block at (2,2)..(4,4) and an untouched blue marker at (12,12)
    await page.getByTestId('active-color').fill('#e5484d')
    await page.keyboard.press('Escape')
    await dragPixels(page, { x: 2, y: 2 }, { x: 4, y: 2 })
    await dragPixels(page, { x: 2, y: 3 }, { x: 4, y: 3 })
    await dragPixels(page, { x: 2, y: 4 }, { x: 4, y: 4 })
    await expectPixel(page, 2, 2, RED)
    await expectPixel(page, 4, 4, RED)

    await page.getByTestId('active-color').fill('#2f6fed')
    await page.keyboard.press('Escape')
    await clickPixel(page, 12, 12)
    await expectPixel(page, 12, 12, BLUE)

    // Select (2,2)..(4,4) using Selection tool (M)
    await page.getByTestId('tool-selection').click()
    await expect(page.getByTestId('selection-options-panel')).toBeVisible()
    await dragPixels(page, { x: 2, y: 2 }, { x: 4, y: 4 })

    // Verify both SelectionOptionsBar and ContextActionRail clipboard controls are visible & enabled
    await expect(page.getByTestId('sel-copy')).toBeEnabled()
    await expect(page.getByTestId('sel-cut')).toBeEnabled()
    await expect(page.getByTestId('sel-duplicate')).toBeEnabled()
    await expect(page.getByTestId('sel-clear')).toBeEnabled()
    await expect(page.getByTestId('ctx-sel-copy')).toBeVisible()
    await expect(page.getByTestId('ctx-sel-duplicate')).toBeVisible()

    // 1) Copy -> Deselect -> Paste starts FloatingPasteSession -> Arrow/Shift+Arrow nudge -> Escape cancels cleanly
    await page.getByTestId('sel-copy').click()
    await expect(page.getByTestId('sel-paste')).toBeEnabled()
    await page.getByTestId('sel-deselect').click()
    await page.getByTestId('sel-paste').click()

    await expect(page.getByTestId('floating-paste-overlay')).toBeVisible()
    await expect(page.getByTestId('floating-paste-toolbar')).toBeVisible()

    // Nudge 2px right + 8px down (Shift+ArrowDown) -> top-left moves from (2,2) to (4,10)
    await page.keyboard.press('ArrowRight')
    await page.keyboard.press('ArrowRight')
    await page.keyboard.press('Shift+ArrowDown')
    await expectPixel(page, 4, 10, RED)
    await expectPixel(page, 2, 2, RED) // Original stays intact

    // Cancel floating paste via Escape -> preview disappears and destination restores to PAPER
    await page.keyboard.press('Escape')
    await expect(page.getByTestId('floating-paste-overlay')).toHaveCount(0)
    await expectPixel(page, 4, 10, PAPER)

    // 2) Duplicate Selection via Mod+J -> Drag Move + Transform Scale/Rotate/Perspective handles -> Undo cancels floating paste
    await dragPixels(page, { x: 2, y: 2 }, { x: 4, y: 4 })
    await page.keyboard.press('Control+j')
    await expect(page.getByTestId('floating-paste-overlay')).toBeVisible()

    const moveArea = page.getByTestId('floating-paste-move-area')
    const moveBox = await moveArea.boundingBox()
    expect(moveBox).not.toBeNull()
    await page.mouse.move(moveBox!.x + moveBox!.width / 2, moveBox!.y + moveBox!.height / 2)
    await page.mouse.down()
    await page.mouse.move(moveBox!.x + moveBox!.width / 2 + 48, moveBox!.y + moveBox!.height / 2, {
      steps: 6,
    })
    await page.mouse.up()

    // Toggle Transform handles -> verify scale (se), rotate, and perspective corner handles
    await page.getByTestId('floating-paste-transform').click()
    await expect(page.getByTestId('floating-paste-handle-se')).toBeVisible()
    await expect(page.getByTestId('floating-paste-rotate')).toBeVisible()
    const seBox = await page.getByTestId('floating-paste-handle-se').boundingBox()
    expect(seBox).not.toBeNull()
    await page.mouse.move(seBox!.x + seBox!.width / 2, seBox!.y + seBox!.height / 2)
    await page.mouse.down()
    await page.mouse.move(seBox!.x + seBox!.width / 2 + 24, seBox!.y + seBox!.height / 2 + 24, {
      steps: 5,
    })
    await page.mouse.up()

    await page.getByTestId('floating-paste-perspective-toggle').click()
    await expect(page.getByTestId('floating-paste-handle-tl')).toBeVisible()
    await expect(page.getByTestId('floating-paste-handle-br')).toBeVisible()
    await page.getByTestId('floating-paste-perspective-toggle').click()

    // Mod+Z while floating paste is open cancels without polluting canvas or undoing prior strokes
    await page.keyboard.press('Control+z')
    await expect(page.getByTestId('floating-paste-overlay')).toHaveCount(0)
    await expectPixel(page, 12, 12, BLUE)

    // 3) Context-rail Duplicate -> Shift+ArrowRight (+8px) -> Enter commits -> Undo reverts commit
    await page.getByTestId('sel-deselect').click()
    await dragPixels(page, { x: 2, y: 2 }, { x: 4, y: 4 })
    await page.getByTestId('ctx-sel-duplicate').click()
    await expect(page.getByTestId('floating-paste-overlay')).toBeVisible()
    await page.keyboard.press('Shift+ArrowRight')
    await expectPixel(page, 10, 2, RED)
    await page.keyboard.press('Enter')
    await expect(page.getByTestId('floating-paste-overlay')).toHaveCount(0)
    await expectPixel(page, 10, 2, RED)
    await expectPixel(page, 12, 4, RED)

    // Undo reverts the committed duplicate cleanly
    await page.getByTestId('undo').click()
    await expectPixel(page, 10, 2, PAPER)
    await expectPixel(page, 12, 4, PAPER)
    await expectPixel(page, 2, 2, RED)

    // 4) Cut -> Paste -> Apply button -> Clear button
    await dragPixels(page, { x: 2, y: 2 }, { x: 4, y: 4 })
    await page.getByTestId('sel-cut').click()
    await expectPixel(page, 2, 2, PAPER)
    await expectPixel(page, 3, 3, PAPER)

    await page.getByTestId('sel-deselect').click()
    await page.getByTestId('ctx-sel-paste').click()
    await expect(page.getByTestId('floating-paste-overlay')).toBeVisible()
    await page.keyboard.press('Shift+ArrowRight')
    await page.getByTestId('floating-paste-apply').click()
    await expect(page.getByTestId('floating-paste-overlay')).toHaveCount(0)
    await expectPixel(page, 10, 2, RED)
    await expectPixel(page, 12, 4, RED)
    await expectPixel(page, 2, 2, PAPER)

    // Clear removes pixels inside active selection
    await dragPixels(page, { x: 10, y: 2 }, { x: 12, y: 4 })
    await page.getByTestId('sel-clear').click()
    await expectPixel(page, 10, 2, PAPER)
    await expectPixel(page, 12, 4, PAPER)
    await expectPixel(page, 12, 12, BLUE)
  })

  test('preserves semi-transparent rgba8 alpha roundtrip and Clipboard v2 localStorage persistence', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 800 })
    await openEditor(page, {
      colorMode: 'rgba8',
      backgroundKind: 'solid',
      backgroundColor: '#ffffff',
    })

    // Pick #e5484d and set Brush Opacity to 50% in unified PropertiesPanel
    await page.getByTestId('active-color').fill('#e5484d')
    await page.keyboard.press('Escape')
    await page.getByTestId('props-brush-opacity-num').fill('50')
    await page.getByTestId('props-brush-opacity-num').press('Enter')

    // Paint semi-transparent pixel at (4,4)
    await clickPixel(page, 4, 4)
    const semiRed = await readPixel(page, 4, 4)
    // Composited over white background: red stays high, green/blue are ~50% blended (not opaque 72/77, not white 255)
    expect(semiRed[0]).toBeGreaterThan(230)
    expect(semiRed[1]).toBeGreaterThan(140)
    expect(semiRed[1]).toBeLessThan(200)
    expect(semiRed[2]).toBeGreaterThan(140)
    expect(semiRed[2]).toBeLessThan(200)

    // Copy (3,3)..(5,5)
    await page.getByTestId('tool-selection').click()
    await dragPixels(page, { x: 3, y: 3 }, { x: 5, y: 5 })
    await page.getByTestId('sel-copy').click()

    // Assert persisted Clipboard v2 payload preserves rgba8 colorMode and origin coordinates
    const persisted = await page.evaluate(() => {
      const raw = window.localStorage.getItem('pxlb.studio.clipboard.v1')
      return raw ? JSON.parse(raw) : null
    })
    expect(persisted).not.toBeNull()
    expect(persisted.version).toBe(2)
    expect(persisted.colorMode).toBe('rgba8')
    expect(persisted.originX).toBe(3)
    expect(persisted.originY).toBe(3)
    expect(typeof persisted.rgbaBase64).toBe('string')
    expect(persisted.rgbaBase64.length).toBeGreaterThan(0)

    // Paste and shift +8px right -> commit with Apply -> verify exact semi-transparent blend parity at (12,4)
    await page.getByTestId('sel-deselect').click()
    await page.getByTestId('sel-paste').click()
    await expect(page.getByTestId('floating-paste-overlay')).toBeVisible()
    await page.keyboard.press('Shift+ArrowRight')
    await page.getByTestId('floating-paste-apply').click()
    await expect(page.getByTestId('floating-paste-overlay')).toHaveCount(0)

    const pastedSemiRed = await readPixel(page, 12, 4)
    expect(pastedSemiRed).toEqual(semiRed)
    expect(await readPixel(page, 4, 4)).toEqual(semiRed)
  })

  test.describe('mobile touch selection clipboard & floating paste', () => {
    test.use({ hasTouch: true })

    test('adapts selection actions and floating paste toolbar cleanly on mobile viewport without horizontal overflow', async ({
      page,
    }) => {
      await page.setViewportSize({ width: 390, height: 844 })
      await openEditor(page)

      // Paint red pixels via touch tap
      await page.getByTestId('active-color').fill('#e5484d')
      await page.keyboard.press('Escape')
      const p1 = await pixelCenter(page, 3, 3)
      const p2 = await pixelCenter(page, 4, 3)
      await page.touchscreen.tap(p1.x, p1.y)
      await page.touchscreen.tap(p2.x, p2.y)
      await expectPixel(page, 3, 3, RED)
      await expectPixel(page, 4, 3, RED)

      // Switch to selection tool (does not auto-cover canvas) & drag box selection
      await page.getByTestId('tool-selection').tap()
      await expect(page.getByTestId('mobile-bottom-sheet')).toHaveCount(0)
      await dragPixels(page, { x: 3, y: 3 }, { x: 4, y: 4 })

      // Duplicate via unified Tools bottom sheet -> floating paste toolbar and overlay appear without page overflow
      await page.getByTestId('mobile-tab-tools').tap()
      await expect(page.getByTestId('selection-options-panel')).toBeVisible()
      await page.getByTestId('sel-duplicate').tap()
      await page.getByTestId('mobile-sheet-collapse').tap()
      await expect(page.getByTestId('floating-paste-overlay')).toBeVisible()
      await expect(page.getByTestId('floating-paste-toolbar')).toBeVisible()

      const overflowDuringPaste = await page.evaluate(() => {
        const doc = document.documentElement
        const toolbar = document
          .querySelector<HTMLElement>('[data-testid="floating-paste-toolbar"]')!
          .getBoundingClientRect()
        return {
          overflowX: doc.scrollWidth - doc.clientWidth,
          toolbarLeft: toolbar.left,
          toolbarRight: toolbar.right,
        }
      })
      expect(overflowDuringPaste.overflowX).toBeLessThanOrEqual(1)
      expect(overflowDuringPaste.toolbarLeft).toBeGreaterThanOrEqual(0)
      expect(overflowDuringPaste.toolbarRight).toBeLessThanOrEqual(391)

      // Drag floating paste move area horizontally using pointer steps & commit via Apply tap
      const startMove = await pixelCenter(page, 3, 3)
      const endMove = await pixelCenter(page, 9, 3)
      await page.mouse.move(startMove.x, startMove.y)
      await page.mouse.down()
      await page.mouse.move(endMove.x, endMove.y, { steps: 8 })
      await page.mouse.up()

      await page.getByTestId('floating-paste-apply').tap()
      await expect(page.getByTestId('floating-paste-overlay')).toHaveCount(0)
      await expectPixel(page, 9, 3, RED)
      await expectPixel(page, 3, 3, RED)

      // Mobile tools sheet exposes unified SelectionInspectorContent cleanly
      await page.getByTestId('mobile-tab-tools').tap()
      await expect(page.getByTestId('mobile-bottom-sheet')).toBeVisible()
      await expect(page.getByTestId('sel-copy')).toBeVisible()
      await expect(page.getByTestId('sel-duplicate')).toBeVisible()
      const overflowWithSheet = await page.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
      )
      expect(overflowWithSheet).toBeLessThanOrEqual(1)
    })
  })
})
