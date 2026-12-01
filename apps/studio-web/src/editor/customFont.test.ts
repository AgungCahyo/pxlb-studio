import { describe, expect, it, vi } from 'vitest'
import { DEFAULT_PREFS, normalizeWorkspacePrefs } from './config/workspaceDefaults'
import {
  CUSTOM_UI_FONT_FAMILY,
  CUSTOM_UI_FONT_STORAGE_KEY,
  MAX_CUSTOM_FONT_BYTES,
  customUiFontStyle,
  importCustomUiFontFromBytes,
  importCustomUiFontFromFile,
  importCustomUiFontFromFiles,
  isSafeFontEntryPath,
  isValidTtfMagic,
  loadCustomUiFont,
  normalizeCustomUiFont,
  normalizeUiFontMode,
  sanitizeFontDisplayName,
  saveCustomUiFont,
} from './customFont'

function makeFakeTtfBytes(length = 64, magic: 'ttf' | 'true' | 'otto' = 'ttf'): Uint8Array {
  const bytes = new Uint8Array(Math.max(12, length))
  if (magic === 'ttf') {
    bytes[0] = 0x00
    bytes[1] = 0x01
    bytes[2] = 0x00
    bytes[3] = 0x00
  } else if (magic === 'true') {
    bytes.set([0x74, 0x72, 0x75, 0x65], 0)
  } else {
    bytes.set([0x4f, 0x54, 0x54, 0x4f], 0)
  }
  return bytes
}

function makeFileWithPath(name: string, bytes: Uint8Array, webkitRelativePath?: string): File {
  const copy = new Uint8Array(bytes.byteLength)
  copy.set(bytes)
  const file = new File([copy], name, { type: 'font/ttf' })
  if (webkitRelativePath !== undefined) {
    Object.defineProperty(file, 'webkitRelativePath', {
      value: webkitRelativePath,
      configurable: true,
    })
  }
  return file
}

