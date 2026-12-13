import { expect, test } from '@playwright/test'
import { openEditor } from './helpers'

test('UIW-LOC-001: a language choice changes the studio chrome and persists', async ({ page }) => {
  await openEditor(page)
  await page.getByTestId('settings').click()
  await page.getByTestId('settings-tab-appearance').click()

  const language = page.getByTestId('settings-language')
  await expect(language.locator('option')).toHaveCount(15)
  await language.selectOption('en')
  await expect(page.getByTestId('settings-tab-appearance')).toHaveText('Appearance')
  await expect(page.getByTestId('settings')).toHaveAttribute('aria-label', 'Settings')
  await expect(page.locator('html')).toHaveAttribute('lang', 'en')

  await language.selectOption('id')
  await expect(page.getByTestId('settings-tab-appearance')).toHaveText('Tampilan')
  await expect(page.getByTestId('settings-tab-workspace')).toHaveText('Ruang Kerja')
  await expect(page.getByTestId('settings-tab-input')).toHaveText('Input & Alat')
  await expect(page.getByTestId('settings-tab-shortcuts')).toHaveText('Pintasan')
  await expect(page.getByTestId('settings-tab-storage')).toHaveText('Penyimpanan & Cadangan')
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

  // Verify Workspace tab & Export Studio & Gallery & New Document are localized in Indonesian
  await page.getByTestId('settings-tab-workspace').click()
  await expect(page.getByTestId('settings-dialog')).toContainText('Ambang zoom kisi')
  await page.getByTestId('settings').click()

  await page.getByTestId('new-document').click()
  await expect(page.getByTestId('new-create')).toHaveText('Buat')
  await page.getByTestId('new-document').click()

  await page.getByTestId('export-studio').click()
  const exportModal = page.getByTestId('export-modal')
  await expect(exportModal.getByRole('tab', { name: 'Animasi' })).toBeVisible()
  await exportModal.getByRole('tab', { name: 'Animasi' }).click()
  await expect(page.getByTestId('export-animation-download')).toHaveText('Unduh GIF')
  await exportModal.getByRole('button', { name: 'Tutup studio ekspor' }).click()

  await page.getByTestId('back').click()
  const gallery = page.getByTestId('gallery-overlay')
  await expect(gallery.getByRole('heading', { name: 'Galeri' })).toBeVisible()
  await gallery.getByRole('button', { name: 'Kanvas' }).click()

  // Verify WorkspacePanelsPopover, SelectionOptionsBar, and localized toast notifications in Indonesian
  await page.getByTestId('workspace-panels-btn').click()
  await expect(page.getByTestId('view-toggle-symmetry')).toContainText('Simetri')
  await expect(page.getByTestId('panel-row-reference')).toContainText('Referensi')
  await page.getByTestId('workspace-panel-manager-close').click()
  await page.getByTestId('tool-selection').click()
  await expect(page.getByTestId('selection-options-panel')).toBeVisible()
  await expect(page.getByTestId('sel-type-ellipse')).toContainText('Elips')
  await page.getByTestId('sel-type-ellipse').click()
  await expect(page.locator('.toast-banner')).toContainText('Seleksi: Elips')

  // Verify Effects panel & Tilemap workspace localization in Indonesian
  await page.getByTestId('open-effects-panel').click()
  const fxPanel = page.getByTestId('effects-panel')
  await expect(fxPanel).toBeVisible()
  await page.getByTestId('fx-cat-shadow').click()
  await page.getByTestId('fx-add-drop-shadow').click()
  await expect(page.getByTestId('fx-bake-0')).toHaveText('Terapkan')
  await expect(fxPanel).toContainText('Sertakan saat ekspor')
  await page.keyboard.press('Escape')
  await expect(fxPanel).toHaveCount(0)

  const tmMode = page.getByTestId('view-mode-tilemap')
  if (!(await tmMode.isVisible())) {
    await page.getByTestId('editor-mode-trigger').click()
  }
  await tmMode.click()
  await expect(page.getByTestId('tm-ws-root')).toBeVisible()
  await expect(page.getByTestId('tm-ws-tool-brush')).toHaveAttribute('aria-label', /Kuas/)
  await expect(page.getByTestId('tm-ws-anim-play')).toHaveAttribute('aria-label', 'Putar ubin animasi')

  const twoDMode = page.getByTestId('view-mode-2d')
  if (!(await twoDMode.isVisible())) {
    await page.getByTestId('editor-mode-trigger').click()
  }
  await twoDMode.click()

  await page.reload()
  await expect(page.getByTestId('editor-canvas')).toBeVisible()
  await expect(page.locator('html')).toHaveAttribute('lang', 'id')
  await expect(page.getByTestId('settings')).toHaveAttribute('aria-label', 'Pengaturan')
  await expect(page.getByTestId('status-size')).toContainText('KANVAS')
  await page.getByTestId('settings').click()
  await page.getByTestId('settings-tab-appearance').click()
  await expect(page.getByTestId('settings-language')).toHaveValue('id')

  // Verify Thai and Traditional Chinese locales also localize chrome & panel manager
  await page.getByTestId('settings-language').selectOption('th')
  await expect(page.locator('html')).toHaveAttribute('lang', 'th')
  await expect(page.getByTestId('settings-tab-appearance')).toHaveText('รูปลักษณ์')
  await page.getByTestId('workspace-panels-btn').click()
  await expect(page.getByTestId('view-toggle-symmetry')).toContainText('สมมาตร')
  await page.getByTestId('settings').click()
  await page.getByTestId('settings-language').selectOption('zh-Hant')
  await expect(page.locator('html')).toHaveAttribute('lang', 'zh-Hant')
  await expect(page.getByTestId('settings-tab-appearance')).toHaveText('外觀')
  await page.getByTestId('workspace-panels-btn').click()
  await expect(page.getByTestId('view-toggle-symmetry')).toContainText('對稱')
  await page.getByTestId('workspace-panel-manager-close').click()
  await page.getByTestId('settings').click()

  await page.getByTestId('settings-language').selectOption('en')
  await expect(page.getByTestId('settings-tab-appearance')).toHaveText('Appearance')
  await expect(page.getByTestId('settings')).toHaveAttribute('aria-label', 'Settings')
  await expect(page.getByTestId('status-size')).toContainText('CANVAS')
  await expect(page.locator('html')).toHaveAttribute('lang', 'en')
})

