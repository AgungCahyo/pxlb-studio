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
  await expect(page.getByTestId('settings-tab-canvas')).toHaveText('Kanvas')
  await expect(page.getByTestId('settings-tab-drawing')).toHaveText('Menggambar')
  await expect(page.getByTestId('settings-tab-animation')).toHaveText('Animasi')
  await expect(page.getByTestId('settings-tab-features')).toHaveText('Fitur')
  await expect(page.getByTestId('settings-tab-keyboard')).toHaveText('Papan Ketik')
  await expect(page.getByTestId('settings-dialog')).toHaveAttribute('aria-label', 'Pengaturan ruang kerja')
  await expect(page.getByTestId('settings')).toHaveAttribute('aria-label', 'Pengaturan')
  await expect(page.getByTestId('tool-brush')).toHaveAttribute('aria-label', /Kuas/)
  await expect(page.getByTestId('tool-liquify')).toHaveAttribute('aria-label', /Cairkan/)
  await expect(page.getByTestId('settings-language-note')).toContainText('Bahasa ini dipakai')
  await expect(page.getByTestId('status-size')).toContainText('KANVAS')
  await expect(page.getByTestId('status-zoom')).toContainText('SKALA')
  await expect(page.locator('html')).toHaveAttribute('lang', 'id')
  await expect
    .poll(async () => page.evaluate(() => window.localStorage.getItem('pxlb.studio.prefs.v1') ?? ''))
    .toContain('"uiLanguage":"id"')

  // Verify Canvas tab & Export Studio & Gallery & New Document are localized in Indonesian
  await page.getByTestId('settings-tab-canvas').click()
  await expect(page.getByTestId('settings-dialog')).toContainText('Grid piksel')
  await page.getByTestId('settings').click()

  await page.getByTestId('new-document').click()
  await expect(page.getByTestId('new-create')).toHaveText('Buat')
  await page.getByTestId('new-document').click()

  await page.getByTestId('export-studio').click()
  const exportModal = page.getByTestId('export-modal')
  await expect(exportModal.getByRole('button', { name: 'Animasi' })).toBeVisible()
  await exportModal.getByRole('button', { name: 'Animasi' }).click()
  await expect(page.getByTestId('export-animation-download')).toHaveText('Unduh GIF')
  await exportModal.getByRole('button', { name: 'Tutup studio ekspor' }).click()

  await page.getByTestId('back').click()
  const gallery = page.getByTestId('gallery-overlay')
  await expect(gallery.getByRole('heading', { name: 'Galeri' })).toBeVisible()
  await gallery.getByRole('button', { name: 'Kanvas' }).click()

  // Verify corner toggles, SelectionOptionsBar, and localized toast notifications in Indonesian
  await expect(page.getByTestId('toggle-symmetry')).toHaveAttribute('aria-label', 'Simetri')
  await expect(page.getByTestId('toggle-reference')).toHaveAttribute('aria-label', 'Gambar referensi')
  await page.getByTestId('tool-selection').click()
  await expect(page.getByTestId('selection-options-panel')).toBeVisible()
  await expect(page.getByTestId('sel-type-ellipse')).toContainText('Elips')
  await page.getByTestId('sel-type-ellipse').click()
  await expect(page.locator('.toast-banner')).toContainText('Seleksi: Elips')

  await page.reload()
  await expect(page.getByTestId('editor-canvas')).toBeVisible()
  await expect(page.locator('html')).toHaveAttribute('lang', 'id')
  await expect(page.getByTestId('settings')).toHaveAttribute('aria-label', 'Pengaturan')
  await expect(page.getByTestId('status-size')).toContainText('KANVAS')
  await page.getByTestId('settings').click()
  await page.getByTestId('settings-tab-general').click()
  await expect(page.getByTestId('settings-language')).toHaveValue('id')

  // Verify Thai and Traditional Chinese locales also localize chrome & corner toggles
  await page.getByTestId('settings-language').selectOption('th')
  await expect(page.locator('html')).toHaveAttribute('lang', 'th')
  await expect(page.getByTestId('settings-tab-general')).toHaveText('ทั่วไป')
  await expect(page.getByTestId('toggle-symmetry')).toHaveAttribute('aria-label', 'สมมาตร')

  await page.getByTestId('settings-language').selectOption('zh-Hant')
  await expect(page.locator('html')).toHaveAttribute('lang', 'zh-Hant')
  await expect(page.getByTestId('settings-tab-general')).toHaveText('一般')
  await expect(page.getByTestId('toggle-symmetry')).toHaveAttribute('aria-label', '對稱')

  await page.getByTestId('settings-language').selectOption('en')
  await expect(page.getByTestId('settings-tab-general')).toHaveText('General')
  await expect(page.getByTestId('settings')).toHaveAttribute('aria-label', 'Settings')
  await expect(page.getByTestId('status-size')).toContainText('CANVAS')
  await expect(page.locator('html')).toHaveAttribute('lang', 'en')
})
