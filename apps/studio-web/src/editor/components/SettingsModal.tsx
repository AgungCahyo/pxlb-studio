import type { ArtworkStats, PixelColorMode } from '@pxlb/document'
import { useEffect, useState } from 'react'
import { StudioColorField } from './StudioColorField'
import { NumericInput } from '../input/NumericInput'
import {
  SHORTCUT_CATEGORY_LABELS,
  SHORTCUT_CATEGORY_ORDER,
  SHORTCUT_DESCRIPTORS,
  assignShortcutBinding,
  extractShortcutOverrides,
  formatShortcutForDisplay,
  resolveKeyboardShortcuts,
  shortcutFromKeyboardEvent,
  type ShortcutActionId,
} from '../config/keyboardShortcuts'
import {
  DEFAULT_JOYSTICK_RESET_AFTER,
  DEFAULT_JOYSTICK_SLOTS,
  JOYSTICK_ACTIONS,
  JOYSTICK_ACTION_META,
  JOYSTICK_SLOT_COUNT,
  normalizeJoystickResetAfter,
  normalizeJoystickSlots,
  type JoystickPosition,
  type JoystickQuickAction,
  type JoystickSlot,
} from '../config/joystickSlots'
import {
  BACKUP_COUNT_OPTIONS,
  BACKUP_INTERVAL_OPTIONS,
  type BackupDestination,
} from '../backups'
import { resolveEffectiveLayerDockPosition } from '../config/workspaceDefaults'
import { Icon } from '../icons'
import type { OnionSkinConfig, ToolId } from '../model'
import {
  DEFAULT_ARTWORK_STATS,
  formatTimeSpent,
  normalizeArtworkStats,
} from '../stats'
import type { SqueezeMode } from './QuickActionMenu'
import { STUDIO_LOCALES, type StudioLocale } from '../locale'
import { useStudioText } from '../localeContext'
import {
  THEME_COLOR_KEYS,
  THEME_COLOR_LABELS,
  applyThemeColorEdit,
  resetCustomThemeColors,
  resolveThemeColors,
  selectStudioTheme,
  type StudioTheme,
  type ThemeColorTokens,
} from '../themeColors'

export type { StudioTheme }

export type SettingsTab = 'general' | 'canvas' | 'drawing' | 'animation' | 'features' | 'keyboard'

export type ThreeFingerSlideMode = 'size-opacity' | 'frames' | 'off'
export type PencilDoubleTapAction = 'eraser' | 'eyedropper' | 'grid' | 'undo'
export type LayerPanelDockPosition = 'bottom' | 'left' | 'right'

export interface WorkspacePreferences {
  readonly theme: StudioTheme
  readonly customThemeColors?: ThemeColorTokens
  readonly uiLanguage?: StudioLocale | null
  readonly layerPanelPosition: LayerPanelDockPosition
  readonly layerOnlyPanel: boolean
  readonly expandedWidthTimeline: boolean
  readonly leftHanded: boolean
  readonly autoSave: boolean
  readonly backupEnabled?: boolean
  readonly backupIntervalMinutes?: number
  readonly backupMaxCount?: number
  readonly backupDestination?: BackupDestination
  readonly showToasts: boolean
  readonly showOpacity: boolean
  readonly showHistoryButtons: boolean
  readonly showPixelGrid: boolean
  readonly gridThreshold: number
  readonly tiledMode: boolean
  readonly pixelPerfect: boolean
  readonly returnAfterEyedropper: boolean
  readonly sliderQuickTool: ToolId
  readonly sizeBookmarks: readonly number[]
  readonly opacityBookmarks: readonly number[]
  readonly quickPinchFit: boolean
  readonly canvasRotationEnabled: boolean
  readonly threeFingerSlide: ThreeFingerSlideMode
  readonly swipeNavigateFrames: boolean
  readonly longPressEyedropper: boolean
  readonly pencilSqueezeMode: SqueezeMode
  readonly pencilDoubleTapAction: PencilDoubleTapAction
  readonly onionSkin: OnionSkinConfig
  readonly layerFlashEnabled?: boolean
  readonly pasteAtOriginalCoord?: boolean
  readonly quickShapeHoldLine?: boolean
  readonly indicesStartAtZero?: boolean
  readonly keyboardShortcuts?: Partial<Record<ShortcutActionId, string>>
  readonly joystickSlots?: readonly JoystickSlot[]
  readonly joystickResetAfter?: readonly boolean[]
  readonly joystickPosition?: JoystickPosition
  readonly pressureSizeEnabled?: boolean
  readonly pressureDitherEnabled?: boolean
  readonly pressureCurve?: 'linear' | 'soft' | 'firm' | 'custom'
  readonly pressureCurveGamma?: number
}

interface SettingsModalProps {
  readonly open: boolean
  readonly prefs: WorkspacePreferences
  readonly colorMode?: PixelColorMode
  readonly uniqueColorCount?: number
  readonly artworkTitle?: string
  readonly artworkStats?: ArtworkStats
  readonly hasPersistedClipboard?: boolean
  readonly storageBackend?: 'indexeddb' | 'localstorage'
  readonly syncedFileName?: string | null
  readonly modules: {
    readonly gestureOpen: boolean
    readonly paletteOpen: boolean
    readonly layersOpen: boolean
    readonly previewOpen: boolean
    readonly symmetryOpen: boolean
    readonly referenceOpen: boolean
    readonly contextOpen: boolean
    readonly handyJoystickOpen?: boolean
  }
  readonly onUpdatePrefs: (patch: Partial<WorkspacePreferences>) => void
  readonly onToggleModule: (key: keyof SettingsModalProps['modules'], value: boolean) => void
  readonly onFlipCanvas: (direction: 'horizontal' | 'vertical') => void
  readonly onResetLayout: () => void
  readonly onConvertColorMode?: (mode: PixelColorMode) => void
  readonly onSyncProjectFile?: () => void
  readonly onSaveProjectCopy?: () => void
  readonly onClearPersistedClipboard?: () => void
  readonly onOpenResizeCanvas?: () => void
  readonly onOpenGuidesGrids?: () => void
  readonly onOpenPostProcessing?: () => void
  readonly onCaptureStateChange?: (capturing: boolean) => void
  readonly onNotify?: (message: string) => void
  readonly onOpenShortcutsReference?: () => void
  readonly requestedTab?: { readonly tab: SettingsTab; readonly nonce: number } | null
  readonly onClose: () => void
}

