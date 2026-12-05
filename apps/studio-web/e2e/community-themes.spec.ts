import { readFile } from 'node:fs/promises'
import { deflateRawSync, deflateSync } from 'node:zlib'
import { expect, test, type Page } from '@playwright/test'
import { openEditor } from './helpers'

function crc32(bytes: Uint8Array): number {
  let c = 0xffffffff
  for (const byte of bytes) {
    c ^= byte
    for (let k = 0; k < 8; k += 1) {
      c = (c & 1) !== 0 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
    }
  }
  return (c ^ 0xffffffff) >>> 0
}

function pngChunk(type: string, data: Buffer): Buffer {
  const typeBuf = Buffer.from(type, 'ascii')
  const lenBuf = Buffer.alloc(4)
  lenBuf.writeUInt32BE(data.length, 0)
  const crcBuf = Buffer.alloc(4)
  crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0)
  return Buffer.concat([lenBuf, typeBuf, data, crcBuf])
}

function createSolidPng(width: number, height: number, r: number, g: number, b: number): Buffer {
  const sig = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])
  const ihdr = Buffer.alloc(13)
  ihdr.writeUInt32BE(width, 0)
  ihdr.writeUInt32BE(height, 4)
  ihdr[8] = 8
  ihdr[9] = 6
  const rowStride = 1 + width * 4
  const raw = Buffer.alloc(rowStride * height)
  for (let y = 0; y < height; y += 1) {
    const rowStart = y * rowStride
    raw[rowStart] = 0
    for (let x = 0; x < width; x += 1) {
      const px = rowStart + 1 + x * 4
      raw[px] = r
      raw[px + 1] = g
      raw[px + 2] = b
      raw[px + 3] = 255
    }
  }
  return Buffer.concat([
    sig,
    pngChunk('IHDR', ihdr),
    pngChunk('IDAT', deflateSync(raw)),
    pngChunk('IEND', Buffer.alloc(0)),
  ])
}

function createDeflateZip(
  entries: readonly { readonly name: string; readonly data: Buffer }[],
): Buffer {
  const locals: Buffer[] = []
  const centrals: Buffer[] = []
  let offset = 0
  for (const entry of entries) {
    const nameBuf = Buffer.from(entry.name, 'utf8')
    const compressed = deflateRawSync(entry.data)
    const crc = crc32(entry.data)

    const local = Buffer.alloc(30 + nameBuf.length)
    local.writeUInt32LE(0x04034b50, 0)
    local.writeUInt16LE(20, 4)
    local.writeUInt16LE(8, 8)
    local.writeUInt32LE(crc, 14)
    local.writeUInt32LE(compressed.length, 18)
    local.writeUInt32LE(entry.data.length, 22)
    local.writeUInt16LE(nameBuf.length, 26)
    nameBuf.copy(local, 30)
    locals.push(local, compressed)

    const cd = Buffer.alloc(46 + nameBuf.length)
    cd.writeUInt32LE(0x02014b50, 0)
    cd.writeUInt16LE(20, 4)
    cd.writeUInt16LE(20, 6)
    cd.writeUInt16LE(8, 10)
    cd.writeUInt32LE(crc, 16)
    cd.writeUInt32LE(compressed.length, 20)
    cd.writeUInt32LE(entry.data.length, 24)
    cd.writeUInt16LE(nameBuf.length, 28)
    cd.writeUInt32LE(offset, 42)
    nameBuf.copy(cd, 46)
    centrals.push(cd)
    offset += local.length + compressed.length
  }
  const centralBuf = Buffer.concat(centrals)
  const eocd = Buffer.alloc(22)
  eocd.writeUInt32LE(0x06054b50, 0)
  eocd.writeUInt16LE(entries.length, 8)
  eocd.writeUInt16LE(entries.length, 10)
  eocd.writeUInt32LE(centralBuf.length, 12)
  eocd.writeUInt32LE(offset, 16)
  return Buffer.concat([...locals, centralBuf, eocd])
}

async function themeToken(page: Page, name: string): Promise<string> {
  return page.getByTestId('studio-root').evaluate((el, token) => {
    return getComputedStyle(el).getPropertyValue(token).trim().toLowerCase()
  }, name)
}

