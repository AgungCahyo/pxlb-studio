import { describe, expect, it } from 'vitest'
import { DEFAULT_PREFS, normalizeWorkspacePrefs } from './config/workspaceDefaults'
import {
  STUDIO_LOCALES,
  normalizeUiLanguage,
  resolveStudioLocale,
  translate,
  type MessageId,
} from './locale'

const MESSAGE_IDS = Object.keys({
  'settings.title': true,
  'settings.tab.general': true,
  'settings.language': true,
  'hud.settings': true,
  'tool.brush': true,
}) as MessageId[]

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

  it('keeps the English chrome strings the rest of the studio already uses', () => {
    expect(translate('en', 'settings.close')).toBe('Close settings')
    expect(translate('en', 'settings.dialog')).toBe('Workspace settings')
    expect(translate('en', 'settings.tab.general')).toBe('General')
    expect(translate('en', 'settings.themeAria')).toBe('Studio theme')
    expect(translate('en', 'hud.settings')).toBe('Settings')
    expect(translate('en', 'tool.brush')).toBe('Brush')
  })

  it('translates the settings shell and toolbar for every language', () => {
    for (const entry of STUDIO_LOCALES) {
      for (const id of MESSAGE_IDS) {
        expect(translate(entry.id, id).length).toBeGreaterThan(0)
      }
    }
    expect(translate('id', 'settings.tab.general')).toBe('Umum')
    expect(translate('id', 'tool.brush')).toBe('Kuas')
    expect(translate('ja', 'settings.tab.general')).toBe('一般')
    expect(translate('zh-Hans', 'settings.title')).toBe('设置')
    expect(translate('zh-Hant', 'settings.title')).toBe('設定')
    expect(translate('th', 'settings.language')).toBe('ภาษา')
  })

  it('uses an explicit choice, then the browser, then English', () => {
    expect(resolveStudioLocale('ja', ['en-US'])).toBe('ja')
    expect(resolveStudioLocale(undefined, ['id-ID', 'en-US'])).toBe('id')
    expect(resolveStudioLocale(null, ['pt-BR'])).toBe('pt')
    expect(resolveStudioLocale(undefined, ['zh-TW', 'en'])).toBe('zh-Hant')
    expect(resolveStudioLocale(undefined, ['zh-CN'])).toBe('zh-Hans')
    expect(resolveStudioLocale(undefined, ['zh-HK'])).toBe('zh-Hant')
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
