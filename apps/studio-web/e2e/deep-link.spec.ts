import { expect, test } from '@playwright/test'
import { clickPixel, expectPixel, openEditor } from './helpers'

const RED: readonly [number, number, number, number] = [229, 72, 77, 255]

test('FIO-ECO-001: /new-file creates the named canvas and leaves the path', async ({ page }) => {
  await page.goto('/new-file?name=Link%20Study&colorDepth=0&width=16&height=24')
  await expect(page.getByTestId('editor-canvas')).toBeVisible()
  await expect(page.getByTestId('document-title')).toHaveText('Link Study')
  await expect(page.getByTestId('status-size')).toContainText('CANVAS 16 × 24')
  await expect(page.getByTestId('status-message')).toContainText('New 16×24 RGBA document')
  await expect(page).toHaveURL(/\/editor(?:\?project=.+)?$/)
  expect(page.url()).not.toContain('new-file')

  await page.getByTestId('active-color').fill('#e5484d')
  await clickPixel(page, 2, 3)
  await expectPixel(page, 2, 3, RED)
})

test('FIO-ECO-001: a Lospec slug becomes the indexed palette', async ({ page }) => {
  await page.route('https://lospec.com/palette-list/deep-link-test.json', async (route) => {
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ name: 'Deep Link Test', colors: ['ff0000', '00ff00', '0000ff'] }),
    })
  })
  await page.goto('/new-file?name=PaletteLink&colorDepth=1&width=8&height=8&lospecSlug=deep-link-test')
  await expect(page.getByTestId('document-title')).toHaveText('PaletteLink')
  await expect(page.getByTestId('status-size')).toContainText('CANVAS 8 × 8')
  await expect(page.getByTestId('status-message')).toContainText('Indexed')
  await expect(page.getByTestId('palette-count')).toHaveText('4/256')
})

test('FIO-ECO-001: a bad size stays on the default canvas', async ({ page }) => {
  await page.goto('/new-file?width=3&height=16')
  await expect(page.getByTestId('editor-canvas')).toBeVisible()
  await expect(page.getByTestId('document-title')).toHaveText('Untitled')
  await expect(page.getByTestId('status-size')).toContainText('CANVAS 32 × 32')
  await expect(page.getByTestId('status-message')).toContainText('8 to 3000')
  expect(page.url()).not.toContain('new-file')
})

test('FIO-ECO-001: a normal page query does not create a file', async ({ page }) => {
  await openEditor(page)
  await page.goto('/editor?name=Nope&width=16&height=16&colorDepth=0')
  await expect(page.getByTestId('editor-canvas')).toBeVisible()
  await expect(page.getByTestId('document-title')).toHaveText('Untitled')
  await expect(page.getByTestId('status-size')).toContainText('CANVAS 32 × 32')

  await page.goto('/?name=Nope&width=16&height=16&colorDepth=0')
  await expect(page.getByTestId('studio-landing-page')).toBeVisible()
  await expect(page.getByTestId('editor-canvas')).toHaveCount(0)
})

test('FIO-ECO-001: /new-file suppresses crash recovery modal and cancels slow Lospec if user draws first', async ({
  page,
}) => {
  await openEditor(page)
  await page.evaluate(() => {
    const req = indexedDB.open('pxlb-studio-db', 1)
    req.onsuccess = () => {
      const db = req.result
      if (db.objectStoreNames.contains('recovery')) {
        const tx = db.transaction('recovery', 'readwrite')
        tx.objectStore('recovery').put({
          id: 'active',
          projectId: 'stale-crash',
          title: 'Stale Crash',
          updatedAt: new Date().toISOString(),
          dirty: true,
          documentJson: '{}',
        })
      }
      db.close()
    }
  })

  await page.goto('/new-file?name=CleanLaunch&colorDepth=0&width=16&height=16')
  await expect(page.getByTestId('document-title')).toHaveText('CleanLaunch')
  await expect(page.getByTestId('status-size')).toContainText('CANVAS 16 × 16')
  await page.waitForTimeout(400)
  await expect(page.getByTestId('recovery-modal')).toHaveCount(0)

  // Slow Lospec fetch must not wipe user drawing started before fetch finishes
  let releaseLospec!: () => void
  await page.route('https://lospec.com/palette-list/slow-link-test.json', async (route) => {
    await new Promise<void>((resolve) => {
      releaseLospec = resolve
    })
    await route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ name: 'Slow Test', colors: ['112233', '445566'] }),
    })
  })
  await page.goto('/new-file?name=ShouldNotClobber&colorDepth=1&width=8&height=8&lospecSlug=slow-link-test')
  await expect(page.getByTestId('editor-canvas')).toBeVisible()
  await page.getByTestId('active-color').fill('#e5484d')
  await clickPixel(page, 2, 2)
  await expectPixel(page, 2, 2, RED)
  releaseLospec()
  await page.waitForTimeout(300)
  await expect(page.getByTestId('document-title')).toHaveText('Untitled')
  await expectPixel(page, 2, 2, RED)
})
