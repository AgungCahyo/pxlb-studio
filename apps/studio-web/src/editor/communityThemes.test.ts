import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  COMMUNITY_THEME_CATALOG_URL,
  COMMUNITY_THEME_PORTAL_URL,
  COMMUNITY_THEME_SUBMISSION_EMAIL,
  DOWNLOADED_THEMES_STORAGE_KEY,
  buildApplyCommunityThemeResult,
  buildCommunityThemeContributionArchive,
  buildCommunityThemeSubmissionMailto,
  downloadCommunityThemePack,
  fetchCommunityThemeCatalog,
  importCommunityThemeZip,
  isSafeCommunityPackUrl,
  loadDownloadedThemes,
  parseCommunityCatalog,
  parseCommunityThemePack,
  parseThemeColorTokensStrict,
  removeDownloadedTheme,
  sanitizeCommunityThemeId,
  saveDownloadedThemes,
  upsertDownloadedTheme,
  validateCommunityThemeContribution,
  type CommunityThemeCatalogEntry,
  type DownloadedCommunityTheme,
} from './communityThemes'
import { DEFAULT_PREFS, normalizeWorkspacePrefs } from './config/workspaceDefaults'
import { encodeZipArchive } from './formats'
import { ICON_NAMES } from './icons'
import { BUILTIN_THEME_COLORS } from './themeColors'

const SAMPLE_COLORS = {
  bg: '#110f14',
  viewport: '#18151d',
  panel: '#201c26',
  panelRaised: '#2a2532',
  bevelHi: '#423b4e',
  bevelLo: '#09080b',
  border: '#373042',
  text: '#f2ece4',
  muted: '#a49ba8',
  accent: '#d8a657',
  accentInk: '#1b1407',
  focus: '#e7c17a',
} as const

