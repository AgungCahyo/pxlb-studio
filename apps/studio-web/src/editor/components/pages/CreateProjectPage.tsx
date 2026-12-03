import { useEffect, useState } from 'react'
import type { PixelColorMode } from '@pxlb/document'
import { CANVAS_MIN_EDGE, canvasLimitMessage, canvasSizeWithinLimit, currentMaxCanvasEdge } from '../../canvasLimits'
import type { CommunityLaunchContext } from '../../community/contract'
import { evaluateNumericDraft } from '../../input/numericDraft'
import type { StudioLocale } from '../../locale'
import { useStudioText } from '../../localeContext'
import { PALETTE_PRESETS, resolveCommunityPalettePreset } from '../../model'
import { navigateTo } from '../../routing'
import { StudioColorField } from '../StudioColorField'
import { PublicFooter } from './PublicFooter'

export interface NewProjectConfig {
  readonly title: string
  readonly width: number
  readonly height: number
  readonly colorMode: PixelColorMode
  readonly paletteKey: string
  readonly paletteColors?: readonly string[]
  readonly background: { readonly kind: 'transparent' } | { readonly kind: 'solid'; readonly color: string }
}

const SIZE_PRESETS: readonly (readonly [number, number])[] = [
  [16, 16],
  [32, 32],
  [64, 64],
  [128, 128],
]