test('UIW-LOC-002: portal footer switcher translates landing, legal, feedback flow, create-project, dashboard, and recent cards cleanly', async ({
  page,
}) => {
  await page.goto('/')
  const switcher = page.getByTestId('portal-language-select')
  await expect(switcher).toBeVisible()
  await expect(switcher.locator('option')).toHaveCount(15)

  await switcher.selectOption('ja')
  await expect(page.locator('html')).toHaveAttribute('lang', 'ja')
  await expect(page.getByTestId('landing-start-creating')).toHaveText('制作を始める')
  await expect(page.getByTestId('footer-link-privacy')).toHaveText('プライバシー')

  // Verify Preview Feedback section & validation messages localize cleanly in Japanese on mobile too
  await page.setViewportSize({ width: 390, height: 844 })
  await expect(page.getByTestId('landing-feedback-section')).toContainText('フィードバックを送信')
  await page.getByTestId('feedback-submit-btn').click()
  await expect(page.getByTestId('feedback-validation-alert')).toContainText('送信前に赤枠の必須項目をご確認ください：')
  await expect(page.getByTestId('feedback-validation-alert')).toContainText('短い概要を入力してください。')
  const jaOverflow = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    clientWidth: document.documentElement.clientWidth,
  }))
  expect(jaOverflow.scrollWidth).toBeLessThanOrEqual(jaOverflow.clientWidth)
  await page.setViewportSize({ width: 1440, height: 900 })

  await page.getByTestId('footer-link-privacy').click()
  await expect(page).toHaveURL(/\/privacy$/)
  await expect(page.getByTestId('legal-page-privacy')).toContainText('プライバシーポリシー')
  await expect(page.getByTestId('legal-dates')).toContainText('December 1, 2026')

  await page.goto('/')
  await page.getByTestId('portal-language-select').selectOption('id')
  await expect(page.locator('html')).toHaveAttribute('lang', 'id')
  await expect(page.getByTestId('landing-start-creating')).toHaveText('Mulai Berkarya')
  await expect(page.getByTestId('landing-feedback-section')).toContainText('Kirim kritik jujur, laporan bug, atau catatan alur kerja.')
  await page.getByTestId('feedback-submit-btn').click()
  await expect(page.getByTestId('feedback-validation-alert')).toContainText('Harap perbaiki kolom yang ditandai sebelum mengirim:')

  await page.getByTestId('landing-start-creating').click()
  await page.getByTestId('onboarding-continue-guest').click()
  await page.getByTestId('onboarding-finish').click()
  await expect(page).toHaveURL(/\/dashboard$/)
  await expect(page.getByTestId('dashboard-create-project')).toHaveText('+ Buat Proyek Baru')

  await page.getByTestId('dashboard-create-project').click()
  await expect(page).toHaveURL(/\/new$/)
  await expect(page.getByTestId('create-project-submit')).toHaveText('Buat & Buka Editor')
  await page.getByTestId('create-project-name').fill('Proyek Uji')
  await page.getByTestId('create-project-submit').click()
  await expect(page).toHaveURL(/\/editor\?project=/)
  await expect(page.getByTestId('status-size')).toContainText('KANVAS')

  await page.getByTestId('save-project').click()
  await page.getByTestId('back').click()
  await expect(page).toHaveURL(/\/dashboard$/)

  const recentCard = page.locator('.dashboard-recent-card').first()
  await expect(recentCard).toBeVisible()
  await expect(recentCard).toContainText('Baru saja')

  await recentCard.getByRole('button', { name: /Duplikat Proyek Uji/ }).click()
  await expect(page.locator('.dashboard-recent-card')).toHaveCount(2)

  // Switch back to English via dashboard footer switcher and ensure zero horizontal overflow on mobile
  await page.getByTestId('portal-language-select').selectOption('en')
  await expect(page.getByTestId('dashboard-create-project')).toHaveText('+ Create New Project')

  await page.setViewportSize({ width: 390, height: 844 })
  const overflow = await page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    clientWidth: document.documentElement.clientWidth,
  }))
  expect(overflow.scrollWidth).toBeLessThanOrEqual(overflow.clientWidth)
})


