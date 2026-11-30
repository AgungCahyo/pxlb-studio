import { describe, expect, it } from 'vitest'
import { DEFAULT_PREFS, normalizeWorkspacePrefs } from './config/workspaceDefaults'
import {
  BUILTIN_THEME_COLORS,
  applyThemeColorEdit,
  normalizeCustomThemeColors,
  normalizeStudioTheme,
  resetCustomThemeColors,
  selectStudioTheme,
  themeColorScheme,
  themeUsesLightChecker,
  type ThemeColorTokens,
} from './themeColors'

describe('UIW-THM-004 custom UI color scheme', () => {
  it('matches the built-in stylesheet tokens, including focus', () => {
    expect(BUILTIN_THEME_COLORS['retro-dark'].accent).toBe('#ff6b45')
    expect(BUILTIN_THEME_COLORS['retro-dark'].bg).toBe('#0c0e11')
    expect(BUILTIN_THEME_COLORS['pixquare-classic'].text).toBe('#16181c')
    expect(BUILTIN_THEME_COLORS['pixquare-classic'].panel).toBe('#c6cbd2')
    expect(BUILTIN_THEME_COLORS['dark-citrus'].accent).toBe('#f5a524')
    expect(BUILTIN_THEME_COLORS['retro-dark'].focus).toBe('#5b9cff')
    expect(BUILTIN_THEME_COLORS['pixquare-classic'].focus).toBe('#5b9cff')
    expect(BUILTIN_THEME_COLORS['dark-citrus'].focus).toBe('#5b9cff')
  })

  it('clones a preset into Custom and leaves the preset unchanged', () => {
    const before = BUILTIN_THEME_COLORS['retro-dark'].accent
    const edited = applyThemeColorEdit('retro-dark', undefined, 'accent', '#00FF00')
    expect(edited).toEqual({
      theme: 'custom',
      customThemeColors: { ...BUILTIN_THEME_COLORS['retro-dark'], accent: '#00ff00' },
    })
    expect(BUILTIN_THEME_COLORS['retro-dark'].accent).toBe(before)
    expect(applyThemeColorEdit('retro-dark', undefined, 'accent', 'nope')).toBeNull()
  })

  it('updates one custom token without cloning a preset again', () => {
    const custom: ThemeColorTokens = { ...BUILTIN_THEME_COLORS['pixquare-classic'], panel: '#ff00ff' }
    const edited = applyThemeColorEdit('custom', custom, 'text', '#111111')
    expect(edited?.theme).toBe('custom')
    expect(edited?.customThemeColors.panel).toBe('#ff00ff')
    expect(edited?.customThemeColors.text).toBe('#111111')
    expect(edited?.customThemeColors.accent).toBe('#e05336')
  })

  it('keeps saved custom colors when a built-in theme is selected', () => {
    const custom = { ...BUILTIN_THEME_COLORS['retro-dark'], accent: '#00ff00' }
    expect(selectStudioTheme('pixquare-classic', 'custom', custom)).toEqual({
      theme: 'pixquare-classic',
    })
    expect(selectStudioTheme('custom', 'pixquare-classic', custom)).toEqual({ theme: 'custom' })
    expect(selectStudioTheme('custom', 'dark-citrus', undefined).customThemeColors?.accent).toBe(
      '#f5a524',
    )
  })

  it('uses text luminance for the color scheme and the light checker', () => {
    expect(themeColorScheme(BUILTIN_THEME_COLORS['pixquare-classic'])).toBe('light')
    expect(themeColorScheme(BUILTIN_THEME_COLORS['retro-dark'])).toBe('dark')
    expect(themeColorScheme(BUILTIN_THEME_COLORS['dark-citrus'])).toBe('dark')
    expect(themeUsesLightChecker('pixquare-classic', undefined)).toBe(true)
    expect(themeUsesLightChecker('retro-dark', undefined)).toBe(false)
    const lightCustom = { ...BUILTIN_THEME_COLORS['retro-dark'], text: '#111111' }
    expect(themeUsesLightChecker('custom', lightCustom)).toBe(true)
    expect(themeUsesLightChecker('custom', BUILTIN_THEME_COLORS['retro-dark'])).toBe(false)
  })

  it('resets custom colors to the dark preset while staying on Custom', () => {
    expect(resetCustomThemeColors()).toEqual({
      theme: 'custom',
      customThemeColors: { ...BUILTIN_THEME_COLORS['retro-dark'] },
    })
  })

  it('normalizes unknown themes and partial custom colors without copying unchanged prefs', () => {
    expect(normalizeStudioTheme('nope')).toBe('retro-dark')
    expect(normalizeStudioTheme('custom')).toBe('custom')
    expect(normalizeCustomThemeColors(undefined)).toBeUndefined()
    const stored = { ...BUILTIN_THEME_COLORS['retro-dark'] }
    expect(normalizeCustomThemeColors(stored)).toBe(stored)
    const partial = normalizeCustomThemeColors({ accent: '#ABCDEF' })
    expect(partial?.accent).toBe('#abcdef')
    expect(partial?.bg).toBe('#0c0e11')
    expect(normalizeWorkspacePrefs(DEFAULT_PREFS)).toBe(DEFAULT_PREFS)
    const invalid = normalizeWorkspacePrefs({ ...DEFAULT_PREFS, theme: 'nope' as 'retro-dark' })
    expect(invalid.theme).toBe('retro-dark')
    expect(invalid).not.toBe(DEFAULT_PREFS)
  })
})