describe('custom UI font support (UIW-THM-006)', () => {
  it('validates TrueType/sfnt magic bytes and rejects non-font payloads', () => {
    expect(isValidTtfMagic(makeFakeTtfBytes(16, 'ttf'))).toBe(true)
    expect(isValidTtfMagic(makeFakeTtfBytes(16, 'true'))).toBe(true)
    expect(isValidTtfMagic(makeFakeTtfBytes(16, 'otto'))).toBe(true)
    expect(isValidTtfMagic(new Uint8Array([0x00, 0x01, 0x00, 0x00]))).toBe(false)
    expect(isValidTtfMagic(new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0, 0, 0, 0, 0, 0, 0, 0]))).toBe(false)
    expect(isValidTtfMagic(new TextEncoder().encode('<svg xmlns="http://www.w3.org/2000/svg"/>'))).toBe(false)
  })

  it('validates entry paths and identifies Pixquare Custom/font folder structure', () => {
    expect(isSafeFontEntryPath('Pixquare/themes/Custom/font/RetroPixel.ttf')).toEqual({
      safe: true,
      fileName: 'RetroPixel.ttf',
      normalizedPath: 'Pixquare/themes/Custom/font/RetroPixel.ttf',
      inFontFolder: true,
    })
    expect(isSafeFontEntryPath('RetroPixel.ttf')).toEqual({
      safe: true,
      fileName: 'RetroPixel.ttf',
      normalizedPath: 'RetroPixel.ttf',
      inFontFolder: false,
    })
    expect(isSafeFontEntryPath('../evil.ttf')).toMatchObject({ safe: false, skipReason: 'unsafe' })
    expect(isSafeFontEntryPath('/etc/font.ttf')).toMatchObject({ safe: false, skipReason: 'unsafe' })
    expect(isSafeFontEntryPath('C:\\Windows\\Fonts\\arial.ttf')).toMatchObject({
      safe: false,
      skipReason: 'unsafe',
    })
    expect(isSafeFontEntryPath('Pixquare/themes/Custom/font/.DS_Store')).toMatchObject({
      safe: false,
      skipReason: 'metadata',
    })
    expect(isSafeFontEntryPath('__MACOSX/Custom/font/._font.ttf')).toMatchObject({
      safe: false,
      skipReason: 'metadata',
    })
    expect(isSafeFontEntryPath('Pixquare/themes/Custom/images/brush.png')).toMatchObject({
      safe: false,
      skipReason: 'non-ttf',
    })
  })

  it('imports valid .ttf bytes, sanitizes display names, and rejects invalid or oversized inputs', async () => {
    const verify = vi.fn(async (family: string, buffer: ArrayBuffer) => {
      expect(family).toBe(CUSTOM_UI_FONT_FAMILY)
      expect(buffer.byteLength).toBe(48)
    })

    const font = await importCustomUiFontFromBytes(makeFakeTtfBytes(48), 'My Pixel Font.ttf', verify)
    expect(verify).toHaveBeenCalledTimes(1)
    expect(font.name).toBe('My Pixel Font')
    expect(font.fileName).toBe('My Pixel Font.ttf')
    expect(font.dataUrl).toMatch(/^data:font\/ttf;base64,/)

    await expect(
      importCustomUiFontFromBytes(new TextEncoder().encode('<svg/>'), 'bad.ttf'),
    ).rejects.toThrow(/valid TrueType/i)
    await expect(
      importCustomUiFontFromBytes(makeFakeTtfBytes(16), 'not-ttf.otf'),
    ).rejects.toThrow(/\.ttf/i)
    await expect(
      importCustomUiFontFromBytes(new Uint8Array(MAX_CUSTOM_FONT_BYTES + 1), 'huge.ttf'),
    ).rejects.toThrow(/3 MB/i)

    const file = makeFileWithPath('StudioUI.ttf', makeFakeTtfBytes(32))
    const fromFile = await importCustomUiFontFromFile(file, async () => {})
    expect(fromFile.name).toBe('StudioUI')
    expect(fromFile.fileName).toBe('StudioUI.ttf')
  })

  it('imports .ttf fonts from Files folders and prioritizes Custom/font over loose .ttf files', async () => {
    const verify = vi.fn(async () => {})
    const files = [
      makeFileWithPath('.DS_Store', new Uint8Array([1, 2, 3]), 'Pixquare/themes/Custom/font/.DS_Store'),
      makeFileWithPath('brush.png', new Uint8Array([0x89, 0x50, 0x4e, 0x47]), 'Pixquare/themes/Custom/images/brush.png'),
      makeFileWithPath('Loose.ttf', makeFakeTtfBytes(32), 'Pixquare/themes/Custom/Loose.ttf'),
      makeFileWithPath(
        'ThemeFont.ttf',
        makeFakeTtfBytes(40),
        'Pixquare/themes/Custom/font/ThemeFont.ttf',
      ),
    ]

    const result = await importCustomUiFontFromFiles(files, verify)
    expect(result.font).not.toBeNull()
    expect(result.font?.name).toBe('ThemeFont')
    expect(result.font?.fileName).toBe('ThemeFont.ttf')
    expect(result.skipped).toBe(3)
    expect(result.rejected).toBe(0)

    const emptyResult = await importCustomUiFontFromFiles(
      [makeFileWithPath('brush.png', new Uint8Array([1, 2, 3]), 'Custom/images/brush.png')],
      verify,
    )
    expect(emptyResult.font).toBeNull()
    expect(emptyResult.error).toMatch(/No \.ttf font file/i)
  })

  it('persists custom font cleanly and ignores unsafe stored payloads', () => {
    expect(loadCustomUiFont()).toBeNull()
    expect(saveCustomUiFont(null)).toEqual({ ok: true })

    const store = new Map<string, string>()
    const prevWindow = (globalThis as { window?: unknown }).window
    ;(globalThis as { window?: unknown }).window = {
      localStorage: {
        getItem: (k: string) => store.get(k) ?? null,
        setItem: (k: string, v: string) => {
          store.set(k, v)
        },
        removeItem: (k: string) => {
          store.delete(k)
        },
      },
    }

    try {
      expect(loadCustomUiFont()).toBeNull()

      const font = {
        name: 'PixelUI',
        fileName: 'PixelUI.ttf',
        dataUrl: 'data:font/ttf;base64,AAEAAA==',
      }
      expect(saveCustomUiFont(font)).toEqual({ ok: true })
      expect(loadCustomUiFont()).toEqual(font)

      expect(
        normalizeCustomUiFont({
          name: 'Bad',
          fileName: 'bad.ttf',
          dataUrl: 'data:text/html;base64,PHNjcmlwdD4=',
        }),
      ).toBeNull()
      expect(sanitizeFontDisplayName('folder/My\u0000Font.TTF')).toBe('MyFont')

      store.set(
        CUSTOM_UI_FONT_STORAGE_KEY,
        JSON.stringify({ name: 'Evil', fileName: 'evil.ttf', dataUrl: 'javascript:alert(1)' }),
      )
      expect(loadCustomUiFont()).toBeNull()

      expect(saveCustomUiFont(null)).toEqual({ ok: true })
      expect(store.has(CUSTOM_UI_FONT_STORAGE_KEY)).toBe(false)
    } finally {
      if (prevWindow === undefined) {
        delete (globalThis as { window?: unknown }).window
      } else {
        ;(globalThis as { window?: unknown }).window = prevWindow
      }
    }
  })

  it('normalizes uiFontMode preferences and builds isolated --ui-font style only when active', () => {
    expect(normalizeUiFontMode(undefined)).toBeUndefined()
    expect(normalizeUiFontMode('default')).toBe('default')
    expect(normalizeUiFontMode('custom')).toBe('custom')
    expect(normalizeUiFontMode('comic-sans')).toBe('default')

    expect(normalizeWorkspacePrefs(DEFAULT_PREFS)).toBe(DEFAULT_PREFS)
    expect(
      normalizeWorkspacePrefs({
        ...DEFAULT_PREFS,
        uiFontMode: 'custom',
      }).uiFontMode,
    ).toBe('custom')
    expect(
      normalizeWorkspacePrefs({
        ...DEFAULT_PREFS,
        uiFontMode: 'broken' as 'default',
      }).uiFontMode,
    ).toBe('default')

    const storedFont = {
      name: 'Arcade',
      fileName: 'Arcade.ttf',
      dataUrl: 'data:font/ttf;base64,AAEAAA==',
    }
    expect(customUiFontStyle('default', storedFont)).toBeUndefined()
    expect(customUiFontStyle('custom', null)).toBeUndefined()
    const style = customUiFontStyle('custom', storedFont) as Record<string, string>
    expect(style['--ui-font']).toContain(CUSTOM_UI_FONT_FAMILY)
    expect(style['--ui-font']).not.toContain('Arcade')
  })
})