test('UIW-THM-003: download, search, apply full/colors-only packs, import .zip, remove, persist, and handle errors cleanly', async ({
  page,
}) => {
  await openEditor(page)
  await page.getByTestId('settings').click()
  await page.getByTestId('settings-tab-appearance').click()

  await expect(page.getByTestId('community-themes-section')).toBeVisible()
  await expect(page.getByTestId('catalog-theme-elegance')).toBeVisible()
  await expect(page.getByTestId('catalog-theme-elegance')).toContainText('PXLB Community')
  await expect(page.getByTestId('catalog-theme-elegance')).not.toContainText('Pixquare Community')
  await expect(page.getByTestId('catalog-theme-gameboy-pocket')).toBeVisible()
  await expect(page.getByTestId('catalog-theme-lavender-blossom')).toBeVisible()

  // Search filter + empty state
  await page.getByTestId('community-themes-search').fill('game boy')
  await expect(page.getByTestId('catalog-theme-gameboy-pocket')).toBeVisible()
  await expect(page.getByTestId('catalog-theme-elegance')).toHaveCount(0)

  await page.getByTestId('community-themes-search').fill('no-such-theme-xyz')
  await expect(page.getByTestId('community-themes-empty')).toBeVisible()
  await page.getByTestId('community-themes-search').fill('')

  // Download two curated community theme packs over HTTP
  await page.getByTestId('catalog-theme-download-elegance').click()
  await expect(page.getByTestId('downloaded-theme-elegance')).toBeVisible()

  await page.getByTestId('catalog-theme-download-gameboy-pocket').click()
  await expect(page.getByTestId('downloaded-theme-gameboy-pocket')).toBeVisible()
  await expect(page.getByTestId('catalog-theme-gameboy-pocket')).toHaveCount(0)

  // Apply Game Boy Pocket full pack (colors + custom PNG icons)
  await page.getByTestId('community-theme-apply-gameboy-pocket').click()
  await expect(page.getByTestId('community-theme-active-gameboy-pocket')).toBeVisible()
  await expect(page.getByTestId('settings-theme')).toHaveValue('custom')
  await page.getByTestId('settings-custom-assets-toggle').click()
  await expect(page.getByTestId('settings-icon-pack')).toHaveValue('custom')
  expect(await themeToken(page, '--accent')).toBe('#274629')
  expect(await themeToken(page, '--panel')).toBe('#b7c99d')
  expect(
    await page.getByTestId('studio-root').evaluate((el) => getComputedStyle(el).colorScheme),
  ).toContain('light')
  await expect(page.getByTestId('tool-brush').locator('img.custom-icon-image')).toHaveAttribute(
    'data-icon',
    'brush',
  )

  // Apply Elegance Colors-only -> updates palette colors while keeping custom icons intact
  await page.getByTestId('community-theme-colors-elegance').click()
  await expect(page.getByTestId('community-theme-active-elegance')).toBeVisible()
  expect(await themeToken(page, '--accent')).toBe('#d8a657')
  await expect(page.getByTestId('settings-icon-pack')).toHaveValue('custom')
  await expect(page.getByTestId('tool-brush').locator('img.custom-icon-image')).toBeVisible()

  // Apply Elegance Full -> palette-only theme restores default SVG icons
  await page.getByTestId('community-theme-apply-elegance').click()
  await expect(page.getByTestId('settings-icon-pack')).toHaveValue('default')
  await expect(page.getByTestId('tool-brush').locator('svg.pixel-icon')).toBeVisible()

  // Import a local .zip theme bundle containing theme.json + custom brush icon
  const customZip = createDeflateZip([
    {
      name: 'CyberMint/theme.json',
      data: Buffer.from(
        JSON.stringify({
          id: 'cyber-mint',
          name: 'Cyber Mint',
          author: 'Local Zip Author',
          version: '1.0.0',
          colors: {
            bg: '#0d1514',
            viewport: '#121e1c',
            panel: '#182825',
            panelRaised: '#213531',
            bevelHi: '#34524c',
            bevelLo: '#070b0a',
            border: '#2c4641',
            text: '#e6faf5',
            muted: '#8fb5ad',
            accent: '#2dd4bf',
            accentInk: '#05231f',
            focus: '#5eead4',
          },
        }),
      ),
    },
    { name: 'CyberMint/images/brush.png', data: createSolidPng(16, 16, 45, 212, 191) },
  ])
  await page.getByTestId('community-themes-zip-input').setInputFiles({
    name: 'cyber-mint.zip',
    mimeType: 'application/zip',
    buffer: customZip,
  })
  await expect(page.getByTestId('downloaded-theme-cyber-mint')).toBeVisible()
  await page.getByTestId('community-theme-apply-cyber-mint').click()
  expect(await themeToken(page, '--accent')).toBe('#2dd4bf')
  await expect(page.getByTestId('tool-brush').locator('img.custom-icon-image')).toBeVisible()

  // Persistence across full reload
  await page.reload()
  await expect(page.getByTestId('editor-canvas')).toBeVisible()
  expect(await themeToken(page, '--accent')).toBe('#2dd4bf')
  await expect(page.getByTestId('tool-brush').locator('img.custom-icon-image')).toBeVisible()

  await page.getByTestId('settings').click()
  await page.getByTestId('settings-tab-appearance').click()
  await expect(page.getByTestId('downloaded-theme-cyber-mint')).toBeVisible()
  await expect(page.getByTestId('community-theme-active-cyber-mint')).toBeVisible()

  // Removing a theme updates localStorage cleanly
  await page.getByTestId('community-theme-remove-elegance').click()
  await expect(page.getByTestId('downloaded-theme-elegance')).toHaveCount(0)
  await expect(page.getByTestId('catalog-theme-elegance')).toBeVisible()

  // Catalog fetch failure + retry recovery
  let failOnce = true
  await page.route('**/community-themes/catalog.json', async (route) => {
    if (failOnce) {
      failOnce = false
      await route.fulfill({ status: 500, body: 'Error' })
    } else {
      await route.continue()
    }
  })
  await page.getByTestId('community-themes-refresh').click()
  await expect(page.getByTestId('community-themes-error')).toBeVisible()
  await page.getByTestId('community-themes-retry').click()
  await expect(page.getByTestId('community-themes-catalog')).toBeVisible()
  await page.unroute('**/community-themes/catalog.json')

  // Mobile layout check: zero horizontal overflow and >=44px touch targets
  await page.setViewportSize({ width: 390, height: 844 })
  await expect(page.getByTestId('community-themes-section')).toBeVisible()
  const mobileOverflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  )
  expect(mobileOverflow).toBeLessThanOrEqual(1)

  const refreshHeight = await page
    .getByTestId('community-themes-refresh')
    .evaluate((el) => el.getBoundingClientRect().height)
  expect(refreshHeight).toBeGreaterThanOrEqual(44)
})

