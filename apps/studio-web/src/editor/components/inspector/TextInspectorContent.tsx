import { useRef } from 'react'
import { Icon } from '../../icons'
import { NumericInput } from '../../input/NumericInput'
import { useStudioText } from '../../localeContext'
import type { TextEditingController } from '../../state/useTextEditingState'
import {
  DEFAULT_TEXT_TOOL_CONFIG,
  TEXT_FONT_PRESETS,
  TEXT_TOOL_BOUNDS,
} from '../../tools/toolSystem'
import { StudioColorField } from '../StudioColorField'
import { TEXT_FONT_MIN, textFontMax } from '../textPlacement'
import { InspectorSection, PropertySliderRow } from './InspectorPrimitives'

export interface TextInspectorContentProps {
  readonly textEditing: TextEditingController
  readonly docWidth: number
  readonly docHeight: number
  readonly paletteColors: readonly string[]
  readonly onDone?: (() => void) | undefined
}

export function TextInspectorContent({
  textEditing,
  docWidth,
  docHeight,
  paletteColors,
  onDone,
}: TextInspectorContentProps) {
  const t = useStudioText()
  const fontInputRef = useRef<HTMLInputElement | null>(null)
  const {
    textValue,
    setTextValue,
    customFonts,
    addCustomFont,
    textColor,
    setTextColor,
    setTextColorActive,
    textX,
    textY,
    commitTextX,
    commitTextY,
    textPreviewOn,
    setTextPreviewOn,
    fontImportError,
    setFontImportError,
    fontFamily,
    fontSize,
    textAa,
    textThreshold,
    textAlign,
    textLineSpacing,
    textLetterSpacing,
    updateTextToolConfig,
    resetTextToolConfig,
    handleStampText,
  } = textEditing

  return (
    <InspectorSection
      title={t('pro.props.textSection')}
      badge={`${fontSize}px`}
      testId="props-section-text"
      headerAction={
        onDone ? (
          <button
            type="button"
            className="mini-button"
            data-testid="text-mode-done"
            aria-label={t('common.close')}
            title={t('common.close')}
            onClick={onDone}
          >
            <Icon name="close" />
          </button>
        ) : undefined
      }
    >
      <div className="settings-group">
        <label className="select-row">
          <span>{t('addTools.text.label')}</span>
          <input
            type="text"
            value={textValue}
            onChange={(e) => setTextValue(e.target.value)}
            placeholder={t('addTools.extra.textPlaceholder')}
          />
        </label>
        <label className="select-row">
          <span>{t('addTools.text.font')}</span>
          <div className="color-chip-row">
            <select
              data-testid="text-font-select"
              value={fontFamily}
              onChange={(e) => updateTextToolConfig({ fontFamily: e.target.value })}
            >
              {TEXT_FONT_PRESETS.map((preset) => (
                <option key={preset} value={preset}>
                  {preset === 'monospace'
                    ? t('addTools.text.fontMono')
                    : preset === 'sans-serif'
                      ? t('addTools.text.fontSans')
                      : preset === 'serif'
                        ? t('addTools.text.fontSerif')
                        : preset}
                </option>
              ))}
              {customFonts.map((f) => (
                <option key={f} value={f}>
                  {f}
                </option>
              ))}
            </select>
            <button type="button" className="button" onClick={() => fontInputRef.current?.click()}>
              {t('addTools.text.addFont')}
            </button>
            <input
              ref={fontInputRef}
              data-testid="text-font-upload"
              type="file"
              accept=".ttf,.otf,.woff,.woff2"
              className="hidden-input"
              onChange={(e) => {
                const file = e.target.files?.[0]
                if (!file) return
                const fontName = file.name.replace(/\.[^.]+$/, '')
                void file
                  .arrayBuffer()
                  .then((buf) => {
                    const face = new FontFace(fontName, buf)
                    return face.load().then((loaded) => {
                      document.fonts.add(loaded)
                      addCustomFont(fontName)
                      updateTextToolConfig({ fontFamily: fontName })
                      setFontImportError('')
                    })
                  })
                  .catch(() => {
                    setFontImportError(t('addTools.extra.fontLoadError'))
                  })
                e.target.value = ''
              }}
            />
          </div>
        </label>
        <PropertySliderRow
          label={t('addTools.text.size', { px: fontSize })}
          min={TEXT_FONT_MIN}
          max={textFontMax(docHeight)}
          step={1}
          unit="px"
          defaultValue={Math.min(textFontMax(docHeight), DEFAULT_TEXT_TOOL_CONFIG.fontSize)}
          commitOnValidChange
          value={fontSize}
          testId="text-font-size"
          numericTestId="text-font-size-num"
          onChange={(val) => updateTextToolConfig({ fontSize: val })}
        />
        <label className="select-row">
          <span>{t('addTools.text.pos')}</span>
          <div className="layer-props-pair">
            <NumericInput
              min={0}
              max={Math.max(0, docWidth - 1)}
              aria-label={t('addTools.text.posXAria')}
              value={textX}
              onCommit={commitTextX}
            />
            <NumericInput
              min={0}
              max={Math.max(0, docHeight - 1)}
              aria-label={t('addTools.text.posYAria')}
              value={textY}
              onCommit={commitTextY}
            />
          </div>
        </label>
        <label className="select-row">
          <span>{t('addTools.text.color')}</span>
          <StudioColorField
            label={t('addTools.text.colorAria')}
            value={textColor}
            paletteColors={paletteColors}
            onChange={setTextColor}
            onOpenChange={setTextColorActive}
          />
        </label>
        {fontImportError !== '' ? (
          <p className="text-font-error" data-testid="text-font-error">
            {fontImportError}
          </p>
        ) : null}
        <div className="select-row">
          <span>{t('addTools.text.align')}</span>
          <div className="segment-row" role="group" aria-label={t('addTools.text.align')}>
            {(
              [
                ['left', 'addTools.text.alignLeft'],
                ['center', 'addTools.text.alignCenter'],
                ['right', 'addTools.text.alignRight'],
              ] as const
            ).map(([alignMode, labelKey]) => (
              <button
                key={alignMode}
                type="button"
                className={textAlign === alignMode ? 'active' : ''}
                data-testid={`text-align-${alignMode}`}
                aria-pressed={textAlign === alignMode}
                onClick={() => updateTextToolConfig({ align: alignMode })}
              >
                {t(labelKey)}
              </button>
            ))}
          </div>
        </div>
        <PropertySliderRow
          label={t('addTools.text.lineSpacing')}
          min={TEXT_TOOL_BOUNDS.lineSpacing.min}
          max={TEXT_TOOL_BOUNDS.lineSpacing.max}
          step={1}
          unit="px"
          defaultValue={DEFAULT_TEXT_TOOL_CONFIG.lineSpacing}
          commitOnValidChange
          value={textLineSpacing}
          testId="text-line-spacing"
          numericTestId="text-line-spacing-num"
          onChange={(val) => updateTextToolConfig({ lineSpacing: val })}
        />
        <PropertySliderRow
          label={t('addTools.text.letterSpacing')}
          min={TEXT_TOOL_BOUNDS.letterSpacing.min}
          max={TEXT_TOOL_BOUNDS.letterSpacing.max}
          step={1}
          unit="px"
          defaultValue={DEFAULT_TEXT_TOOL_CONFIG.letterSpacing}
          commitOnValidChange
          value={textLetterSpacing}
          testId="text-letter-spacing"
          numericTestId="text-letter-spacing-num"
          onChange={(val) => updateTextToolConfig({ letterSpacing: val })}
        />
        <label className="check-row">
          <input
            type="checkbox"
            data-testid="text-preview-toggle"
            checked={textPreviewOn}
            onChange={(e) => setTextPreviewOn(e.target.checked)}
          />
          <span>{t('addTools.text.preview')}</span>
        </label>
        <details className="tool-fold">
          <summary>{t('addTools.text.rendering')}</summary>
          <label className="check-row">
            <input
              type="checkbox"
              data-testid="text-aa-toggle"
              checked={textAa}
              onChange={(e) => updateTextToolConfig({ antiAlias: e.target.checked })}
            />
            <span>{t('addTools.text.aa')}</span>
          </label>
          {!textAa ? (
            <PropertySliderRow
              label={t('addTools.text.alphaThresh')}
              min={TEXT_TOOL_BOUNDS.threshold.min}
              max={TEXT_TOOL_BOUNDS.threshold.max}
              step={1}
              defaultValue={DEFAULT_TEXT_TOOL_CONFIG.threshold}
              commitOnValidChange
              value={textThreshold}
              testId="text-alpha-threshold"
              numericTestId="text-alpha-threshold-num"
              onChange={(val) => updateTextToolConfig({ threshold: val })}
            />
          ) : null}
        </details>
        <p className="panel-note">{t('addTools.extra.textPreviewNote')}</p>
        <div className="settings-inline-actions">
          <button
            type="button"
            className="button button-subtle"
            data-testid="text-reset-defaults"
            onClick={resetTextToolConfig}
          >
            {t('addTools.text.resetDefaults')}
          </button>
          <button
            type="button"
            className="button button-accent"
            data-testid="text-stamp-btn"
            onClick={handleStampText}
          >
            {t('addTools.text.stampBtn')}
          </button>
        </div>
      </div>
    </InspectorSection>
  )
}
