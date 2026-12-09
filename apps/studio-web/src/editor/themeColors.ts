import type { CSSProperties } from 'react'

export type StudioTheme = 'retro-dark' | 'pixquare-classic' | 'dark-citrus' | 'custom'

export const THEME_COLOR_KEYS = [
  'bg',
  'viewport',
  'panel',
  'panelRaised',
  'bevelHi',
  'bevelLo',
  'border',
  'text',
  'muted',
  'accent',
  'accentInk',
  'focus',
] as const

export type ThemeColorKey = (typeof THEME_COLOR_KEYS)[number]

export type ThemeColorTokens = Record<ThemeColorKey, string>

export const THEME_COLOR_VARS: Record<ThemeColorKey, string> = {
  bg: '--bg',
  viewport: '--viewport-bg',
  panel: '--panel',
  panelRaised: '--panel-raised',
  bevelHi: '--bevel-hi',
  bevelLo: '--bevel-lo',
  border: '--border',
  text: '--text',
  muted: '--muted',
  accent: '--accent',
  accentInk: '--accent-ink',
  focus: '--focus',
}

export const THEME_COLOR_LABELS: Record<ThemeColorKey, string> = {
  bg: 'Background',
  viewport: 'Viewport',
  panel: 'Panel',
  panelRaised: 'Raised panel',
  bevelHi: 'Highlight',
  bevelLo: 'Shadow',
  border: 'Border',
  text: 'Text',
  muted: 'Muted text',
  accent: 'Accent',
  accentInk: 'Accent ink',
  focus: 'Focus',
}

const FOCUS = '#5b9cff'

export const BUILTIN_THEME_COLORS: Record<Exclude<StudioTheme, 'custom'>, ThemeColorTokens> = {
  'retro-dark': {
    bg: '#0c0e11',
    viewport: '#12151a',
    panel: '#161a20',
    panelRaised: '#1e232b',
    bevelHi: '#343b46',
    bevelLo: '#07080a',
    border: '#2b313c',
    text: '#e6e9ee',
    muted: '#8f98a6',
    accent: '#ff6b45',
    accentInk: '#1a0d08',
    focus: FOCUS,
  },
  'pixquare-classic': {
    bg: '#6f737a',
    viewport: '#7a7e86',
    panel: '#c6cbd2',
    panelRaised: '#d8dde3',
    bevelHi: '#f2f4f7',
    bevelLo: '#24262a',
    border: '#1e2024',
    text: '#16181c',
    muted: '#4b5059',
    accent: '#e05336',
    accentInk: '#ffffff',
    focus: FOCUS,
  },
  'dark-citrus': {
    bg: '#10110e',
    viewport: '#171814',
    panel: '#1c1d18',
    panelRaised: '#262821',
    bevelHi: '#3f4337',
    bevelLo: '#080907',
    border: '#34372d',
    text: '#eef0e6',
    muted: '#9da192',
    accent: '#f5a524',
    accentInk: '#1a1204',
    focus: FOCUS,
  },
}

export function normalizeHexColor(value: string): string | null {
  const match = /^#?([0-9a-fA-F]{6})$/.exec(value.trim())
  const digits = match?.[1]
  if (digits === undefined) return null
  return `#${digits.toLowerCase()}`
}

export function normalizeStudioTheme(value: unknown): StudioTheme {
  if (
    value === 'retro-dark' ||
    value === 'pixquare-classic' ||
    value === 'dark-citrus' ||
    value === 'custom'
  ) {
    return value
  }
  return 'retro-dark'
}

export function normalizeCustomThemeColors(value: unknown): ThemeColorTokens | undefined {
  if (value === undefined) return undefined
  const fallback = BUILTIN_THEME_COLORS['retro-dark']
  if (value === null || typeof value !== 'object') return { ...fallback }
  const source = value as Partial<Record<string, unknown>>
  const next = { ...fallback }
  let unchanged = true
  for (const key of THEME_COLOR_KEYS) {
    const raw = source[key]
    const hex = typeof raw === 'string' ? normalizeHexColor(raw) : null
    if (hex === null) {
      unchanged = false
      continue
    }
    next[key] = hex
    if (hex !== raw) unchanged = false
  }
  return unchanged ? (value as ThemeColorTokens) : next
}

