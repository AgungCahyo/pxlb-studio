import { expect, test } from '@playwright/test'
import { openEditor, toolDialog } from './helpers'

test('tool settings stay compact and the advanced groups still open', async ({ page }) => {
  await openEditor(page)
  await page.getByTestId('additional-tools').click()
  await page.getByRole('button', { name: 'Text Tool' }).click()
  const panel = toolDialog(page, 'Text')
  await expect(panel.getByText('Rendering')).toBeVisible()
  await expect(panel.getByText('Anti-aliasing')).toBeHidden()
  await panel.getByText('Rendering').click()
  await panel.getByText('Anti-aliasing').click()
  await expect(panel.getByText('Alpha Threshold')).toHaveCount(0)
  const textBox = await panel.boundingBox()
  expect(textBox).not.toBeNull()
  expect(textBox!.width).toBeLessThanOrEqual(320)

  await page.getByTestId('additional-tools').click()
  await page.getByRole('button', { name: 'Outline FX' }).click()
  const outline = toolDialog(page, 'Outline')
  await expect(outline.getByRole('button', { name: '+ Ignore' })).toBeHidden()
  await outline.getByText('Ignore colors').click()
  await expect(outline.getByRole('button', { name: '+ Ignore' })).toBeVisible()

  await page.getByTestId('additional-tools').click()
  await page.getByRole('button', { name: 'Levels' }).click()
  const histogram = await page.locator('.levels-histogram').boundingBox()
  expect(histogram).not.toBeNull()
  expect(histogram!.height).toBeLessThanOrEqual(44)
  await expect(page.getByLabel('Levels output black')).toBeVisible()

  await page.getByTestId('additional-tools').click()
  await page.getByRole('button', { name: 'Post-FX' }).click()
  await page.getByRole('button', { name: '+ CRT' }).click()
  const card = page.locator('.fx-card').first()
  await expect(card).toBeVisible()
  const background = await card.evaluate((element) => getComputedStyle(element).backgroundColor)
  expect(background).toBe('rgba(0, 0, 0, 0)')
})