// Minimal 1x1 PNG header/bytes passing detectRasterMime
const MINIMAL_PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0])
// Minimal sfnt TTF header passing isValidTtfMagic
const MINIMAL_TTF = new Uint8Array([0x00, 0x01, 0x00, 0x00, 0, 1, 0, 0, 0, 0, 0, 0])

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('UIW-THM-003 community theme downloader', () => {
  it('sanitizes theme IDs and allows only safe pack URLs', () => {
    expect(sanitizeCommunityThemeId('  Elegance_2  ')).toBe('elegance_2')
    expect(sanitizeCommunityThemeId('---')).toBeNull()
    expect(sanitizeCommunityThemeId('../etc')).toBe('etc')

    expect(isSafeCommunityPackUrl('/community-themes/packs/elegance.json')).toBe(
      '/community-themes/packs/elegance.json',
    )
    expect(isSafeCommunityPackUrl('https://themes.example.com/pack.json')).toBe(
      'https://themes.example.com/pack.json',
    )
    expect(isSafeCommunityPackUrl('http://themes.example.com/pack.json')).toBeNull()
    expect(isSafeCommunityPackUrl('//evil.example.com/pack.json')).toBeNull()
    expect(isSafeCommunityPackUrl('/community-themes/../secret.json')).toBeNull()
    expect(isSafeCommunityPackUrl('https://user:pass@themes.example.com/pack.json')).toBeNull()
  })

  it('parses and deduplicates community catalogs and theme packs', () => {
    expect(parseThemeColorTokensStrict({ bg: '#111111' })).toBeNull()
    expect(parseThemeColorTokensStrict(SAMPLE_COLORS)?.accent).toBe('#d8a657')

    const catalog = parseCommunityCatalog({
      themes: [
        {
          id: 'elegance',
          name: 'Elegance',
          author: 'PXLB Community',
          version: '1.2.0',
          colorScheme: 'dark',
          previewColors: SAMPLE_COLORS,
          hasIcons: false,
          hasFont: false,
          packUrl: '/community-themes/packs/elegance.json',
        },
        {
          id: 'elegance',
          name: 'Duplicate',
          previewColors: SAMPLE_COLORS,
          packUrl: '/community-themes/packs/elegance.json',
        },
        {
          id: 'unsafe-entry',
          name: 'Unsafe',
          previewColors: SAMPLE_COLORS,
          packUrl: 'http://insecure.example.com/pack.json',
        },
      ],
    })
    expect(catalog).toHaveLength(1)
    expect(catalog[0]?.id).toBe('elegance')

    const parsedPack = parseCommunityThemePack({
      id: 'pocket',
      name: 'Pocket',
      colors: BUILTIN_THEME_COLORS['pixquare-classic'],
      icons: {
        brush: 'data:image/png;base64,iVBORw0KGgo=',
        bad_key: 'data:image/png;base64,iVBORw0KGgo=',
        eraser: 'javascript:alert(1)',
      },
    })
    expect(parsedPack?.colorScheme).toBe('light')
    expect(parsedPack?.icons).toEqual({
      brush: 'data:image/png;base64,iVBORw0KGgo=',
    })
  })

  it('fetches catalog and downloads theme packs via HTTP fetch with validation', async () => {
    const mockCatalogEntry: CommunityThemeCatalogEntry = {
      id: 'elegance',
      name: 'Elegance',
      author: 'PXLB Community',
      description: 'Warm obsidian',
      version: '1.2.0',
      colorScheme: 'dark',
      previewColors: { ...SAMPLE_COLORS },
      hasIcons: false,
      hasFont: false,
      packUrl: '/community-themes/packs/elegance.json',
    }

    const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input)
      if (url === COMMUNITY_THEME_CATALOG_URL) {
        return new Response(JSON.stringify({ themes: [mockCatalogEntry] }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        })
      }
      if (url === mockCatalogEntry.packUrl) {
        return new Response(
          JSON.stringify({
            id: 'elegance',
            name: 'Elegance',
            colors: SAMPLE_COLORS,
          }),
          { status: 200 },
        )
      }
      return new Response('Not found', { status: 404 })
    })
    vi.stubGlobal('fetch', fetchMock)

    const entries = await fetchCommunityThemeCatalog()
    expect(entries).toHaveLength(1)
    expect(entries[0]?.id).toBe('elegance')

    const downloaded = await downloadCommunityThemePack(entries[0]!)
    expect(downloaded.colors.accent).toBe('#d8a657')
    expect(downloaded.source).toBe('catalog')

    vi.stubGlobal(
      'fetch',
      vi.fn(async () => new Response('Server error', { status: 500 })),
    )
    await expect(fetchCommunityThemeCatalog()).rejects.toThrow('HTTP 500')
  })

  it('imports community theme .zip archives with theme.json, icons, and optional .ttf font while rejecting unsafe/invalid inputs', async () => {
    const zipBytes = encodeZipArchive([
      {
        name: 'MyTheme/theme.json',
        data: new TextEncoder().encode(
          JSON.stringify({
            id: 'retro-olive',
            name: 'Retro Olive',
            author: 'Artist',
            version: '2.0.0',
            colors: BUILTIN_THEME_COLORS['pixquare-classic'],
          }),
        ),
      },
      { name: 'MyTheme/images/brush.png', data: MINIMAL_PNG },
      { name: '../traversal/eraser.png', data: MINIMAL_PNG },
      { name: 'MyTheme/images/.DS_Store', data: new Uint8Array([1, 2, 3]) },
      { name: 'MyTheme/font/PixelUI.ttf', data: MINIMAL_TTF },
    ])

    const imported = await importCommunityThemeZip(
      zipBytes,
      'Retro Olive.zip',
      async () => undefined,
    )
    expect(imported.id).toBe('retro-olive')
    expect(imported.name).toBe('Retro Olive')
    expect(imported.source).toBe('zip')
    expect(imported.icons?.brush).toMatch(/^data:image\/png;base64,/)
    expect(imported.icons?.eraser).toBeUndefined()
    expect(imported.font?.name).toBe('PixelUI')
    expect(imported.font?.dataUrl).toMatch(/^data:font\/ttf;base64,/)

    const colorsOnlyZip = encodeZipArchive([
      {
        name: 'colors.json',
        data: new TextEncoder().encode(JSON.stringify(SAMPLE_COLORS)),
      },
    ])
    const importedFromColorsJson = await importCommunityThemeZip(colorsOnlyZip, 'Twilight Pack.zip')
    expect(importedFromColorsJson.id).toBe('twilight-pack')
    expect(importedFromColorsJson.name).toBe('Twilight Pack')
    expect(importedFromColorsJson.colors.accent).toBe('#d8a657')

    const brokenZip = encodeZipArchive([{ name: 'readme.txt', data: new TextEncoder().encode('hi') }])
    await expect(importCommunityThemeZip(brokenZip, 'broken.zip')).rejects.toThrow()
  })

  it('persists, upserts, removes, and builds full vs colors-only theme apply patches', () => {
    const mem = new Map<string, string>()
    const storage: Pick<Storage, 'getItem' | 'setItem' | 'removeItem'> = {
      getItem: (k) => mem.get(k) ?? null,
      setItem: (k, v) => {
        mem.set(k, v)
      },
      removeItem: (k) => {
        mem.delete(k)
      },
    }

    const withAssets: DownloadedCommunityTheme = {
      id: 'gameboy-pocket',
      name: 'Game Boy Pocket',
      author: 'PXLB Community',
      description: 'Olive',
      version: '1.0.0',
      colorScheme: 'light',
      colors: { ...BUILTIN_THEME_COLORS['pixquare-classic'] },
      icons: { brush: 'data:image/png;base64,iVBORw0KGgo=' },
      font: {
        name: 'PocketFont',
        fileName: 'PocketFont.ttf',
        dataUrl: 'data:font/ttf;base64,AAEAAA==',
      },
      downloadedAt: '2026-12-03T12:00:00.000Z',
      source: 'catalog',
    }
    const paletteOnly: DownloadedCommunityTheme = {
      id: 'elegance',
      name: 'Elegance',
      author: 'PXLB Community',
      description: 'Obsidian',
      version: '1.2.0',
      colorScheme: 'dark',
      colors: { ...SAMPLE_COLORS },
      downloadedAt: '2026-12-03T12:01:00.000Z',
      source: 'catalog',
    }

    let list = upsertDownloadedTheme([], withAssets)
    list = upsertDownloadedTheme(list, paletteOnly)
    saveDownloadedThemes(list, storage)
    expect(mem.has(DOWNLOADED_THEMES_STORAGE_KEY)).toBe(true)
    expect(loadDownloadedThemes(storage)).toHaveLength(2)

    const fullAssetsApply = buildApplyCommunityThemeResult(withAssets, 'full')
    expect(fullAssetsApply.prefsPatch).toEqual({
      theme: 'custom',
      customThemeColors: withAssets.colors,
      activeCommunityThemeId: 'gameboy-pocket',
      iconPack: 'custom',
      uiFontMode: 'custom',
    })
    expect(fullAssetsApply.nextCustomIcons).toEqual(withAssets.icons)
    expect(fullAssetsApply.nextCustomUiFont).toEqual(withAssets.font)

    const fullPaletteApply = buildApplyCommunityThemeResult(paletteOnly, 'full')
    expect(fullPaletteApply.prefsPatch).toEqual({
      theme: 'custom',
      customThemeColors: paletteOnly.colors,
      activeCommunityThemeId: 'elegance',
      iconPack: 'default',
      uiFontMode: 'default',
    })
    expect(fullPaletteApply.nextCustomIcons).toBeUndefined()
    expect(fullPaletteApply.nextCustomUiFont).toBeUndefined()

    const colorsOnlyApply = buildApplyCommunityThemeResult(paletteOnly, 'colors-only')
    expect(colorsOnlyApply.prefsPatch).toEqual({
      theme: 'custom',
      customThemeColors: paletteOnly.colors,
      activeCommunityThemeId: 'elegance',
    })

    const afterRemove = removeDownloadedTheme(loadDownloadedThemes(storage), 'elegance')
    expect(afterRemove).toHaveLength(1)
    expect(afterRemove[0]?.id).toBe('gameboy-pocket')

    saveDownloadedThemes([], storage)
    expect(mem.has(DOWNLOADED_THEMES_STORAGE_KEY)).toBe(false)
  })

  it('normalizes activeCommunityThemeId while preserving DEFAULT_PREFS identity', () => {
    expect(normalizeWorkspacePrefs(DEFAULT_PREFS)).toBe(DEFAULT_PREFS)
    const valid = normalizeWorkspacePrefs({
      ...DEFAULT_PREFS,
      theme: 'custom',
      activeCommunityThemeId: '  GameBoy-Pocket ',
    })
    expect(valid.activeCommunityThemeId).toBe('gameboy-pocket')
    const invalid = normalizeWorkspacePrefs({
      ...DEFAULT_PREFS,
      activeCommunityThemeId: '!!!',
    })
    expect(invalid.activeCommunityThemeId).toBeNull()
  })

  it('validates contribution metadata and size before packaging (UIW-THM-007)', () => {
    const incomplete = validateCommunityThemeContribution({
      name: '   ',
      id: '---',
      author: '',
      version: 'v1',
      colors: SAMPLE_COLORS,
      customIcons: {},
      customUiFont: null,
      includeIcons: false,
      includeFont: false,
    })
    expect(incomplete.ready).toBe(false)
    expect(incomplete.issues).toEqual(['missingName', 'invalidId', 'missingAuthor', 'invalidVersion'])

    const bigIconUrl = `data:image/png;base64,${'A'.repeat(450_000)}`
    const manyIcons = Object.fromEntries(ICON_NAMES.slice(0, 20).map((icon) => [icon, bigIconUrl]))
    const oversized = validateCommunityThemeContribution({
      name: 'Too Heavy',
      author: 'Artist',
      version: '1.0.0',
      colors: SAMPLE_COLORS,
      customIcons: manyIcons,
      customUiFont: {
        name: 'LargeFont',
        fileName: 'Large.ttf',
        dataUrl: `data:font/ttf;base64,${'A'.repeat(3_500_000)}`,
      },
      includeIcons: true,
      includeFont: true,
    })
    expect(oversized.ready).toBe(false)
    expect(oversized.issues).toContain('archiveTooLarge')

    const valid = validateCommunityThemeContribution({
      name: 'Amber Glow',
      id: '',
      author: 'Studio Artist',
      version: '1.2.3',
      description: 'Warm amber accents',
      colors: SAMPLE_COLORS,
      customIcons: { brush: `data:image/png;base64,${Buffer.from(MINIMAL_PNG).toString('base64')}` },
      customUiFont: {
        name: 'PixelUI',
        fileName: 'PixelUI.ttf',
        dataUrl: `data:font/ttf;base64,${Buffer.from(MINIMAL_TTF).toString('base64')}`,
      },
      includeIcons: true,
      includeFont: false,
    })
    expect(valid.ready).toBe(true)
    expect(valid.sanitizedId).toBe('amber-glow')
    expect(valid.colorScheme).toBe('dark')
    expect(valid.iconCount).toBe(1)
    expect(valid.hasFont).toBe(false)
  })

  it('packages valid theme bundle matching PXLB bundle structure and round-trips through importCommunityThemeZip (UIW-THM-007)', async () => {
    const brushDataUrl = `data:image/png;base64,${Buffer.from(MINIMAL_PNG).toString('base64')}`
    const fontDataUrl = `data:font/ttf;base64,${Buffer.from(MINIMAL_TTF).toString('base64')}`

    const built = buildCommunityThemeContributionArchive({
      name: 'Solar Amber',
      id: 'solar-amber',
      author: 'PXLB Contributor',
      version: '1.4.0',
      description: 'High-contrast amber theme',
      colors: SAMPLE_COLORS,
      customIcons: { brush: brushDataUrl },
      customUiFont: {
        name: 'PixelUI',
        fileName: 'PixelUI.ttf',
        dataUrl: fontDataUrl,
      },
      includeIcons: true,
      includeFont: true,
    })

    expect(built.fileName).toBe('solar-amber-theme.zip')
    expect(built.entryPaths).toEqual([
      'solar-amber/theme.json',
      'solar-amber/colors.json',
      'solar-amber/README.md',
      'solar-amber/images/brush.png',
      'solar-amber/font/PixelUI.ttf',
    ])
    expect(built.manifest.iconCount).toBe(1)
    expect(built.manifest.hasFont).toBe(true)
    expect(built.catalogEntrySnippet.packUrl).toBe('/community-themes/packs/solar-amber.json')

    const reimported = await importCommunityThemeZip(
      built.zipBytes,
      built.fileName,
      async () => undefined,
    )
    expect(reimported.id).toBe('solar-amber')
    expect(reimported.name).toBe('Solar Amber')
    expect(reimported.author).toBe('PXLB Contributor')
    expect(reimported.version).toBe('1.4.0')
    expect(reimported.colors).toEqual(SAMPLE_COLORS)
    expect(reimported.icons?.brush).toBe(brushDataUrl)
    expect(reimported.font?.name).toBe('PixelUI')
    expect(reimported.font?.dataUrl).toBe(fontDataUrl)

    const colorsOnly = buildCommunityThemeContributionArchive({
      name: 'Minimal Paper',
      author: 'Writer',
      version: '1.0.0',
      colors: BUILTIN_THEME_COLORS['pixquare-classic'],
      customIcons: { brush: brushDataUrl },
      customUiFont: { name: 'PixelUI', fileName: 'PixelUI.ttf', dataUrl: fontDataUrl },
      includeIcons: false,
      includeFont: false,
    })
    expect(colorsOnly.entryPaths).toEqual([
      'minimal-paper/theme.json',
      'minimal-paper/colors.json',
      'minimal-paper/README.md',
    ])

    const mailto = buildCommunityThemeSubmissionMailto(
      validateCommunityThemeContribution({
        name: 'Solar Amber',
        id: 'solar-amber',
        author: 'PXLB Contributor',
        version: '1.4.0',
        colors: SAMPLE_COLORS,
        customIcons: { brush: brushDataUrl },
        customUiFont: null,
        includeIcons: true,
        includeFont: false,
      }),
    )
    expect(COMMUNITY_THEME_SUBMISSION_EMAIL).toBe('support@pxlb.fun')
    expect(COMMUNITY_THEME_PORTAL_URL).toBe('https://pxlb.fun')
    expect(mailto.startsWith(`mailto:${COMMUNITY_THEME_SUBMISSION_EMAIL}?subject=`)).toBe(true)
    expect(decodeURIComponent(mailto)).toContain('Solar Amber (solar-amber)')
    expect(decodeURIComponent(mailto)).toContain('Icons (1)')
  })
})

