import { expect, test } from '@playwright/test'
import { openEditor } from './helpers'

test('UIW-LOC-001: a language choice changes the studio chrome and persists', async ({ page }) => {
  await openEditor(page)
  await page.getByTestId('settings').click()
  await page.getByTestId('settings-tab-general').click()

  const language = page.getByTestId('settings-language')
  await expect(language.locator('option')).toHaveCount(15)
  await language.selectOption('en')
  await expect(page.getByTestId('settings-tab-general')).toHaveText('General')
  await expect(page.getByTestId('settings')).toHaveAttribute('aria-label', 'Settings')
  await expect(page.locator('html')).toHaveAttribute('lang', 'en')

  await language.selectOption('id')
  await expect(page.getByTestId('settings-tab-general')).toHaveText('Umum')
  await expect(page.getByTestId('settings-dialog')).toHaveAttribute('aria-label', 'Pengaturan ruang kerja')
  await expect(page.getByTestId('settings')).toHaveAttribute('aria-label', 'Pengaturan')
  await expect(page.getByTestId('tool-brush')).toHaveAttribute('aria-label', /Kuas/)
  await expect(page.getByTestId('settings-language-note')).toContainText('Bahasa ini dipakai')
  await expect(page.locator('html')).toHaveAttribute('lang', 'id')
  await expect
    .poll(async () => page.evaluate(() => window.localStorage.getItem('pxlb.studio.prefs.v1') ?? ''))
    .toContain('"uiLanguage":"id"')

  await page.reload()
  await expect(page.getByTestId('editor-canvas')).toBeVisible()
  await expect(page.locator('html')).toHaveAttribute('lang', 'id')
  await expect(page.getByTestId('settings')).toHaveAttribute('aria-label', 'Pengaturan')
  await page.getByTestId('settings').click()
  await page.getByTestId('settings-tab-general').click()
  await expect(page.getByTestId('settings-language')).toHaveValue('id')

  await page.getByTestId('settings-language').selectOption('en')
  await expect(page.getByTestId('settings-tab-general')).toHaveText('General')
  await expect(page.getByTestId('settings')).toHaveAttribute('aria-label', 'Settings')
  await expect(page.locator('html')).toHaveAttribute('lang', 'en')
})
