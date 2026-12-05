import { expect, test } from '@playwright/test'
import { openEditor } from './helpers'

test('UIW-LOC-002: in-app PXLB User Guide opens within studio, shows workflows, jumps sections, searches, cross-links Shortcuts, localizes, and fits mobile touch targets', async ({
  page,
}) => {
  await openEditor(page)
  const initialOrigin = new URL(page.url()).origin

  await page.getByTestId('settings').click()
  await page.getByTestId('settings-tab-appearance').click()

  const userGuideBlock = page.getByTestId('settings-user-guide-block')
  await expect(userGuideBlock).toBeVisible()

  // Main button opens in-app User Guide without any external href
  const mainBtn = page.getByTestId('settings-user-guide-link')
  await expect(mainBtn).toBeVisible()
  expect(await mainBtn.getAttribute('href')).toBeNull()

  const expectedTopics = [
    'tools',
    'gestures',
    'timeline',
    'palette',
    'export',
    'themes',
    'shortcuts',
    'workflows3d',
  ] as const

  for (const topicId of expectedTopics) {
    const topicBtn = page.getByTestId(`settings-user-guide-topic-${topicId}`)
    await expect(topicBtn).toBeVisible()
    expect(await topicBtn.getAttribute('href')).toBeNull()
  }

  // Clicking a topic quick-jump opens the in-app User Guide directly at that topic on the same origin
  await page.getByTestId('settings-user-guide-topic-workflows3d').click()
  await expect(page.getByTestId('user-guide-modal')).toBeVisible()
  expect(new URL(page.url()).origin).toBe(initialOrigin)
  await expect(page.getByTestId('user-guide-section-workflows3d')).toBeVisible()
  await expect(page.getByTestId('user-guide-3d-status')).toBeVisible()
  await expect(page.getByTestId('user-guide-workflow-workflows3d-0')).toBeVisible()

  // Sidebar navigation switches sections cleanly and renders in-topic quick-jump TOC + numbered workflows
  await page.getByTestId('user-guide-nav-themes').click()
  await expect(page.getByTestId('user-guide-section-themes')).toBeVisible()
  await expect(page.getByTestId('user-guide-toc-themes')).toBeVisible()
  await expect(page.getByTestId('user-guide-workflow-themes-0')).toBeVisible()
  await expect(page.getByTestId('user-guide-theme-tree')).toBeVisible()
  await page.getByTestId('user-guide-toc-btn-themes-2').click()
  await expect(page.getByTestId('user-guide-workflow-themes-2')).toBeVisible()

  // In-modal search filters matching sections/articles cleanly and shows empty state on miss
  await page.getByTestId('user-guide-search').fill('RotSprite')
  await expect(page.getByTestId('user-guide-section-tools')).toBeVisible()
  await expect(page.getByTestId('user-guide-section-tools')).toContainText('RotSprite')

  await page.getByTestId('user-guide-search').fill('onion skinning')
  await expect(page.getByTestId('user-guide-section-timeline')).toBeVisible()

  await page.getByTestId('user-guide-search').fill('zzznosuchtopiczzz')
  await expect(page.getByTestId('user-guide-empty')).toBeVisible()
  await page.getByTestId('user-guide-search-clear').click()
  await expect(page.getByTestId('user-guide-section-themes')).toBeVisible()

  // Cross-link from User Guide to Keyboard Shortcuts modal and back to User Guide (Shortcuts topic)
  await page.getByTestId('user-guide-open-shortcuts').click()
  await expect(page.getByTestId('user-guide-modal')).toHaveCount(0)
  await expect(page.getByTestId('shortcuts-reference-modal')).toBeVisible()

  const refGuideBtn = page.getByTestId('shortcuts-ref-user-guide')
  await expect(refGuideBtn).toBeVisible()
  expect(await refGuideBtn.getAttribute('href')).toBeNull()
  await refGuideBtn.click()
  await expect(page.getByTestId('shortcuts-reference-modal')).toHaveCount(0)
  await expect(page.getByTestId('user-guide-modal')).toBeVisible()
  await expect(page.getByTestId('user-guide-section-shortcuts')).toBeVisible()
  await expect(page.getByTestId('user-guide-section-shortcuts-btn')).toBeVisible()
  await page.getByTestId('user-guide-close').click()
  await expect(page.getByTestId('user-guide-modal')).toHaveCount(0)

  // Global Settings Search discovers User guide section
  await page.getByTestId('settings').click()
  await page.getByTestId('settings-search').fill('User guide')
  await expect(page.getByTestId('settings-user-guide-block')).toBeVisible()
  await page.getByTestId('settings-search').fill('')

  // Language switch translates both Settings User Guide block and all User Guide article content (Japanese + Indonesian)
  await page.getByTestId('settings-tab-appearance').click()
  await page.getByTestId('settings-language').selectOption('ja')
  await expect(page.getByTestId('settings-user-guide-block')).toContainText('ユーザーガイド')
  await page.getByTestId('settings-user-guide-link').click()
  await expect(page.getByTestId('user-guide-modal')).toContainText('PXLB Studio ユーザーガイド')
  await expect(page.getByTestId('user-guide-section-tools')).toContainText('左スライダーレール')
  await expect(page.getByTestId('user-guide-section-tools')).not.toContainText('Left Slider Rail')
  await expect(page.getByTestId('user-guide-workflow-tools-0')).toContainText('ワークフロー')
  await page.getByTestId('user-guide-search').fill('オニオンスキン')
  await expect(page.getByTestId('user-guide-section-timeline')).toBeVisible()
  await page.getByTestId('user-guide-close').click()

  await page.getByTestId('settings').click()
  await page.getByTestId('settings-tab-appearance').click()
  await page.getByTestId('settings-language').selectOption('id')
  await page.getByTestId('settings-user-guide-link').click()
  await expect(page.getByTestId('user-guide-section-tools')).toContainText('Rel Penggeser Kiri')
  await expect(page.getByTestId('user-guide-section-tools')).toContainText('Lokasi menu')
  await expect(page.getByTestId('user-guide-section-tools')).toContainText('Tips')
  await expect(page.getByTestId('user-guide-section-tools')).not.toContainText('Left Slider Rail')
  await expect(page.getByTestId('user-guide-workflow-tools-0')).toContainText('Alur kerja')
  await page.getByTestId('user-guide-search').fill('Kulit Bawang')
  await expect(page.getByTestId('user-guide-section-timeline')).toBeVisible()
  await page.getByTestId('user-guide-close').click()

  await page.getByTestId('settings').click()
  await page.getByTestId('settings-tab-appearance').click()
  await page.getByTestId('settings-language').selectOption('system')
  await expect(page.getByTestId('settings-user-guide-block')).toContainText('User guide')

  // Mobile layout check: zero horizontal overflow and >=44px touch targets in Settings and inside User Guide modal
  await page.setViewportSize({ width: 390, height: 844 })
  await expect(mainBtn).toBeVisible()
  const settingsOverflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  )
  expect(settingsOverflow).toBeLessThanOrEqual(1)

  for (const testId of [
    'settings-user-guide-link',
    'settings-user-guide-shortcuts',
    'settings-user-guide-topic-tools',
  ]) {
    const height = await page.getByTestId(testId).evaluate((el) => el.getBoundingClientRect().height)
    expect(height).toBeGreaterThanOrEqual(44)
  }

  await mainBtn.click()
  await expect(page.getByTestId('user-guide-modal')).toBeVisible()
  const modalOverflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  )
  expect(modalOverflow).toBeLessThanOrEqual(1)

  for (const testId of [
    'user-guide-close',
    'user-guide-open-shortcuts',
    'user-guide-nav-tools',
    'user-guide-toc-btn-tools-0',
  ]) {
    const height = await page.getByTestId(testId).evaluate((el) => el.getBoundingClientRect().height)
    expect(height).toBeGreaterThanOrEqual(44)
  }
})