export function SettingsModal({
  open,
  prefs,
  colorMode = 'indexed8',
  uniqueColorCount = 0,
  artworkTitle = 'Untitled',
  artworkStats = DEFAULT_ARTWORK_STATS,
  hasPersistedClipboard = false,
  storageBackend = 'indexeddb',
  syncedFileName = null,
  modules,
  onUpdatePrefs,
  onToggleModule,
  onFlipCanvas,
  onResetLayout,
  onConvertColorMode,
  onSyncProjectFile,
  onSaveProjectCopy,
  onClearPersistedClipboard,
  onOpenResizeCanvas,
  onOpenGuidesGrids,
  onOpenPostProcessing,
  onCaptureStateChange,
  onNotify,
  onOpenShortcutsReference,
  requestedTab = null,
  onClose,
}: SettingsModalProps) {
  const t = useStudioText()
  const [tab, setTab] = useState<SettingsTab>('features')
  const [statsOpen, setStatsOpen] = useState(false)
  const [shortcutQuery, setShortcutQuery] = useState('')
  const [capturingActionId, setCapturingActionId] = useState<ShortcutActionId | null>(null)

  useEffect(() => {
    if (requestedTab != null) {
      setTab(requestedTab.tab)
    }
  }, [requestedTab])

  useEffect(() => {
    if (!open || tab !== 'general') {
      setStatsOpen(false)
    }
  }, [open, tab])

  useEffect(() => {
    const active = open && tab === 'keyboard' && capturingActionId !== null
    onCaptureStateChange?.(active)
    return () => {
      onCaptureStateChange?.(false)
    }
  }, [open, tab, capturingActionId, onCaptureStateChange])

  useEffect(() => {
    if (!open || tab !== 'keyboard') {
      setCapturingActionId(null)
    }
  }, [open, tab])

  useEffect(() => {
    if (!open || tab !== 'keyboard' || capturingActionId === null) return
    const onCaptureKeyDown = (event: KeyboardEvent): void => {
      event.preventDefault()
      event.stopPropagation()
      if (event.key === 'Escape') {
        setCapturingActionId(null)
        return
      }
      if (
        event.key === 'Shift' ||
        event.key === 'Control' ||
        event.key === 'Alt' ||
        event.key === 'Meta'
      ) {
        return
      }
      const combo = shortcutFromKeyboardEvent(event)
      if (combo === null) {
        onNotify?.('Press a letter, number, function, arrow, or punctuation key')
        return
      }
      const currentMap = resolveKeyboardShortcuts(prefs.keyboardShortcuts)
      const { nextMap, clearedActionId } = assignShortcutBinding(
        currentMap,
        capturingActionId,
        combo,
      )
      onUpdatePrefs({ keyboardShortcuts: extractShortcutOverrides(nextMap) })
      setCapturingActionId(null)
      if (clearedActionId !== null) {
        const clearedLabel =
          SHORTCUT_DESCRIPTORS.find((d) => d.id === clearedActionId)?.label ?? clearedActionId
        onNotify?.(
          `Assigned ${formatShortcutForDisplay(combo)} (cleared from ${clearedLabel})`,
        )
      }
    }
    window.addEventListener('keydown', onCaptureKeyDown, true)
    return () => {
      window.removeEventListener('keydown', onCaptureKeyDown, true)
    }
  }, [open, tab, capturingActionId, prefs.keyboardShortcuts, onUpdatePrefs, onNotify])

  if (!open) return null

  return (
    <div
      className="settings-popover pixquare-settings"
      role="dialog"
      aria-label={t('settings.dialog')}
      data-testid="settings-dialog"
      onPointerDown={(event) => event.stopPropagation()}
    >
      <header className="dock-head">
        <span>{t('settings.title')}</span>
        <button
          type="button"
          className="mini-button"
          aria-label={t('settings.close')}
          onClick={onClose}
        >
          <Icon name="chevron" />
        </button>
      </header>

      <div className="settings-tabs" role="tablist">
        {(
          [
            ['general', 'settings.tab.general'],
            ['canvas', 'settings.tab.canvas'],
            ['drawing', 'settings.tab.drawing'],
            ['animation', 'settings.tab.animation'],
            ['keyboard', 'settings.tab.keyboard'],
            ['features', 'settings.tab.features'],
          ] as const
        ).map(([id, messageId]) => (
          <button
            key={id}
            type="button"
            role="tab"
            data-testid={`settings-tab-${id}`}
            aria-selected={tab === id}
            className={`settings-tab ${tab === id ? 'active' : ''}`}
            onClick={() => setTab(id)}
          >
            {t(messageId)}
          </button>
        ))}
      </div>

      <div className="settings-body">
        {tab === 'general' ? (
          statsOpen ? (
            (() => {
              const resolvedStats = normalizeArtworkStats(artworkStats)
              return (
                <div className="settings-group artwork-stats-panel" data-testid="artwork-stats-panel">
                  <div className="artwork-stats-header">
                    <button
                      type="button"
                      className="button"
                      data-testid="stats-back-btn"
                      onClick={() => setStatsOpen(false)}
                    >
                      &larr; General
                    </button>
                    <span className="artwork-stats-title" title={artworkTitle}>
                      {artworkTitle}
                    </span>
                  </div>
                  <div className="artwork-stats-list">
                    <div className="artwork-stats-row">
                      <span>Time spent</span>
                      <strong
                        className="artwork-stats-value tabular"
                        data-testid="stats-time-spent"
                        title={`${resolvedStats.timeSpentSeconds} seconds`}
                      >
                        {formatTimeSpent(resolvedStats.timeSpentSeconds)}
                      </strong>
                    </div>
                    <div className="artwork-stats-row">
                      <span>Stroke count</span>
                      <strong
                        className="artwork-stats-value tabular"
                        data-testid="stats-stroke-count"
                      >
                        {resolvedStats.strokeCount}
                      </strong>
                    </div>
                    <div className="artwork-stats-row">
                      <span>Undos</span>
                      <strong
                        className="artwork-stats-value tabular"
                        data-testid="stats-undo-count"
                      >
                        {resolvedStats.undoCount}
                      </strong>
                    </div>
                    <div className="artwork-stats-row">
                      <span>Redos</span>
                      <strong
                        className="artwork-stats-value tabular"
                        data-testid="stats-redo-count"
                      >
                        {resolvedStats.redoCount}
                      </strong>
                    </div>
                  </div>
                  <p className="panel-note">
                    Recorded automatically per artwork and saved inside native .px files and Gallery entries.
                  </p>
                </div>
              )
            })()
          ) : (
            <div className="settings-group">
              <label className="select-row">
                <span>{t('settings.language')}</span>
                <select
                  data-testid="settings-language"
                  aria-label={t('settings.language')}
                  value={prefs.uiLanguage ?? 'system'}
                  onChange={(e) => {
                    const value = e.target.value
                    onUpdatePrefs({
                      uiLanguage: value === 'system' ? null : (value as StudioLocale),
                    })
                  }}
                >
                  <option value="system">{t('settings.language.system')}</option>
                  {STUDIO_LOCALES.map((entry) => (
                    <option key={entry.id} value={entry.id}>
                      {entry.nativeName}
                    </option>
                  ))}
                </select>
              </label>
              <p className="panel-note" data-testid="settings-language-note">
                {t('settings.language.note')}
              </p>
              <label className="select-row">
                <span>{t('settings.theme')}</span>
                <select
                  data-testid="settings-theme"
                  aria-label={t('settings.themeAria')}
                  value={prefs.theme}
                  onChange={(e) =>
                    onUpdatePrefs(
                      selectStudioTheme(
                        e.target.value as StudioTheme,
                        prefs.theme,
                        prefs.customThemeColors,
                      ),
                    )
                  }
                >
                  <option value="retro-dark">Pixquare Dark</option>
                  <option value="pixquare-classic">Pixquare Classic Gray</option>
                  <option value="dark-citrus">Dark Citrus</option>
                  <option value="custom">Custom</option>
                </select>
              </label>
              <div className="theme-color-grid" data-testid="theme-color-editor">
                {THEME_COLOR_KEYS.map((key) => {
                  const colors = resolveThemeColors(prefs.theme, prefs.customThemeColors)
                  return (
                    <div key={key} className="theme-color-row">
                      <span>{THEME_COLOR_LABELS[key]}</span>
                      <StudioColorField
                        label={THEME_COLOR_LABELS[key]}
                        value={colors[key]}
                        testId={`theme-color-${key}`}
                        onChange={(hex) => {
                          const patch = applyThemeColorEdit(
                            prefs.theme,
                            prefs.customThemeColors,
                            key,
                            hex,
                          )
                          if (patch) onUpdatePrefs(patch)
                        }}
                      />
                    </div>
                  )
                })}
              </div>
              <p className="panel-note" data-testid="theme-color-note">
                Editing a color switches the theme to Custom. Built-in themes stay unchanged.
              </p>
              {prefs.theme === 'custom' ? (
                <div className="theme-color-actions">
                  <button
                    type="button"
                    className="mini-button"
                    data-testid="theme-custom-reset"
                    onClick={() => onUpdatePrefs(resetCustomThemeColors())}
                  >
                    Reset custom colors
                  </button>
                </div>
              ) : null}
              <label className="select-row">
                <span>{t('settings.layerPanel')}</span>
                <select
                  data-testid="settings-layer-panel-position"
                  aria-label={t('settings.layerPanel')}
                  value={prefs.layerPanelPosition ?? 'bottom'}
                  onChange={(e) =>
                    onUpdatePrefs({ layerPanelPosition: e.target.value as LayerPanelDockPosition })
                  }
                >
                  <option value="bottom">{t('settings.layerPanel.bottom')}</option>
                  <option value="left">{t('settings.layerPanel.left')}</option>
                  <option value="right">{t('settings.layerPanel.right')}</option>
                </select>
              </label>
              <label className="check-row">
                <input
                  type="checkbox"
                  data-testid="settings-layer-only-panel"
                  checked={prefs.layerOnlyPanel}
                  onChange={(e) => onUpdatePrefs({ layerOnlyPanel: e.target.checked })}
                />
                Layer-only panel (hide frames, large thumbnails)
              </label>
              {(() => {
                const bottomDockActive = resolveEffectiveLayerDockPosition(prefs) === 'bottom'
                return (
                  <label
                    className={`check-row ${!bottomDockActive ? 'disabled' : ''}`}
                    title={
                      bottomDockActive
                        ? 'Expand the bottom timeline across the full screen width'
                        : 'Available only when the layer panel is docked to Bottom'
                    }
                  >
                    <input
                      type="checkbox"
                      data-testid="settings-expanded-width-timeline"
                      checked={Boolean(prefs.expandedWidthTimeline)}
                      disabled={!bottomDockActive}
                      onChange={(e) => onUpdatePrefs({ expandedWidthTimeline: e.target.checked })}
                    />
                    <span>
                      Expanded width timeline
                      {!bottomDockActive ? ' (Bottom dock only)' : ''}
                    </span>
                  </label>
                )
              })()}
              <label className="check-row">
                <input
                  type="checkbox"
                  data-testid="settings-auto-backup"
                  checked={prefs.backupEnabled === true}
                  onChange={(e) => onUpdatePrefs({ backupEnabled: e.target.checked })}
                />
                Auto-backup versions
              </label>
              {prefs.backupEnabled === true ? (
                <div className="joystick-slot-config" data-testid="settings-backup-config">
                  <label className="select-row">
                    <span>Interval</span>
                    <select
                      data-testid="settings-backup-interval"
                      aria-label="Backup interval"
                      value={String(prefs.backupIntervalMinutes ?? 15)}
                      onChange={(e) => onUpdatePrefs({ backupIntervalMinutes: Number(e.target.value) })}
                    >
                      {BACKUP_INTERVAL_OPTIONS.map((minutes) => (
                        <option key={minutes} value={minutes}>
                          {minutes === 1 ? '1 minute' : `${minutes} minutes`}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="select-row">
                    <span>Versions</span>
                    <select
                      data-testid="settings-backup-count"
                      aria-label="Backup version count"
                      value={String(prefs.backupMaxCount ?? 5)}
                      onChange={(e) => onUpdatePrefs({ backupMaxCount: Number(e.target.value) })}
                    >
                      {BACKUP_COUNT_OPTIONS.map((count) => (
                        <option key={count} value={count}>
                          {count}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="select-row">
                    <span>Storage</span>
                    <select
                      data-testid="settings-backup-destination"
                      aria-label="Backup storage"
                      value={prefs.backupDestination ?? 'device'}
                      onChange={(e) =>
                        onUpdatePrefs({ backupDestination: e.target.value as BackupDestination })
                      }
                    >
                      <option value="device">On this device</option>
                      <option value="icloud">iCloud</option>
                    </select>
                  </label>
                  {prefs.backupDestination === 'icloud' ? (
                    <p className="panel-note" data-testid="settings-backup-icloud-note">
                      This browser has no iCloud Drive. Versions stay in on-device storage.
                    </p>
                  ) : null}
                </div>
              ) : null}
              <label className="check-row">
                <input
                  type="checkbox"
                  checked={prefs.autoSave}
                  onChange={(e) => onUpdatePrefs({ autoSave: e.target.checked })}
                />
                Auto-save to gallery
              </label>
              <label className="check-row">
                <input
                  type="checkbox"
                  checked={prefs.showToasts}
                  onChange={(e) => onUpdatePrefs({ showToasts: e.target.checked })}
                />
                Toast notifications
              </label>
              <label className="check-row">
                <input
                  type="checkbox"
                  checked={prefs.showOpacity}
                  onChange={(e) => onUpdatePrefs({ showOpacity: e.target.checked })}
                />
                Stroke opacity slider
              </label>
              <label className="check-row">
                <input
                  type="checkbox"
                  checked={prefs.showHistoryButtons}
                  onChange={(e) => onUpdatePrefs({ showHistoryButtons: e.target.checked })}
                />
                Undo and redo buttons
              </label>
              <label
                className="check-row"
                title="Start timeline frame numbers and tileset indices at 0 instead of 1"
              >
                <input
                  type="checkbox"
                  data-testid="settings-indices-start-at-zero"
                  checked={Boolean(prefs.indicesStartAtZero)}
                  onChange={(e) => onUpdatePrefs({ indicesStartAtZero: e.target.checked })}
                />
                Indices start at 0 (0-based frames &amp; tiles)
              </label>
              {(() => {
                const resolvedStats = normalizeArtworkStats(artworkStats)
                return (
                  <div className="layer-props-section">
                    <div className="scope-row">
                      <span>
                        Artwork Stats
                        <span className="artwork-stats-inline-hint tabular">
                          {' '}
                          ({formatTimeSpent(resolvedStats.timeSpentSeconds)} &middot;{' '}
                          {resolvedStats.strokeCount} strokes)
                        </span>
                      </span>
                      <button
                        type="button"
                        className="button"
                        data-testid="settings-open-stats"
                        onClick={() => setStatsOpen(true)}
                      >
                        Stats
                      </button>
                    </div>
                  </div>
                )
              })()}
              <div className="layer-props-section">
                <div className="scope-row">
                  <span>Local Storage</span>
                  <span className="tabular">{storageBackend === 'indexeddb' ? 'IndexedDB (Unlimited)' : 'Browser Fallback'}</span>
                </div>
                {onSyncProjectFile || onSaveProjectCopy ? (
                  <div className="settings-inline-actions">
                    {onSyncProjectFile ? (
                      <button
                        type="button"
                        data-testid="settings-sync-file"
                        onClick={onSyncProjectFile}
                      >
                        {syncedFileName ? `Sync: ${syncedFileName}` : 'Sync Project File (.pxlb/.px)'}
                      </button>
                    ) : null}
                    {onSaveProjectCopy ? (
                      <button
                        type="button"
                        data-testid="settings-save-copy"
                        onClick={onSaveProjectCopy}
                      >
                        Save Copy
                      </button>
                    ) : null}
                  </div>
                ) : null}
              </div>
            </div>
          )
        ) : null}

        {tab === 'canvas' ? (
          <div className="settings-group">
            <label className="check-row">
              <input
                type="checkbox"
                checked={prefs.showPixelGrid}
                onChange={(e) => onUpdatePrefs({ showPixelGrid: e.target.checked })}
              />
              Pixel grid overlay
            </label>
            <label className="select-row">
              <span>Grid zoom threshold</span>
              <NumericInput
                min={2}
                max={16}
                aria-label="Grid zoom threshold"
                value={prefs.gridThreshold}
                onCommit={(gridThreshold) => onUpdatePrefs({ gridThreshold })}
              />
            </label>
            <label className="check-row">
              <input
                type="checkbox"
                checked={prefs.tiledMode}
                onChange={(e) => onUpdatePrefs({ tiledMode: e.target.checked })}
              />
              Tiled mode (3×3 preview)
            </label>
            <label className="check-row">
              <input
                type="checkbox"
                checked={prefs.quickPinchFit}
                onChange={(e) => onUpdatePrefs({ quickPinchFit: e.target.checked })}
              />
              Quick pinch to fit canvas
            </label>
            <label className="check-row">
              <input
                type="checkbox"
                checked={prefs.canvasRotationEnabled}
                onChange={(e) => onUpdatePrefs({ canvasRotationEnabled: e.target.checked })}
              />
              Two-finger canvas rotation
            </label>
            <div className="settings-inline-actions">
              <button type="button" onClick={() => onFlipCanvas('horizontal')}>
                <Icon name="flip-h" /> Flip H
              </button>
              <button type="button" onClick={() => onFlipCanvas('vertical')}>
                <Icon name="flip-v" /> Flip V
              </button>
            </div>
            {(onOpenResizeCanvas !== undefined || onOpenGuidesGrids !== undefined || onOpenPostProcessing !== undefined) ? (
              <div className="settings-inline-actions">
                {onOpenResizeCanvas !== undefined ? (
                  <button
                    type="button"
                    onClick={() => {
                      onClose()
                      onOpenResizeCanvas()
                    }}
                  >
                    Resize Canvas
                  </button>
                ) : null}
                {onOpenGuidesGrids !== undefined ? (
                  <button
                    type="button"
                    onClick={() => {
                      onClose()
                      onOpenGuidesGrids()
                    }}
                  >
                    Guides &amp; Grids
                  </button>
                ) : null}
                {onOpenPostProcessing !== undefined ? (
                  <button
                    type="button"
                    onClick={() => {
                      onClose()
                      onOpenPostProcessing()
                    }}
                  >
                    FX Pipeline
                  </button>
                ) : null}
              </div>
            ) : null}
            {onConvertColorMode ? (
              <div className="layer-props-section">
                <label className="select-row">
                  <span>Color Mode</span>
                  <select
                    aria-label="Document color mode"
                    data-testid="settings-color-mode"
                    value={colorMode}
                    onChange={(e) => onConvertColorMode(e.target.value as PixelColorMode)}
                  >
                    <option value="indexed8">Indexed (256-color palette)</option>
                    <option value="rgba8">RGBA (Full 32-bit True Color + Alpha)</option>
                  </select>
                </label>
                {colorMode === 'rgba8' && uniqueColorCount > 256 ? (
                  <p className="panel-note" data-testid="rgba-quantize-warning">
                    This artwork uses {uniqueColorCount} unique colors; converting to Indexed quantizes to 256 palette colors.
                  </p>
                ) : null}
              </div>
            ) : null}
            <button type="button" className="full-width-btn" onClick={onResetLayout}>
              Reset workspace layout
            </button>
          </div>
        ) : null}

        {tab === 'drawing' ? (
          <div className="settings-group">
            <label className="check-row">
              <input
                type="checkbox"
                checked={prefs.pixelPerfect}
                onChange={(e) => onUpdatePrefs({ pixelPerfect: e.target.checked })}
              />
              Pixel-perfect 1px brush
            </label>
            <label className="check-row">
              <input
                type="checkbox"
                checked={prefs.returnAfterEyedropper}
                onChange={(e) => onUpdatePrefs({ returnAfterEyedropper: e.target.checked })}
              />
              Return to previous tool after eyedropper
            </label>
            <label className="select-row">
              <span>Slider quick tool</span>
              <select
                aria-label="Slider quick tool"
                value={prefs.sliderQuickTool}
                onChange={(e) =>
                  onUpdatePrefs({ sliderQuickTool: e.target.value as ToolId })
                }
              >
                <option value="eyedropper">Eyedropper</option>
                <option value="eraser">Eraser</option>
                <option value="brush">Brush</option>
                <option value="fill">Color Bucket</option>
                <option value="selection">Selection</option>
                <option value="move">Move</option>
                <option value="pan">Hand / Pan</option>
              </select>
            </label>
            <label className="select-row">
              <span>Three-finger slide</span>
              <select
                aria-label="Three-finger slide"
                value={prefs.threeFingerSlide}
                onChange={(e) =>
                  onUpdatePrefs({ threeFingerSlide: e.target.value as ThreeFingerSlideMode })
                }
              >
                <option value="size-opacity">Size / Opacity</option>
                <option value="frames">Navigate Frames</option>
                <option value="off">Disabled</option>
              </select>
            </label>
            <label className="check-row">
              <input
                type="checkbox"
                checked={prefs.swipeNavigateFrames}
                onChange={(e) => onUpdatePrefs({ swipeNavigateFrames: e.target.checked })}
              />
              Swipe to navigate frames
            </label>
            <label className="check-row">
              <input
                type="checkbox"
                checked={prefs.longPressEyedropper}
                onChange={(e) => onUpdatePrefs({ longPressEyedropper: e.target.checked })}
              />
              Long-press quick eyedropper
            </label>
            <label className="check-row">
              <input
                type="checkbox"
                data-testid="settings-quick-shape-line"
                checked={prefs.quickShapeHoldLine ?? true}
                onChange={(e) => onUpdatePrefs({ quickShapeHoldLine: e.target.checked })}
              />
              Hold Quick Shape on Line tool (Poly-line chaining)
            </label>
            <label className="select-row">
              <span>Pencil squeeze action</span>
              <select
                aria-label="Pencil squeeze action"
                value={prefs.pencilSqueezeMode}
                onChange={(e) =>
                  onUpdatePrefs({ pencilSqueezeMode: e.target.value as SqueezeMode })
                }
              >
                <option value="tool-customization">Tool customization</option>
                <option value="color-palette">Quick palette</option>
              </select>
            </label>
            <label className="select-row">
              <span>Pencil double-tap</span>
              <select
                aria-label="Pencil double-tap"
                value={prefs.pencilDoubleTapAction}
                onChange={(e) =>
                  onUpdatePrefs({ pencilDoubleTapAction: e.target.value as PencilDoubleTapAction })
                }
              >
                <option value="eraser">Switch to Eraser</option>
                <option value="eyedropper">Quick Eyedropper</option>
                <option value="grid">Toggle Pixel Grid</option>
                <option value="undo">Undo</option>
              </select>
            </label>
            <label className="check-row">
              <input
                type="checkbox"
                checked={prefs.pasteAtOriginalCoord ?? true}
                onChange={(e) => onUpdatePrefs({ pasteAtOriginalCoord: e.target.checked })}
              />
              Paste selection at original coordinates
            </label>
            <label className="check-row">
              <input
                type="checkbox"
                data-testid="settings-pressure-size"
                checked={prefs.pressureSizeEnabled ?? true}
                onChange={(e) => onUpdatePrefs({ pressureSizeEnabled: e.target.checked })}
              />
              Stylus pressure affects brush size
            </label>
            <label className="check-row">
              <input
                type="checkbox"
                data-testid="settings-pressure-dither"
                checked={prefs.pressureDitherEnabled ?? false}
                onChange={(e) => onUpdatePrefs({ pressureDitherEnabled: e.target.checked })}
              />
              Pressure-driven dithering density
            </label>
            <label className="select-row">
              <span>Stylus pressure curve</span>
              <select
                aria-label="Stylus pressure curve"
                data-testid="settings-pressure-curve"
                value={prefs.pressureCurve ?? 'linear'}
                onChange={(e) =>
                  onUpdatePrefs({
                    pressureCurve: e.target.value as 'linear' | 'soft' | 'firm' | 'custom',
                  })
                }
              >
                <option value="linear">Linear</option>
                <option value="soft">Soft (Light Touch)</option>
                <option value="firm">Firm (Heavy Touch)</option>
                <option value="custom">Custom Gamma</option>
              </select>
            </label>
            {(prefs.pressureCurve ?? 'linear') === 'custom' ? (
              <label className="select-row">
                <span>Custom curve gamma ({(prefs.pressureCurveGamma ?? 1).toFixed(2)})</span>
                <input
                  type="range"
                  data-testid="settings-pressure-gamma"
                  min={0.3}
                  max={3.0}
                  step={0.05}
                  value={prefs.pressureCurveGamma ?? 1}
                  onChange={(e) =>
                    onUpdatePrefs({ pressureCurveGamma: Number(e.target.value) || 1 })
                  }
                />
              </label>
            ) : null}
            {onClearPersistedClipboard ? (
              <button
                type="button"
                className="full-width-btn"
                data-testid="clear-saved-clipboard"
                disabled={!hasPersistedClipboard}
                onClick={onClearPersistedClipboard}
              >
                {hasPersistedClipboard ? 'Clear Saved Clipboard' : 'Saved Clipboard Empty'}
              </button>
            ) : null}
            <p className="panel-note">
              Shortcuts: B Brush · E Eraser · L Line · R Shape · S Select · G Fill · I Eyedropper · M Move · H Hand · [ ] Size · Q Quick Menu · Tab No-UI · Ctrl+Z/Y Undo/Redo
            </p>
          </div>
        ) : null}

        {tab === 'animation' ? (
          <div className="settings-group">
            <label className="check-row">
              <input
                type="checkbox"
                checked={prefs.onionSkin.enabled}
                onChange={(e) =>
                  onUpdatePrefs({
                    onionSkin: { ...prefs.onionSkin, enabled: e.target.checked },
                  })
                }
              />
              Enable onion skinning
            </label>
            <label className="select-row">
              <span>Backward frames</span>
              <NumericInput
                min={0}
                max={4}
                aria-label="Onion skin backward frames"
                value={prefs.onionSkin.backward}
                onCommit={(backward) =>
                  onUpdatePrefs({ onionSkin: { ...prefs.onionSkin, backward } })
                }
              />
            </label>
            <label className="select-row">
              <span>Forward frames</span>
              <NumericInput
                min={0}
                max={4}
                aria-label="Onion skin forward frames"
                value={prefs.onionSkin.forward}
                onCommit={(forward) =>
                  onUpdatePrefs({ onionSkin: { ...prefs.onionSkin, forward } })
                }
              />
            </label>
            <label className="select-row">
              <span>Onion opacity (%)</span>
              <NumericInput
                min={10}
                max={80}
                aria-label="Onion skin opacity"
                value={prefs.onionSkin.opacity}
                onCommit={(opacity) =>
                  onUpdatePrefs({ onionSkin: { ...prefs.onionSkin, opacity } })
                }
              />
            </label>
            <label className="select-row">
              <span>Backward tint</span>
              <StudioColorField
                testId="settings-onion-backward-color"
                label="Backward onion tint color"
                value={prefs.onionSkin.backwardColor ?? '#3b82f6'}
                onChange={(backwardColor) =>
                  onUpdatePrefs({
                    onionSkin: {
                      ...prefs.onionSkin,
                      backwardColor,
                    },
                  })
                }
              />
            </label>
            <label className="select-row">
              <span>Forward tint</span>
              <StudioColorField
                testId="settings-onion-forward-color"
                label="Forward onion tint color"
                value={prefs.onionSkin.forwardColor ?? '#22c55e'}
                onChange={(forwardColor) =>
                  onUpdatePrefs({
                    onionSkin: {
                      ...prefs.onionSkin,
                      forwardColor,
                    },
                  })
                }
              />
            </label>
            <label className="check-row">
              <input
                type="checkbox"
                data-testid="settings-onion-loop-wrap"
                checked={prefs.onionSkin.loopWrap ?? false}
                onChange={(e) =>
                  onUpdatePrefs({
                    onionSkin: {
                      ...prefs.onionSkin,
                      loopWrap: e.target.checked,
                    },
                  })
                }
              />
              Loop-wrap onion skin around first/last frame
            </label>
          </div>
        ) : null}

        {tab === 'features' ? (
          <div className="settings-group">
            <label className="check-row">
              <input
                type="checkbox"
                checked={prefs.leftHanded}
                onChange={(e) => onUpdatePrefs({ leftHanded: e.target.checked })}
              />
              Left-hand mode
            </label>
            <label className="check-row">
              <input
                type="checkbox"
                checked={modules.gestureOpen}
                onChange={(e) => onToggleModule('gestureOpen', e.target.checked)}
              />
              Gesture pad
            </label>
            <label className="check-row">
              <input
                type="checkbox"
                checked={modules.paletteOpen}
                onChange={(e) => onToggleModule('paletteOpen', e.target.checked)}
              />
              Palette
            </label>
            <label className="check-row">
              <input
                type="checkbox"
                checked={modules.layersOpen}
                onChange={(e) => onToggleModule('layersOpen', e.target.checked)}
              />
              Timeline and layers
            </label>
            <label className="check-row">
              <input
                type="checkbox"
                checked={modules.previewOpen}
                onChange={(e) => onToggleModule('previewOpen', e.target.checked)}
              />
              Preview
            </label>
            <label className="check-row">
              <input
                type="checkbox"
                checked={modules.symmetryOpen}
                onChange={(e) => onToggleModule('symmetryOpen', e.target.checked)}
              />
              Symmetry guides
            </label>
            <label className="check-row">
              <input
                type="checkbox"
                checked={modules.referenceOpen}
                onChange={(e) => onToggleModule('referenceOpen', e.target.checked)}
              />
              Reference images
            </label>
            <label className="check-row">
              <input
                type="checkbox"
                checked={modules.contextOpen}
                onChange={(e) => onToggleModule('contextOpen', e.target.checked)}
              />
              Contextual menu
            </label>
            {modules.handyJoystickOpen !== undefined ? (
              <label className="check-row">
                <input
                  type="checkbox"
                  data-testid="settings-handy-joystick"
                  checked={modules.handyJoystickOpen}
                  onChange={(e) => onToggleModule('handyJoystickOpen', e.target.checked)}
                />
                Handy Joystick
              </label>
            ) : null}
            {modules.handyJoystickOpen ? (
              <div className="joystick-slot-config" data-testid="joystick-slot-config">
                <p className="panel-note">
                  Choose up to {JOYSTICK_SLOT_COUNT} joystick actions. Reset after reverts the action when you release it.
                </p>
                {normalizeJoystickSlots(prefs.joystickSlots).map((slot, index) => {
                  const resetAfter = normalizeJoystickResetAfter(prefs.joystickResetAfter)[index] === true
                  return (
                    <div className="joystick-slot-row" key={`joystick-slot-${index}`}>
                      <label className="select-row">
                        <span>Slot {index + 1}</span>
                        <select
                          data-testid={`joystick-slot-${index}`}
                          aria-label={`Joystick slot ${index + 1}`}
                          value={slot ?? ''}
                          onChange={(e) => {
                            const next = [...normalizeJoystickSlots(prefs.joystickSlots)]
                            const value = e.target.value
                            next[index] = value === '' ? null : (value as JoystickQuickAction)
                            const flags = [...normalizeJoystickResetAfter(prefs.joystickResetAfter)]
                            if (next[index] === null) flags[index] = false
                            onUpdatePrefs({ joystickSlots: next, joystickResetAfter: flags })
                          }}
                        >
                          <option value="">None</option>
                          {JOYSTICK_ACTIONS.map((action) => (
                            <option key={action} value={action}>
                              {JOYSTICK_ACTION_META[action].label}
                            </option>
                          ))}
                        </select>
                      </label>
                      <label className="check-row">
                        <input
                          type="checkbox"
                          data-testid={`joystick-reset-after-${index}`}
                          aria-label={`Reset after slot ${index + 1}`}
                          disabled={slot === null}
                          checked={slot !== null && resetAfter}
                          onChange={(e) => {
                            const flags = [...normalizeJoystickResetAfter(prefs.joystickResetAfter)]
                            flags[index] = e.target.checked
                            onUpdatePrefs({ joystickResetAfter: flags })
                          }}
                        />
                        Reset after
                      </label>
                    </div>
                  )
                })}
                <button
                  type="button"
                  className="button"
                  data-testid="joystick-slots-reset"
                  onClick={() =>
                    onUpdatePrefs({
                      joystickSlots: [...DEFAULT_JOYSTICK_SLOTS],
                      joystickResetAfter: [...DEFAULT_JOYSTICK_RESET_AFTER],
                    })
                  }
                >
                  Reset joystick slots
                </button>
              </div>
            ) : null}
            <label className="check-row">
              <input
                type="checkbox"
                checked={prefs.layerFlashEnabled ?? true}
                onChange={(e) => onUpdatePrefs({ layerFlashEnabled: e.target.checked })}
              />
              Flash active layer on switch
            </label>
          </div>
        ) : null}

        {tab === 'keyboard' ? (
          <div className="settings-group" data-testid="settings-keyboard-panel">
            <div className="shortcuts-toolbar">
              <input
                type="search"
                className="shortcuts-search"
                data-testid="shortcuts-search"
                aria-label="Filter keyboard shortcuts"
                placeholder="Search actions or keys..."
                value={shortcutQuery}
                onChange={(e) => setShortcutQuery(e.target.value)}
              />
              {onOpenShortcutsReference !== undefined ? (
                <button
                  type="button"
                  className="button"
                  data-testid="open-shortcuts-reference"
                  title="View complete default keyboard shortcut reference (?)"
                  onClick={onOpenShortcutsReference}
                >
                  Defaults (?)
                </button>
              ) : null}
              <button
                type="button"
                className="button"
                data-testid="shortcuts-reset-all"
                onClick={() => {
                  setCapturingActionId(null)
                  onUpdatePrefs({ keyboardShortcuts: {} })
                  onNotify?.('Keyboard shortcuts reset to defaults')
                }}
              >
                Reset
              </button>
            </div>
            <p className="panel-note">
              Click a binding and press any key combo to customize. Press Escape to cancel, or ? on
              canvas for the full default list.
            </p>
            {(() => {
              const resolvedMap = resolveKeyboardShortcuts(prefs.keyboardShortcuts)
              const query = shortcutQuery.trim().toLowerCase()
              return SHORTCUT_CATEGORY_ORDER.map((category) => {
                const items = SHORTCUT_DESCRIPTORS.filter((desc) => {
                  if (desc.category !== category) return false
                  if (query === '') return true
                  const display = formatShortcutForDisplay(resolvedMap[desc.id]).toLowerCase()
                  const defaultDisplay = formatShortcutForDisplay(desc.defaultBinding).toLowerCase()
                  return (
                    desc.label.toLowerCase().includes(query) ||
                    display.includes(query) ||
                    defaultDisplay.includes(query) ||
                    resolvedMap[desc.id].toLowerCase().includes(query) ||
                    desc.defaultBinding.toLowerCase().includes(query)
                  )
                })
                if (items.length === 0) return null
                return (
                  <div key={category} className="shortcuts-category">
                    <div className="shortcuts-category-title">
                      {SHORTCUT_CATEGORY_LABELS[category]}
                    </div>
                    {items.map((desc) => {
                      const binding = resolvedMap[desc.id]
                      const isCapturing = capturingActionId === desc.id
                      const isCustomized = binding !== desc.defaultBinding
                      const defaultDisplay = formatShortcutForDisplay(desc.defaultBinding)
                      return (
                        <div
                          key={desc.id}
                          className="shortcut-row"
                          data-testid={`shortcut-row-${desc.id}`}
                        >
                          <div className="shortcut-label-wrap">
                            <span className="shortcut-label">{desc.label}</span>
                            {isCustomized ? (
                              <span
                                className="shortcut-default-hint"
                                data-testid={`shortcut-default-${desc.id}`}
                              >
                                Default: {defaultDisplay}
                              </span>
                            ) : null}
                          </div>
                          <div className="shortcut-controls">
                            <button
                              type="button"
                              className={`shortcut-keycap ${isCapturing ? 'capturing' : ''} ${binding === '' ? 'unassigned' : ''}`}
                              data-testid={`shortcut-bind-${desc.id}`}
                              onClick={() =>
                                setCapturingActionId((curr) => (curr === desc.id ? null : desc.id))
                              }
                            >
                              {isCapturing ? 'Press key...' : formatShortcutForDisplay(binding)}
                            </button>
                            {isCustomized ? (
                              <button
                                type="button"
                                className="shortcut-clear-btn shortcut-restore-btn"
                                data-testid={`shortcut-restore-${desc.id}`}
                                aria-label={`Restore ${desc.label} default (${defaultDisplay})`}
                                title={`Restore default (${defaultDisplay})`}
                                onClick={() => {
                                  setCapturingActionId(null)
                                  const { nextMap, clearedActionId } = assignShortcutBinding(
                                    resolvedMap,
                                    desc.id,
                                    desc.defaultBinding,
                                  )
                                  onUpdatePrefs({
                                    keyboardShortcuts: extractShortcutOverrides(nextMap),
                                  })
                                  if (clearedActionId !== null) {
                                    const clearedLabel =
                                      SHORTCUT_DESCRIPTORS.find((d) => d.id === clearedActionId)
                                        ?.label ?? clearedActionId
                                    onNotify?.(
                                      `Restored ${defaultDisplay} (cleared from ${clearedLabel})`,
                                    )
                                  }
                                }}
                              >
                                ↺
                              </button>
                            ) : null}
                            <button
                              type="button"
                              className="shortcut-clear-btn"
                              data-testid={`shortcut-clear-${desc.id}`}
                              aria-label={`Clear ${desc.label} shortcut`}
                              disabled={binding === ''}
                              onClick={() => {
                                setCapturingActionId(null)
                                const { nextMap } = assignShortcutBinding(resolvedMap, desc.id, '')
                                onUpdatePrefs({
                                  keyboardShortcuts: extractShortcutOverrides(nextMap),
                                })
                              }}
                            >
                              ×
                            </button>
                          </div>
                        </div>
                      )
                    })}
                  </div>
                )
              })
            })()}
          </div>
        ) : null}
      </div>
    </div>
  )
}
