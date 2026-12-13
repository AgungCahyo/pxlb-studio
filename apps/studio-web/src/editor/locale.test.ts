import { describe, expect, it } from 'vitest'
import { DEFAULT_PREFS, normalizeWorkspacePrefs } from './config/workspaceDefaults'
import {
  STUDIO_LOCALES,
  STUDIO_MESSAGE_IDS,
  ensureLocaleLoaded,
  getLoadedLocaleCatalog,
  isLocaleLoaded,
  normalizeUiLanguage,
  resolveStudioLocale,
  translate,
} from './locale'

describe('UIW-LOC-001 in-app language switcher', () => {
  it('lists the fourteen Pixquare App Store languages, with English first', () => {
    expect(STUDIO_LOCALES.map((entry) => entry.id)).toEqual([
      'en',
      'nl',
      'fr',
      'de',
      'id',
      'it',
      'ja',
      'ko',
      'pl',
      'pt',
      'zh-Hans',
      'es',
      'th',
      'zh-Hant',
    ])
  })

  it('keeps English synchronously ready and falls back to English before dynamic bundle loads', async () => {
    expect(isLocaleLoaded('en')).toBe(true)
    expect(isLocaleLoaded('nl')).toBe(false)
    expect(translate('nl', 'settings.title')).toBe('Settings')

    await ensureLocaleLoaded('nl')
    expect(isLocaleLoaded('nl')).toBe(true)
    expect(translate('nl', 'settings.title')).toBe('Instellingen')
  })

  it('keeps the English chrome strings the rest of the studio already uses', () => {
    expect(translate('en', 'settings.close')).toBe('Close settings')
    expect(translate('en', 'settings.dialog')).toBe('Workspace settings')
    expect(translate('en', 'settings.tab.general')).toBe('General')
    expect(translate('en', 'settings.themeAria')).toBe('Studio theme')
    expect(translate('en', 'hud.settings')).toBe('Settings')
    expect(translate('en', 'tool.brush')).toBe('Brush')
    expect(translate('en', 'tool.liquify')).toBe('Liquify (Push/Expand/Shrink)')
    expect(translate('en', 'status.canvas')).toBe('CANVAS')
  })

  it('translates every catalog message key across all fourteen languages', async () => {
    await Promise.all(STUDIO_LOCALES.map((entry) => ensureLocaleLoaded(entry.id)))
    expect(STUDIO_MESSAGE_IDS.length).toBeGreaterThan(2000)
    for (const entry of STUDIO_LOCALES) {
      const catalog = getLoadedLocaleCatalog(entry.id)
      expect(catalog, `Missing catalog for ${entry.id}`).toBeDefined()
      if (!catalog) continue
      for (const id of STUDIO_MESSAGE_IDS) {
        const val = catalog[id]
        expect(val, `Missing direct key in catalog ${entry.id}:${id}`).toBeDefined()
        expect(val.trim().length, `Empty message in ${entry.id}:${id}`).toBeGreaterThan(0)
      }
    }
    expect(translate('id', 'settings.tab.general')).toBe('Umum')
    expect(translate('id', 'tool.brush')).toBe('Kuas')
    expect(translate('id', 'settings.iconPack')).toBe('Paket ikon')
    expect(translate('id', 'hud.newDoc.create')).toBe('Buat')
    expect(translate('id', 'export.tab.animation')).toBe('Animasi')
    expect(translate('id', 'gallery.title')).toBe('Galeri')
    expect(translate('id', 'status.canvas')).toBe('KANVAS')
    expect(translate('id', 'recovery.restore')).toBe('Pulihkan Karya')
    expect(translate('ja', 'settings.tab.general')).toBe('一般')
    expect(translate('ja', 'export.tab.animation')).toBe('アニメーション')
    expect(translate('zh-Hans', 'settings.title')).toBe('设置')
    expect(translate('zh-Hant', 'settings.title')).toBe('設定')
    expect(translate('th', 'settings.language')).toBe('ภาษา')
  })

  it('preserves exact variable placeholders between en and all other locales', async () => {
    await Promise.all(STUDIO_LOCALES.map((entry) => ensureLocaleLoaded(entry.id)))
    const extractVars = (str: string) => {
      const matches = str.match(/\{(\w+)\}/g) || []
      return matches.sort()
    }

    for (const entry of STUDIO_LOCALES) {
      if (entry.id === 'en') continue
      for (const id of STUDIO_MESSAGE_IDS) {
        const enVars = extractVars(translate('en', id))
        const locVars = extractVars(translate(entry.id, id))
        expect(locVars, `Variable mismatch in ${entry.id} for key ${id}`).toEqual(enVars)
      }
    }
  })

  it('interpolates variables properly in translate', async () => {
    await Promise.all([ensureLocaleLoaded('id'), ensureLocaleLoaded('ja')])
    expect(translate('en', 'limits.canvas', { min: 8, max: 2048 })).toBe(
      'Canvas size must be two integers from 8 to 2048',
    )
    expect(translate('id', 'limits.canvas', { min: 8, max: 2048 })).toBe(
      'Ukuran kanvas harus berupa dua bilangan bulat dari 8 hingga 2048',
    )
    expect(translate('ja', 'limits.canvas', { min: 8, max: 2048 })).toBe(
      'キャンバスサイズは 8 〜 2048 の2つの整数で指定してください',
    )
  })

  it('uses an explicit choice, then the browser, then English', () => {
    expect(resolveStudioLocale('ja', ['en-US'])).toBe('ja')
    expect(resolveStudioLocale(undefined, ['id-ID', 'en-US'])).toBe('id')
    expect(resolveStudioLocale(null, ['pt-BR'])).toBe('pt')
    expect(resolveStudioLocale(undefined, ['zh-TW', 'en'])).toBe('zh-Hant')
    expect(resolveStudioLocale(undefined, ['zh-CN'])).toBe('zh-Hans')
    expect(resolveStudioLocale(undefined, ['zh-HK'])).toBe('zh-Hant')
    expect(resolveStudioLocale(undefined, ['zh-MO'])).toBe('zh-Hant')
    expect(resolveStudioLocale(undefined, ['yue'])).toBe('zh-Hant')
    expect(resolveStudioLocale(undefined, ['zh-yue-HK'])).toBe('zh-Hant')
    expect(resolveStudioLocale(undefined, ['zh-XX'])).toBe('zh-Hans')
    expect(resolveStudioLocale(undefined, ['in'])).toBe('id')
    expect(resolveStudioLocale(undefined, ['sv-SE', 'en-GB'])).toBe('en')
    expect(resolveStudioLocale(undefined, [])).toBe('en')
    expect(resolveStudioLocale('nope' as 'en', ['de'])).toBe('de')
  })

  it('drops an unknown stored language and keeps the default prefs object', () => {
    expect(normalizeUiLanguage(undefined)).toBeUndefined()
    expect(normalizeUiLanguage(null)).toBeNull()
    expect(normalizeUiLanguage('es')).toBe('es')
    expect(normalizeUiLanguage('nope')).toBeNull()
    expect(normalizeWorkspacePrefs(DEFAULT_PREFS)).toBe(DEFAULT_PREFS)
    const invalid = normalizeWorkspacePrefs({ ...DEFAULT_PREFS, uiLanguage: 'nope' as 'en' })
    expect(invalid.uiLanguage).toBeNull()
  })
})
