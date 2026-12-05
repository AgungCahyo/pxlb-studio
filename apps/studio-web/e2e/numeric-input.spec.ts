import { expect, test } from '@playwright/test'
import { openEditor } from './helpers'

async function replaceField(page: import('@playwright/test').Page, testId: string, digits: string) {
  const field = page.getByTestId(testId)
  await field.click()
  await page.keyboard.press('Control+A')
  await page.keyboard.press('Backspace')
  for (const digit of digits) {
    await page.keyboard.type(digit)
  }
  return field
}

test.describe('numeric draft entry', () => {
  test('canvas size accepts a first digit below 8 and commits only a finished value', async ({ page }) => {
    await openEditor(page)
    await page.getByTestId('new-document').click()
    const width = await replaceField(page, 'new-width', '1')
    await expect(width).toHaveValue('1')
    await page.keyboard.type('6')
    await expect(width).toHaveValue('16')

    await page.getByTestId('new-width').fill('4')
    await page.getByTestId('new-height').fill('4')
    await page.getByTestId('new-create').click()
    await expect(page.getByTestId('status-message')).toContainText('Minimum is 8')
    await expect(page.getByTestId('status-size')).toContainText('CANVAS 32 × 32')

    await page.getByTestId('new-width').fill('')
    await page.getByTestId('new-create').click()
    await expect(page.getByTestId('status-message')).toContainText('Enter a number')
    await expect(page.getByTestId('status-size')).toContainText('CANVAS 32 × 32')

    await page.getByTestId('new-width').fill('16.5')
    await page.getByTestId('new-height').fill('16')
    await page.getByTestId('new-create').click()
    await expect(page.getByTestId('status-message')).toContainText('whole number')
    await expect(page.getByTestId('status-size')).toContainText('CANVAS 32 × 32')

    await page.getByTestId('new-width').fill('-16')
    await page.getByTestId('new-create').click()
    await expect(page.getByTestId('status-message')).toContainText('Minimum is 8')

    await page.getByTestId('new-width').fill('99999')
    await page.getByTestId('new-create').click()
    await expect(page.getByTestId('status-message')).toContainText('Maximum is')
    await expect(page.getByTestId('status-size')).toContainText('CANVAS 32 × 32')

    await page.getByTestId('new-width').click()
    await page.keyboard.press('Control+A')
    await page.keyboard.insertText('nope')
    await page.getByTestId('new-create').click()
    await expect(page.getByTestId('status-message')).toContainText('Enter a number')

    await page.getByTestId('new-width').fill('16')
    await page.getByTestId('new-height').fill('32')
    await page.getByTestId('new-create').click()
    await expect(page.getByTestId('status-size')).toContainText('CANVAS 16 × 32')
  })

  test('resize replaces 8 with 16 or 32 and refuses an unfinished value', async ({ page }) => {
    await openEditor(page)
    await page.getByTestId('additional-tools').click()
    await page.getByRole('button', { name: 'Resize Canvas', exact: true }).click()
    await page.getByTestId('resize-width').fill('8')
    await page.getByTestId('resize-height').fill('8')
    await page.getByTestId('resize-apply').click()
    await expect(page.getByTestId('status-size')).toContainText('CANVAS 8 × 8')

    await page.getByTestId('additional-tools').click()
    await page.getByRole('button', { name: 'Resize Canvas', exact: true }).click()
    const width = await replaceField(page, 'resize-width', '1')
    await expect(width).toHaveValue('1')
    await page.keyboard.type('6')
    await expect(width).toHaveValue('16')
    await page.keyboard.press('Enter')
    await expect(page.getByTestId('status-size')).toContainText('CANVAS 16 × 8')

    await page.getByTestId('additional-tools').click()
    await page.getByRole('button', { name: 'Resize Canvas', exact: true }).click()
    await replaceField(page, 'resize-width', '32')
    await page.getByTestId('resize-width').blur()
    await expect(page.getByTestId('status-size')).toContainText('CANVAS 16 × 8')
    await page.getByTestId('resize-apply').click()
    await expect(page.getByTestId('status-size')).toContainText('CANVAS 32 × 8')

    await page.getByTestId('additional-tools').click()
    await page.getByRole('button', { name: 'Resize Canvas', exact: true }).click()
    await page.getByTestId('resize-width').fill('3')
    await page.getByTestId('resize-width').blur()
    await expect(page.getByTestId('resize-width')).toHaveAttribute('data-numeric-error', 'Minimum is 8')
    await page.getByTestId('resize-apply').click()
    await expect(page.getByTestId('resize-limit-error')).toContainText('Minimum is 8')
    await expect(page.getByTestId('status-size')).toContainText('CANVAS 32 × 8')
  })

  test('frame duration does not commit a digit below 20', async ({ page }) => {
    await openEditor(page)
    const duration = page.getByRole('textbox', { name: 'Frame duration ms' })
    await duration.click()
    await page.keyboard.press('Control+A')
    await page.keyboard.type('1')
    await expect(duration).toHaveValue('1')
    await duration.blur()
    await expect(duration).toHaveAttribute('data-numeric-error', 'Minimum is 20')
    await expect(page.getByTestId('status-message')).not.toContainText('Frame duration 1ms')

    await duration.click()
    await page.keyboard.press('Control+A')
    await page.keyboard.type('3')
    await page.keyboard.type('2')
    await page.keyboard.press('Enter')
    await expect(page.getByTestId('status-message')).toContainText('Frame duration 32ms')
  })

  test('a phone-width viewport still uses a numeric keyboard and accepts 16', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 })
    await openEditor(page)
    await page.getByTestId('mobile-more-btn').click()
    await page.getByTestId('new-document').click()
    const width = page.getByTestId('new-width')
    await expect(width).toHaveAttribute('inputmode', 'numeric')
    await width.click()
    await page.keyboard.press('Control+A')
    await page.keyboard.type('1')
    await expect(width).toHaveValue('1')
    await page.keyboard.type('6')
    await expect(width).toHaveValue('16')
    await page.getByTestId('new-height').fill('16')
    await page.getByTestId('new-create').click()
    await expect(page.getByTestId('editor-canvas')).toHaveAttribute('data-doc-width', '16')
    await expect(page.getByTestId('editor-canvas')).toHaveAttribute('data-doc-height', '16')
  })
})