test('UIW-THM-007: package custom theme .zip bundle, save locally, round-trip re-import, and verify submission links', async ({
  page,
}) => {
  await openEditor(page)
  await page.getByTestId('settings').click()
  await page.getByTestId('settings-tab-appearance').click()

  // Load a custom brush icon so the contribution bundle tests asset inclusion
  await page.getByTestId('settings-custom-assets-toggle').click()
  await page.getByTestId('icon-slot-input-brush').setInputFiles({
    name: 'brush.png',
    mimeType: 'image/png',
    buffer: createSolidPng(16, 16, 255, 165, 64),
  })
  await expect(page.getByTestId('settings-icon-pack')).toHaveValue('custom')

  // Open Package & Contribute disclosure panel
  await page.getByTestId('community-theme-contribute-toggle').click()
  await expect(page.getByTestId('community-theme-contribute-panel')).toBeVisible()

  // Preflight blocks export while required Author is missing
  await expect(page.getByTestId('contribute-theme-download-zip')).toBeDisabled()
  await expect(page.getByTestId('contribute-theme-save-local')).toBeDisabled()
  await expect(page.getByTestId('contribute-theme-preflight')).toHaveClass(/warn/)

  // Fill valid theme contribution metadata
  await page.getByTestId('contribute-theme-name').fill('Solar Amber')
  await page.getByTestId('contribute-theme-author').fill('PXLB Artist')
  await page.getByTestId('contribute-theme-version').fill('1.2.0')
  await page.getByTestId('contribute-theme-description').fill('Warm amber studio look')

  await expect(page.getByTestId('contribute-theme-id')).toHaveAttribute('placeholder', 'solar-amber')
  await expect(page.getByTestId('contribute-theme-include-icons')).toBeChecked()
  await expect(page.getByTestId('contribute-theme-preflight')).toHaveClass(/ready/)
  await expect(page.getByTestId('contribute-theme-download-zip')).toBeEnabled()
  await expect(page.getByTestId('contribute-theme-save-local')).toBeEnabled()

  // Save directly to Downloaded list and apply it
  await page.getByTestId('contribute-theme-save-local').click()
  await expect(page.getByTestId('downloaded-theme-solar-amber')).toBeVisible()
  await expect(page.getByTestId('downloaded-theme-solar-amber')).toContainText('PXLB Artist')
  await page.getByTestId('community-theme-apply-solar-amber').click()
  await expect(page.getByTestId('community-theme-active-solar-amber')).toBeVisible()

  // Export .zip bundle via browser download and verify clean round-trip re-import
  const [download] = await Promise.all([
    page.waitForEvent('download'),
    page.getByTestId('contribute-theme-download-zip').click(),
  ])
  expect(download.suggestedFilename()).toBe('solar-amber-theme.zip')
  const downloadPath = await download.path()
  expect(downloadPath).toBeTruthy()
  const downloadedZipBytes = await readFile(downloadPath!)

  // Remove the local copy, then import the exported .zip bundle back
  await page.getByTestId('community-theme-remove-solar-amber').click()
  await expect(page.getByTestId('downloaded-theme-solar-amber')).toHaveCount(0)

  await page.getByTestId('community-themes-zip-input').setInputFiles({
    name: download.suggestedFilename(),
    mimeType: 'application/zip',
    buffer: downloadedZipBytes,
  })
  await expect(page.getByTestId('downloaded-theme-solar-amber')).toBeVisible()
  await expect(page.getByTestId('downloaded-theme-solar-amber')).toContainText('Icons')

  // Verify in-app spec guide, PXLB email submission, and PXLB Community links
  const emailHref = await page.getByTestId('contribute-theme-email-link').getAttribute('href')
  expect(emailHref).toContain('mailto:support@pxlb.fun?')
  expect(emailHref).toContain('Solar%20Amber')
  await expect(page.getByTestId('contribute-theme-community-link')).toHaveAttribute(
    'href',
    'https://pxlb.fun',
  )
  await expect(page.getByTestId('contribute-theme-community-link')).toHaveAttribute(
    'target',
    '_blank',
  )

  // Verify Global Settings Search finds contribution workflow via PXLB Community label
  await page.getByTestId('settings-search').fill('PXLB Community')
  await expect(page.getByTestId('community-theme-contribute-panel')).toBeVisible()
  await page.getByTestId('settings-search').fill('')

  // Mobile layout check: zero horizontal overflow and >=44px touch targets
  await page.setViewportSize({ width: 390, height: 844 })
  const mobileOverflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  )
  expect(mobileOverflow).toBeLessThanOrEqual(1)

  const downloadBtnHeight = await page
    .getByTestId('contribute-theme-download-zip')
    .evaluate((el) => el.getBoundingClientRect().height)
  expect(downloadBtnHeight).toBeGreaterThanOrEqual(44)

  const communityLinkHeight = await page
    .getByTestId('contribute-theme-community-link')
    .evaluate((el) => el.getBoundingClientRect().height)
  expect(communityLinkHeight).toBeGreaterThanOrEqual(44)

  // Clicking Structure guide opens in-app User Guide at Themes topic
  await page.getByTestId('contribute-theme-spec-link').click()
  await expect(page.getByTestId('user-guide-modal')).toBeVisible()
  await expect(page.getByTestId('user-guide-section-themes')).toBeVisible()
  await expect(page.getByTestId('user-guide-theme-tree')).toBeVisible()
})