export function resolveThemeColors(
  theme: StudioTheme,
  custom: ThemeColorTokens | undefined,
): ThemeColorTokens {
  if (theme === 'custom') return custom ?? BUILTIN_THEME_COLORS['retro-dark']
  return BUILTIN_THEME_COLORS[theme]
}

export function applyThemeColorEdit(
  theme: StudioTheme,
  custom: ThemeColorTokens | undefined,
  key: ThemeColorKey,
  hex: string,
): { theme: 'custom'; customThemeColors: ThemeColorTokens } | null {
  const normalized = normalizeHexColor(hex)
  if (normalized === null) return null
  const base =
    theme === 'custom'
      ? { ...(custom ?? BUILTIN_THEME_COLORS['retro-dark']) }
      : { ...BUILTIN_THEME_COLORS[theme] }
  base[key] = normalized
  return { theme: 'custom', customThemeColors: base }
}

export function selectStudioTheme(
  next: StudioTheme,
  current: StudioTheme,
  custom: ThemeColorTokens | undefined,
): { theme: StudioTheme; customThemeColors?: ThemeColorTokens } {
  if (next !== 'custom') return { theme: next }
  if (custom !== undefined) return { theme: 'custom' }
  const source = current === 'custom' ? 'retro-dark' : current
  return { theme: 'custom', customThemeColors: { ...BUILTIN_THEME_COLORS[source] } }
}

export function resetCustomThemeColors(): { theme: 'custom'; customThemeColors: ThemeColorTokens } {
  return { theme: 'custom', customThemeColors: { ...BUILTIN_THEME_COLORS['retro-dark'] } }
}

function channel(hex: string, index: number): number {
  return Number.parseInt(hex.slice(1 + index * 2, 3 + index * 2), 16)
}

export function isDarkText(hex: string): boolean {
  const normalized = normalizeHexColor(hex)
  if (normalized === null) return false
  const luminance =
    (0.2126 * channel(normalized, 0) +
      0.7152 * channel(normalized, 1) +
      0.0722 * channel(normalized, 2)) /
    255
  return luminance < 0.5
}

export function themeColorScheme(colors: ThemeColorTokens): 'light' | 'dark' {
  return isDarkText(colors.text) ? 'light' : 'dark'
}

export function themeUsesLightChecker(
  theme: StudioTheme,
  custom: ThemeColorTokens | undefined,
): boolean {
  if (theme === 'pixquare-classic') return true
  if (theme !== 'custom') return false
  return themeColorScheme(resolveThemeColors('custom', custom)) === 'light'
}

function relativeLuminance(hex: string): number {
  const linear = [0, 1, 2].map((idx) => {
    const c = channel(hex, idx) / 255
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
  })
  return 0.2126 * linear[0]! + 0.7152 * linear[1]! + 0.0722 * linear[2]!
}

function contrastRatio(hexA: string, hexB: string): number {
  const lumA = relativeLuminance(hexA)
  const lumB = relativeLuminance(hexB)
  const hi = Math.max(lumA, lumB)
  const lo = Math.min(lumA, lumB)
  return (hi + 0.05) / (lo + 0.05)
}

export function customThemeStyle(custom: ThemeColorTokens | undefined): CSSProperties {
  const colors = resolveThemeColors('custom', custom)
  const textHex = normalizeHexColor(colors.text) ?? '#e6e9ee'
  const darkInput = '#101318'
  const lightInput = '#eef1f5'
  const inputBg =
    contrastRatio(textHex, lightInput) >= contrastRatio(textHex, darkInput)
      ? lightInput
      : darkInput
  const style: Record<string, string> = {
    colorScheme: themeColorScheme(colors),
    '--input-bg': inputBg,
  }
  for (const key of THEME_COLOR_KEYS) {
    style[THEME_COLOR_VARS[key]] = colors[key]
  }
  return style as CSSProperties
}
