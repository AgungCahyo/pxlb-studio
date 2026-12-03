import { expect, test, type Page } from '@playwright/test'
import { openEditor } from './helpers'

async function themeToken(page: Page, name: string): Promise<string> {
  return page.getByTestId('studio-root').evaluate((el, token) => {
    return getComputedStyle(el).getPropertyValue(token).trim().toLowerCase()
  }, name)
}

async function setThemeColor(page: Page, key: string, hex: string): Promise<void> {
  await page.getByTestId(`theme-color-${key}`).click()
  await page.getByRole('textbox', { name: 'Hex color' }).fill(hex)
  await page.getByTestId(`theme-color-${key}`).click()
  await expect(page.getByTestId('color-picker-modal')).toHaveCount(0)
}

test('UIW-THM-004: editing a color clones that preset into Custom', async ({ page }) => {
  await openEditor(page)
  await page.getByTestId('settings').click()
  await page.getByTestId('settings-tab-appearance').click()
  const theme = page.getByLabel('Studio theme')
  await expect(theme).toHaveValue('retro-dark')

  await setThemeColor(page, 'accent', '#00ff00')
  await expect(theme).toHaveValue('custom')
  expect(await themeToken(page, '--accent')).toBe('#00ff00')
  await expect(page.getByTestId('studio-root')).toHaveClass(/theme-custom/)

  await theme.selectOption('pixquare-classic')
  expect(await themeToken(page, '--accent')).toBe('#e05336')
  expect(await themeToken(page, '--panel')).toBe('#c6cbd2')
  await expect(page.getByTestId('studio-root')).toHaveClass(/theme-pixquare-classic/)

  await setThemeColor(page, 'panel', '#ff00ff')
  await expect(theme).toHaveValue('custom')
  expect(await themeToken(page, '--panel')).toBe('#ff00ff')
  expect(await themeToken(page, '--text')).toBe('#16181c')
  expect(await themeToken(page, '--accent')).toBe('#e05336')

  await theme.selectOption('retro-dark')
  expect(await themeToken(page, '--accent')).toBe('#ff6b45')
  expect(await themeToken(page, '--panel')).toBe('#161a20')

  await theme.selectOption('custom')
  expect(await themeToken(page, '--panel')).toBe('#ff00ff')
  expect(await themeToken(page, '--accent')).toBe('#e05336')

  await expect
    .poll(async () => page.evaluate(() => window.localStorage.getItem('pxlb.studio.prefs.v1') ?? ''))
    .toContain('"theme":"custom"')

  await page.reload()
  await expect(page.getByTestId('editor-canvas')).toBeVisible()
  expect(await themeToken(page, '--panel')).toBe('#ff00ff')
  await page.getByTestId('settings').click()
  await page.getByTestId('settings-tab-appearance').click()
  await expect(page.getByLabel('Studio theme')).toHaveValue('custom')

  await page.getByTestId('theme-custom-reset').click()
  expect(await themeToken(page, '--accent')).toBe('#ff6b45')
  expect(await themeToken(page, '--panel')).toBe('#161a20')
  await expect(page.getByLabel('Studio theme')).toHaveValue('custom')

  await setThemeColor(page, 'text', '#111111')
  const scheme = await page.getByTestId('studio-root').evaluate((el) => getComputedStyle(el).colorScheme)
  expect(scheme).toContain('light')

  // Opening a second StudioColorField closes the first picker and moves the unique anchor
  await page.getByTestId('theme-color-bg').click()
  await expect(page.getByTestId('color-picker-modal')).toHaveCount(1)
  await expect(page.getByTestId('theme-color-bg')).toHaveAttribute('data-color-anchor', /.+/)
  await page.getByTestId('theme-color-accent').click()
  await expect(page.getByTestId('color-picker-modal')).toHaveCount(1)
  await expect(page.getByTestId('theme-color-bg')).not.toHaveAttribute('data-color-anchor')
  await expect(page.getByTestId('theme-color-accent')).toHaveAttribute('data-color-anchor', /.+/)
})