export function CreateProjectPage({
  locale,
  uiLanguage = 'system',
  onChangeLanguage,
  communityUrl,
  launchContext = null,
  onCreateProject,
}: {
  readonly locale: StudioLocale
  readonly uiLanguage?: StudioLocale | 'system' | undefined
  readonly onChangeLanguage?: ((next: StudioLocale | 'system') => void) | undefined
  readonly communityUrl: string
  readonly launchContext?: CommunityLaunchContext | null
  readonly onCreateProject: (config: NewProjectConfig) => void
}) {
  const t = useStudioText()
  const matchedPreset = resolveCommunityPalettePreset(launchContext?.palette)
  const [title, setTitle] = useState(() => launchContext?.theme || 'Untitled')
  const [width, setWidth] = useState(() => String(launchContext?.canvasWidth ?? 32))
  const [height, setHeight] = useState(() => String(launchContext?.canvasHeight ?? 32))
  const [colorMode, setColorMode] = useState<PixelColorMode>('indexed8')
  const [paletteKey, setPaletteKey] = useState(() => matchedPreset?.presetKey ?? 'Studio Default')
  const [backgroundKind, setBackgroundKind] = useState<'solid' | 'transparent'>('solid')
  const [backgroundColor, setBackgroundColor] = useState('#ffffff')
  const [errorMessage, setErrorMessage] = useState<string | null>(null)

  useEffect(() => {
    if (!launchContext) return
    if (launchContext.canvasWidth && launchContext.canvasHeight) {
      setWidth(String(launchContext.canvasWidth))
      setHeight(String(launchContext.canvasHeight))
    }
    if (launchContext.theme && title === 'Untitled') {
      setTitle(launchContext.theme)
    }
    const nextPreset = resolveCommunityPalettePreset(launchContext.palette)
    if (nextPreset) {
      setPaletteKey(nextPreset.presetKey)
    }
  }, [launchContext, title])

  const maxEdge = currentMaxCanvasEdge()

  function handleSubmit(event: React.FormEvent<HTMLFormElement>): void {
    event.preventDefault()
    const w = evaluateNumericDraft(width, { min: CANVAS_MIN_EDGE, max: maxEdge, integer: true })
    const h = evaluateNumericDraft(height, { min: CANVAS_MIN_EDGE, max: maxEdge, integer: true })
    if (!w.ok) {
      setErrorMessage(w.message)
      return
    }
    if (!h.ok) {
      setErrorMessage(h.message)
      return
    }
    if (!canvasSizeWithinLimit(w.value, h.value, maxEdge)) {
      setErrorMessage(canvasLimitMessage(maxEdge))
      return
    }
    setErrorMessage(null)
    onCreateProject({
      title: title.trim() || 'Untitled',
      width: w.value,
      height: h.value,
      colorMode,
      paletteKey,
      ...(launchContext?.paletteColors && paletteKey === 'Studio Default'
        ? { paletteColors: launchContext.paletteColors }
        : {}),
      background:
        backgroundKind === 'transparent'
          ? { kind: 'transparent' }
          : { kind: 'solid', color: backgroundColor },
    })
  }

  return (
    <div className="portal-scroll-shell" data-testid="create-project-page">
      <header className="portal-topbar">
        <a
          href="/dashboard"
          className="portal-brand"
          onClick={(event) => {
            event.preventDefault()
            navigateTo('/dashboard')
          }}
        >
          <span className="portal-brand-mark" aria-hidden="true">
            PX
          </span>
          <span>PXLB Studio</span>
        </a>
        <nav className="portal-topbar-actions" aria-label={t('portal.nav.newProjectAria')}>
          <button
            type="button"
            className="button"
            data-testid="new-project-back-dashboard"
            onClick={() => navigateTo('/dashboard')}
          >
            {t('portal.nav.backToDashboard')}
          </button>
        </nav>
      </header>

      <main className="create-project-main">
        <form className="create-project-card bevel-panel" onSubmit={handleSubmit}>
          <h1>{t('createProject.title')}</h1>
          <p className="portal-modal-copy">{t('createProject.subtitle')}</p>
          {launchContext && (launchContext.challenge || launchContext.group || launchContext.remixFrom) ? (
            <div className="community-context-box" data-testid="create-project-community-context">
              {launchContext.challenge ? (
                <span className="community-context-chip">
                  {t('community.bridge.challengeChip', { value: launchContext.challenge })}
                </span>
              ) : null}
              {launchContext.group ? (
                <span className="community-context-chip">
                  {t('community.bridge.groupChip', { value: launchContext.group })}
                </span>
              ) : null}
              {launchContext.remixFrom ? (
                <span className="community-context-chip">
                  {t('community.bridge.remixChip', { value: launchContext.remixFrom })}
                </span>
              ) : null}
            </div>
          ) : null}

          <div className="create-project-grid">
            <label className="create-field create-field-full">
              <span>{t('createProject.nameLabel')}</span>
              <input
                type="text"
                data-testid="create-project-name"
                maxLength={80}
                value={title}
                onChange={(event) => setTitle(event.target.value)}
              />
            </label>

            <label className="create-field">
              <span>{t('createProject.widthLabel')}</span>
              <input
                className="numeric-input"
                inputMode="numeric"
                autoComplete="off"
                data-testid="create-project-width"
                value={width}
                onChange={(event) => setWidth(event.target.value)}
              />
            </label>

            <label className="create-field">
              <span>{t('createProject.heightLabel')}</span>
              <input
                className="numeric-input"
                inputMode="numeric"
                autoComplete="off"
                data-testid="create-project-height"
                value={height}
                onChange={(event) => setHeight(event.target.value)}
              />
            </label>

            <div className="create-field create-field-full">
              <span>{t('createProject.sizePresets')}</span>
              <div className="preset-chips">
                {SIZE_PRESETS.map(([pw, ph]) => (
                  <button
                    key={`${pw}x${ph}`}
                    type="button"
                    className={`button tabular ${Number(width) === pw && Number(height) === ph ? 'active' : ''}`}
                    data-testid={`create-preset-${pw}x${ph}`}
                    onClick={() => {
                      setWidth(String(pw))
                      setHeight(String(ph))
                    }}
                  >
                    {pw}×{ph}
                  </button>
                ))}
              </div>
              <p className="panel-note tabular" data-testid="create-project-limit">
                {t('createProject.deviceLimit', { min: CANVAS_MIN_EDGE, max: maxEdge })}
              </p>
            </div>

            <label className="create-field">
              <span>{t('createProject.colorMode')}</span>
              <select
                data-testid="create-project-color-mode"
                value={colorMode}
                onChange={(event) => setColorMode(event.target.value as PixelColorMode)}
              >
                <option value="indexed8">{t('createProject.indexed')}</option>
                <option value="rgba8">{t('createProject.rgba')}</option>
              </select>
            </label>

            <label className="create-field">
              <span>{t('createProject.palettePreset')}</span>
              <select
                data-testid="create-project-palette"
                value={paletteKey}
                onChange={(event) => setPaletteKey(event.target.value)}
              >
                {Object.keys(PALETTE_PRESETS).map((key) => (
                  <option key={key} value={key}>
                    {key}
                  </option>
                ))}
              </select>
            </label>

            <div className="create-field create-field-full">
              <span>{t('createProject.backgroundLabel')}</span>
              <div className="create-bg-row">
                <button
                  type="button"
                  className={`button ${backgroundKind === 'solid' ? 'active' : ''}`}
                  data-testid="create-bg-solid"
                  onClick={() => setBackgroundKind('solid')}
                >
                  {t('createProject.bgSolid')}
                </button>
                <button
                  type="button"
                  className={`button ${backgroundKind === 'transparent' ? 'active' : ''}`}
                  data-testid="create-bg-transparent"
                  onClick={() => setBackgroundKind('transparent')}
                >
                  {t('createProject.bgTransparent')}
                </button>
                {backgroundKind === 'solid' ? (
                  <div className="create-bg-picker">
                    <input
                      type="color"
                      className="hidden-color-input"
                      tabIndex={-1}
                      aria-hidden="true"
                      data-testid="create-bg-color"
                      value={backgroundColor}
                      onChange={(event) => setBackgroundColor(event.target.value)}
                    />
                    <StudioColorField
                      testId="create-bg-color-toggle"
                      label={t('createProject.bgColorAria')}
                      value={backgroundColor}
                      paletteColors={PALETTE_PRESETS[paletteKey] ?? []}
                      onChange={setBackgroundColor}
                    />
                    <span className="tabular">{backgroundColor.toUpperCase()}</span>
                  </div>
                ) : null}
              </div>
            </div>
          </div>

          {errorMessage !== null ? (
            <p className="portal-error-banner" data-testid="create-project-error" role="alert">
              {errorMessage}
            </p>
          ) : null}

          <div className="create-project-actions">
            <button
              type="button"
              className="button"
              onClick={() => navigateTo('/dashboard')}
            >
              {t('common.cancel')}
            </button>
            <button
              type="submit"
              className="button button-accent"
              data-testid="create-project-submit"
            >
              {t('createProject.submit')}
            </button>
          </div>
        </form>
      </main>

      <PublicFooter
        locale={locale}
        communityUrl={communityUrl}
        uiLanguage={uiLanguage}
        onChangeLanguage={onChangeLanguage}
      />
    </div>
  )
}
