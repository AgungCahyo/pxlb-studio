import { expect, test } from '@playwright/test'
import { openEditor } from './helpers'

test.describe('Active Tool Rail Micro-Animation', () => {
  test('desktop tool rail triggers scaling and highlight animations on selection and honors reduced motion', async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 800 })
    await openEditor(page)

    const eraserBtn = page.getByTestId('tool-eraser')
    const baseMetrics = await eraserBtn.evaluate((el) => {
      const cs = getComputedStyle(el)
      return {
        animationName: cs.animationName,
        transitionProperty: cs.transitionProperty,
        rect: el.getBoundingClientRect(),
      }
    })
    expect(baseMetrics.animationName).toBe('none')
    expect(baseMetrics.transitionProperty).toContain('transform')

    await eraserBtn.click()
    await expect(eraserBtn).toHaveAttribute('aria-pressed', 'true')

    const activeMetrics = await eraserBtn.evaluate((el) => {
      const cs = getComputedStyle(el)
      const afterCs = getComputedStyle(el, '::after')
      const iconEl = el.querySelector<HTMLElement>('.icon')
      const iconCs = iconEl ? getComputedStyle(iconEl) : null
      return {
        animationName: cs.animationName,
        animationDuration: cs.animationDuration,
        afterAnimationName: afterCs.animationName,
        afterAnimationDuration: afterCs.animationDuration,
        iconAnimationName: iconCs?.animationName ?? null,
      }
    })

    expect(activeMetrics.animationName).toBe('tool-select-pop')
    expect(activeMetrics.animationDuration).toBe('0.19s')
    expect(activeMetrics.afterAnimationName).toBe('tool-select-highlight')
    expect(activeMetrics.afterAnimationDuration).toBe('0.2s')
    expect(activeMetrics.iconAnimationName).toBe('tool-icon-pop')

    // Settled bounding box stays aligned with initial resting size
    await page.waitForTimeout(240)
    const settledRect = await eraserBtn.evaluate((el) => el.getBoundingClientRect())
    expect(settledRect.width).toBeCloseTo(baseMetrics.rect.width, 1)
    expect(settledRect.height).toBeCloseTo(baseMetrics.rect.height, 1)

    // Reduced motion disables scale/highlight animations and transitions
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await page.getByTestId('tool-fill').click()
    const fillBtn = page.getByTestId('tool-fill')
    await expect(fillBtn).toHaveAttribute('aria-pressed', 'true')
    const reducedMetrics = await fillBtn.evaluate((el) => {
      const cs = getComputedStyle(el)
      const afterCs = getComputedStyle(el, '::after')
      return {
        animationName: cs.animationName,
        transitionProperty: cs.transitionProperty,
        afterAnimationName: afterCs.animationName,
      }
    })
    expect(reducedMetrics.animationName).toBe('none')
    expect(reducedMetrics.transitionProperty).toBe('none')
    expect(reducedMetrics.afterAnimationName).toBe('none')
  })

  test.describe('mobile toolstrip micro-animation', () => {
    test.use({ hasTouch: true })

    test('mobile tool rail triggers scaling and highlight animations while preserving touch target size', async ({
      page,
    }) => {
      await page.setViewportSize({ width: 390, height: 844 })
      await openEditor(page)

      const fillBtn = page.getByTestId('tool-fill')
      await fillBtn.tap()
      await expect(fillBtn).toHaveAttribute('aria-pressed', 'true')

      const metrics = await fillBtn.evaluate((el) => {
        const cs = getComputedStyle(el)
        const afterCs = getComputedStyle(el, '::after')
        return {
          animationName: cs.animationName,
          afterAnimationName: afterCs.animationName,
        }
      })

      expect(metrics.animationName).toBe('tool-select-pop')
      expect(metrics.afterAnimationName).toBe('tool-select-highlight')

      await page.waitForTimeout(240)
      const settledBox = await fillBtn.boundingBox()
      expect(settledBox).not.toBeNull()
      expect(settledBox!.width).toBeGreaterThanOrEqual(44)
      expect(settledBox!.height).toBeGreaterThanOrEqual(44)
    })
  })
})
