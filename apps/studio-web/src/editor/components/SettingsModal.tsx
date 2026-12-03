import type { ArtworkStats, PixelColorMode } from '@pxlb/document'
import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { StudioColorField } from './StudioColorField'
import { getStudioPortalTarget } from './StudioModal'
import { handleTablistKeyDown } from './tablistKeyboard'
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
import {
  ALL_BOTTOM_DOCK_PANELS,
  DEFAULT_GESTURE_WIDTH,
  DEFAULT_PALETTE_WIDTH,
  DEFAULT_TIMELINE_HEIGHT,
  DEFAULT_TIMELINE_WIDTH,
  GESTURE_WIDTH_MAX,
  GESTURE_WIDTH_MIN,
  PALETTE_WIDTH_MAX,
  PALETTE_WIDTH_MIN,
  SIDE_DOCK_HEIGHT_MAX,
  SIDE_DOCK_HEIGHT_MIN,
  TIMELINE_HEIGHT_MAX,
  TIMELINE_HEIGHT_MIN,
  TIMELINE_WIDTH_MAX,
  TIMELINE_WIDTH_MIN,
  applyBottomDockPreset,
  detectBottomDockPreset,
  moveBottomDockPanelByStep,
  normalizeBottomDockAlignment,
  normalizeBottomDockGap,
  normalizeBottomDockOrder,
  normalizeTimelineRowPlacement,
  type BottomDockAlignment,
  type BottomDockGap,
  type BottomDockPanelId,
  type BottomDockRowPlacement,
  type WorkspaceLayoutProfile,
  type WorkspaceProfileId,
} from '../config/bottomDockLayout'
import { downloadBlob } from '../export'
import { ICON_NAMES, Icon } from '../icons'
import {
  exportCustomIconsZip,
  importCustomIconsFromFiles,
  importCustomIconsFromZip,
  rasterizeIconFile,
  type CustomIconMap,
  type IconPackMode,
} from '../iconPacks'
import {
  importCustomUiFontFromFile,
  importCustomUiFontFromFiles,
  type CustomUiFont,
  type UiFontMode,
} from '../customFont'
import type { OnionSkinConfig, ToolId } from '../model'
import {
  DEFAULT_ARTWORK_STATS,
  formatTimeSpent,
  normalizeArtworkStats,
} from '../stats'
import {
  EMPTY_TIMELAPSE_STATS,
  formatTimelapseBytes,
  type TimelapseStorageStats,
} from '../timelapseStorage'
import type { SqueezeMode } from './QuickActionMenu'
import { STUDIO_LOCALES, type MessageId, type StudioLocale } from '../locale'
import { useStudioText } from '../localeContext'
import {
  THEME_COLOR_KEYS,
  applyThemeColorEdit,
  resetCustomThemeColors,
  resolveThemeColors,
  selectStudioTheme,
  type StudioTheme,
  type ThemeColorKey,
  type ThemeColorTokens,
} from '../themeColors'
import {
  buildApplyCommunityThemeResult,
  downloadCommunityThemePack,
  fetchCommunityThemeCatalog,
  importCommunityThemeZip,
  removeDownloadedTheme,
  upsertDownloadedTheme,
  type CommunityThemeCatalogEntry,
  type DownloadedCommunityTheme,
} from '../communityThemes'
import type { StorageLocationMode, SyncStatusState } from '../storage/storageContracts'

export type { StudioTheme }

const THEME_COLOR_MESSAGE_IDS: Record<ThemeColorKey, MessageId> = {
  bg: 'theme.color.bg',
  viewport: 'theme.color.viewportBg',
  panel: 'theme.color.panel',
  panelRaised: 'theme.color.panelRaised',
  bevelHi: 'theme.color.bevelHi',
  bevelLo: 'theme.color.bevelLo',
  border: 'theme.color.border',
  text: 'theme.color.text',
  muted: 'theme.color.muted',
  accent: 'theme.color.accent',
  accentInk: 'theme.color.accentInk',
  focus: 'theme.color.focusRing',
}

export type SettingsTab = 'general' | 'canvas' | 'drawing' | 'animation' | 'features' | 'keyboard'

export type ThreeFingerSlideMode = 'size-opacity' | 'frames' | 'off'
export type PencilDoubleTapAction = 'eraser' | 'eyedropper' | 'grid' | 'undo'
export type LayerPanelDockPosition = 'bottom' | 'left' | 'right'

export interface WorkspacePreferences {
  readonly theme: StudioTheme
  readonly customThemeColors?: ThemeColorTokens
  readonly activeCommunityThemeId?: string | null
  readonly iconPack?: IconPackMode
  readonly uiFontMode?: UiFontMode
  readonly uiLanguage?: StudioLocale | null
  readonly layerPanelPosition: LayerPanelDockPosition
  readonly layerOnlyPanel: boolean
  readonly expandedWidthTimeline: boolean
  readonly leftHanded: boolean
  readonly autoSave: boolean
  readonly timelapseEnabled?: boolean
  readonly storageLocation?: StorageLocationMode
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
  readonly bottomDockOrder?: readonly BottomDockPanelId[]
  readonly bottomDockAlignment?: BottomDockAlignment
  readonly bottomDockGap?: BottomDockGap
  readonly timelineRowPlacement?: BottomDockRowPlacement
  readonly gestureDockWidth?: number
  readonly paletteDockWidth?: number
  readonly timelineDockWidth?: number
  readonly gestureDockHeight?: number | null
  readonly paletteDockHeight?: number | null
  readonly timelineDockHeight?: number
  readonly timelineDockHeightCustomized?: boolean
  readonly workspaceProfilesVersion?: number
  readonly workspaceProfiles?: {
    readonly '2d'?: WorkspaceLayoutProfile
    readonly '3d'?: WorkspaceLayoutProfile
  }
}

interface SettingsModalProps {
  readonly open: boolean
  readonly prefs: WorkspacePreferences
  readonly activeProfileId?: WorkspaceProfileId
  readonly customIcons?: CustomIconMap
  readonly customUiFont?: CustomUiFont | null
  readonly downloadedThemes?: readonly DownloadedCommunityTheme[]
  readonly colorMode?: PixelColorMode
  readonly uniqueColorCount?: number
  readonly artworkTitle?: string
  readonly artworkStats?: ArtworkStats
  readonly hasPersistedClipboard?: boolean
  readonly storageBackend?: 'indexeddb' | 'localstorage'
  readonly syncedFileName?: string | null
  readonly timelapseStats?: TimelapseStorageStats
  readonly driveConnectionState?: import('../storage/storageContracts').DriveConnectionState
  readonly driveConnectionReason?: string | null
  readonly driveNeedsAuth?: boolean
  readonly driveUserEmail?: string | null
  readonly driveSyncStatus?: SyncStatusState
  readonly driveSigningIn?: boolean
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
  readonly onUpdateCustomIcons?: (next: CustomIconMap) => void
  readonly onUpdateCustomUiFont?: (next: CustomUiFont | null) => void
  readonly onUpdateDownloadedThemes?: (next: readonly DownloadedCommunityTheme[]) => void
  readonly onToggleModule: (key: keyof SettingsModalProps['modules'], value: boolean) => void
  readonly onFlipCanvas: (direction: 'horizontal' | 'vertical') => void
  readonly onResetLayout: () => void
  readonly onConvertColorMode?: (mode: PixelColorMode) => void
  readonly onSyncProjectFile?: () => void
  readonly onSaveProjectCopy?: () => void
  readonly onSignInDrive?: () => void
  readonly onReconnectDrive?: () => void
  readonly onSwitchDriveAccount?: () => void
  readonly onSignOutDrive?: () => void
  readonly onSyncDriveNow?: () => void
  readonly onClearPersistedClipboard?: () => void
  readonly onClearTimelapseStorage?: () => void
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
  activeProfileId = '2d',
  customIcons = {},
  customUiFont = null,
  downloadedThemes = [],
  colorMode = 'indexed8',
  uniqueColorCount = 0,
  artworkTitle = 'Untitled',
  artworkStats = DEFAULT_ARTWORK_STATS,
  hasPersistedClipboard = false,
  storageBackend = 'indexeddb',
  syncedFileName = null,
  timelapseStats = EMPTY_TIMELAPSE_STATS,
  driveConnectionState,
  driveConnectionReason = null,
  driveNeedsAuth = false,
  driveUserEmail = null,
  driveSyncStatus = { state: 'idle', pendingCount: 0 },
  driveSigningIn = false,
  modules,
  onUpdatePrefs,
  onUpdateCustomIcons,
  onUpdateCustomUiFont,
  onUpdateDownloadedThemes,
  onToggleModule,
  onFlipCanvas,
  onResetLayout,
  onConvertColorMode,
  onSyncProjectFile,
  onSaveProjectCopy,
  onSignInDrive,
  onReconnectDrive,
  onSwitchDriveAccount,
  onSignOutDrive,
  onSyncDriveNow,
  onClearPersistedClipboard,
  onClearTimelapseStorage,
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
  const [tab, setTab] = useState<SettingsTab>('general')
  const [statsOpen, setStatsOpen] = useState(false)
  const [shortcutQuery, setShortcutQuery] = useState('')
  const [capturingActionId, setCapturingActionId] = useState<ShortcutActionId | null>(null)
  const [iconSearch, setIconSearch] = useState('')
  const [iconPackStatus, setIconPackStatus] = useState<string | null>(null)
  const [uiFontStatus, setUiFontStatus] = useState<string | null>(null)
  const [catalogEntries, setCatalogEntries] = useState<readonly CommunityThemeCatalogEntry[]>([])
  const [catalogStatus, setCatalogStatus] = useState<'idle' | 'loading' | 'ready' | 'error'>('idle')
  const [catalogError, setCatalogError] = useState<string | null>(null)
  const [downloadingThemeId, setDownloadingThemeId] = useState<string | null>(null)
  const [communityThemeQuery, setCommunityThemeQuery] = useState('')
  const [communityThemeStatus, setCommunityThemeStatus] = useState<string | null>(null)
  const [catalogRefreshNonce, setCatalogRefreshNonce] = useState(0)
  const dialogRef = useRef<HTMLDivElement | null>(null)
  const onCloseRef = useRef(onClose)
  onCloseRef.current = onClose
  const batchIconInputRef = useRef<HTMLInputElement | null>(null)
  const folderIconInputRef = useRef<HTMLInputElement | null>(null)
  const zipIconInputRef = useRef<HTMLInputElement | null>(null)
  const zipThemeInputRef = useRef<HTMLInputElement | null>(null)
  const fileUiFontInputRef = useRef<HTMLInputElement | null>(null)
  const folderUiFontInputRef = useRef<HTMLInputElement | null>(null)

  useEffect(() => {
    if (!open || tab !== 'general') return
    if (catalogStatus !== 'idle' && catalogRefreshNonce === 0) return
    let cancelled = false
    const controller = new AbortController()
    setCatalogStatus('loading')
    setCatalogError(null)
    void fetchCommunityThemeCatalog(controller.signal)
      .then((entries) => {
        if (cancelled) return
        setCatalogEntries(entries)
        setCatalogStatus('ready')
      })
      .catch((err) => {
        if (cancelled || (err instanceof Error && err.name === 'AbortError')) return
        setCatalogStatus('error')
        setCatalogError(err instanceof Error ? err.message : 'Failed to load community themes')
      })
    return () => {
      cancelled = true
      controller.abort()
    }
  }, [open, tab, catalogRefreshNonce])

  useEffect(() => {
    if (!open) return
    const previouslyFocused =
      typeof document !== 'undefined' && document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null
    const container = dialogRef.current
    if (container && !container.contains(document.activeElement)) {
      container.focus({ preventScroll: true })
    }
    const handleKeyDown = (event: KeyboardEvent): void => {
      if (event.defaultPrevented || event.key !== 'Escape') return
      if (capturingActionId !== null) return
      event.preventDefault()
      event.stopPropagation()
      onCloseRef.current()
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => {
      window.removeEventListener('keydown', handleKeyDown)
      if (
        previouslyFocused?.isConnected &&
        (!document.activeElement ||
          document.activeElement === document.body ||
          dialogRef.current?.contains(document.activeElement))
      ) {
        previouslyFocused.focus({ preventScroll: true })
      }
    }
  }, [open, capturingActionId])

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
        onNotify?.(t('settings.extra.pressValidKey'))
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
          t('settings.extra.assignedCleared', {
            combo: formatShortcutForDisplay(combo),
            label: clearedLabel,
          }),
        )
      }
    }
    window.addEventListener('keydown', onCaptureKeyDown, true)
    return () => {
      window.removeEventListener('keydown', onCaptureKeyDown, true)
    }
  }, [open, tab, capturingActionId, prefs.keyboardShortcuts, onUpdatePrefs, onNotify])

  if (!open) return null

  return createPortal(
    <div
      ref={dialogRef}
      className="settings-popover pixquare-settings"
      role="dialog"
      aria-modal="true"
      aria-label={t('settings.dialog')}
      data-testid="settings-dialog"
      tabIndex={-1}
      onPointerDown={(event) => event.stopPropagation()}
    >
      <header className="dock-head">
        <span>{t('settings.title')}</span>
        <button
          type="button"
          className="mini-button"
          title={t('settings.close')}
          aria-label={t('settings.close')}
          onClick={onClose}
        >
          <Icon name="close" />
        </button>
      </header>

      <div
        className="settings-tabs"
        role="tablist"
        aria-label={t('settings.dialog')}
        onKeyDown={(event) =>
          handleTablistKeyDown(
            event,
            ['general', 'canvas', 'drawing', 'animation', 'keyboard', 'features'] as const,
            tab,
            setTab,
          )
        }
      >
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
            tabIndex={tab === id ? 0 : -1}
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
                      &larr; {t('settings.stats.generalBack')}
                    </button>
                    <span className="artwork-stats-title" title={artworkTitle}>
                      {artworkTitle}
                    </span>
                  </div>
                  <div className="artwork-stats-list">
                    <div className="artwork-stats-row">
                      <span>{t('settings.stats.timeSpent')}</span>
                      <strong
                        className="artwork-stats-value tabular"
                        data-testid="stats-time-spent"
                        title={t('settings.extra.statsSecondsTitle', {
                          seconds: resolvedStats.timeSpentSeconds,
                        })}
                      >
                        {formatTimeSpent(resolvedStats.timeSpentSeconds)}
                      </strong>
                    </div>
                    <div className="artwork-stats-row">
                      <span>{t('settings.stats.strokeCount')}</span>
                      <strong
                        className="artwork-stats-value tabular"
                        data-testid="stats-stroke-count"
                      >
                        {resolvedStats.strokeCount}
                      </strong>
                    </div>
                    <div className="artwork-stats-row">
                      <span>{t('settings.stats.undos')}</span>
                      <strong
                        className="artwork-stats-value tabular"
                        data-testid="stats-undo-count"
                      >
                        {resolvedStats.undoCount}
                      </strong>
                    </div>
                    <div className="artwork-stats-row">
                      <span>{t('settings.stats.redos')}</span>
                      <strong
                        className="artwork-stats-value tabular"
                        data-testid="stats-redo-count"
                      >
                        {resolvedStats.redoCount}
                      </strong>
                    </div>
                  </div>
                  <p className="panel-note">
                    {t('settings.stats.note')}
                  </p>
                </div>
              )
            })()
          ) : (
            <div className="settings-group">
              <section className="studio-section" data-testid="settings-section-app">
                <header className="studio-section-head">
                  <span className="studio-section-title">
                    {t('settings.language')} &amp; {t('settings.theme')}
                  </span>
                  <span className="studio-scope-tag">{t('settings.tab.general')}</span>
                </header>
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
                    onUpdatePrefs({
                      ...selectStudioTheme(
                        e.target.value as StudioTheme,
                        prefs.theme,
                        prefs.customThemeColors,
                      ),
                      activeCommunityThemeId: null,
                    })
                  }
                >
                  <option value="retro-dark">{t('settings.theme.dark')}</option>
                  <option value="pixquare-classic">{t('settings.theme.classic')}</option>
                  <option value="dark-citrus">{t('settings.theme.citrus')}</option>
                  <option value="custom">{t('settings.theme.custom')}</option>
                </select>
              </label>
              <div className="theme-color-grid" data-testid="theme-color-editor">
                {THEME_COLOR_KEYS.map((key) => {
                  const colors = resolveThemeColors(prefs.theme, prefs.customThemeColors)
                  const colorLabel = t(THEME_COLOR_MESSAGE_IDS[key])
                  return (
                    <div key={key} className="theme-color-row">
                      <span>{colorLabel}</span>
                      <StudioColorField
                        label={colorLabel}
                        value={colors[key]}
                        testId={`theme-color-${key}`}
                        onChange={(hex) => {
                          const patch = applyThemeColorEdit(
                            prefs.theme,
                            prefs.customThemeColors,
                            key,
                            hex,
                          )
                          if (patch) onUpdatePrefs({ ...patch, activeCommunityThemeId: null })
                        }}
                      />
                    </div>
                  )
                })}
              </div>
              <p className="panel-note" data-testid="theme-color-note">
                {t('settings.theme.colorNote')}
              </p>
              {prefs.theme === 'custom' ? (
                <div className="theme-color-actions">
                  <button
                    type="button"
                    className="mini-button"
                    data-testid="theme-custom-reset"
                    onClick={() =>
                      onUpdatePrefs({ ...resetCustomThemeColors(), activeCommunityThemeId: null })
                    }
                  >
                    {t('settings.theme.resetColors')}
                  </button>
                </div>
              ) : null}
              {(() => {
                const normalizedQuery = communityThemeQuery.trim().toLowerCase()
                const matchesQuery = (item: {
                  readonly name: string
                  readonly author: string
                  readonly description: string
                }): boolean => {
                  if (!normalizedQuery) return true
                  return `${item.name} ${item.author} ${item.description}`
                    .toLowerCase()
                    .includes(normalizedQuery)
                }
                const downloadedIds = new Set(downloadedThemes.map((item) => item.id))
                const filteredDownloaded = downloadedThemes.filter(matchesQuery)
                const filteredCatalog = catalogEntries.filter(
                  (entry) => !downloadedIds.has(entry.id) && matchesQuery(entry),
                )

                const applyCommunityTheme = (
                  theme: DownloadedCommunityTheme,
                  mode: 'full' | 'colors-only',
                ): void => {
                  const result = buildApplyCommunityThemeResult(theme, mode)
                  if (result.nextCustomIcons !== undefined) {
                    onUpdateCustomIcons?.(result.nextCustomIcons)
                  }
                  if (result.nextCustomUiFont !== undefined) {
                    onUpdateCustomUiFont?.(result.nextCustomUiFont)
                  }
                  onUpdatePrefs(result.prefsPatch)
                  const toastMsg =
                    mode === 'colors-only'
                      ? t('settings.communityThemes.appliedColorsToast', { name: theme.name })
                      : t('settings.communityThemes.appliedToast', { name: theme.name })
                  setCommunityThemeStatus(toastMsg)
                  onNotify?.(toastMsg)
                }

                const buildMetaLine = (
                  author: string,
                  version: string,
                  scheme: 'dark' | 'light',
                  hasIcons: boolean,
                  hasFont: boolean,
                ): string => {
                  const parts = [
                    author,
                    `v${version}`,
                    scheme === 'dark'
                      ? t('settings.communityThemes.schemeDark')
                      : t('settings.communityThemes.schemeLight'),
                    t('settings.communityThemes.assetColors'),
                  ]
                  if (hasIcons) parts.push(t('settings.communityThemes.assetIcons'))
                  if (hasFont) parts.push(t('settings.communityThemes.assetFont'))
                  return parts.join(' · ')
                }

                return (
                  <div className="community-themes-section" data-testid="community-themes-section">
                    <div className="community-themes-head">
                      <span className="community-themes-title">
                        {t('settings.communityThemes')}
                      </span>
                      <div className="community-themes-toolbar">
                        <button
                          type="button"
                          className="mini-button"
                          data-testid="community-themes-refresh"
                          disabled={catalogStatus === 'loading'}
                          onClick={() => {
                            setCommunityThemeStatus(null)
                            setCatalogRefreshNonce((n) => n + 1)
                          }}
                        >
                          {t('settings.communityThemes.refresh')}
                        </button>
                        <button
                          type="button"
                          className="mini-button"
                          data-testid="community-themes-import-zip"
                          onClick={() => zipThemeInputRef.current?.click()}
                        >
                          {t('settings.communityThemes.importZip')}
                        </button>
                        <input
                          ref={zipThemeInputRef}
                          className="hidden-input"
                          type="file"
                          accept=".zip,application/zip"
                          data-testid="community-themes-zip-input"
                          onChange={(e) => {
                            const file = e.target.files?.[0]
                            e.target.value = ''
                            if (!file) return
                            void (async () => {
                              try {
                                const bytes = new Uint8Array(await file.arrayBuffer())
                                const imported = await importCommunityThemeZip(bytes, file.name)
                                onUpdateDownloadedThemes?.(
                                  upsertDownloadedTheme(downloadedThemes, imported),
                                )
                                const msg = t('settings.communityThemes.importedZipToast', {
                                  name: imported.name,
                                })
                                setCommunityThemeStatus(msg)
                                onNotify?.(msg)
                              } catch (err) {
                                const msg =
                                  err instanceof Error
                                    ? err.message
                                    : t('settings.communityThemes.invalidArchive')
                                setCommunityThemeStatus(msg)
                                onNotify?.(msg)
                              }
                            })()
                          }}
                        />
                      </div>
                    </div>
                    <input
                      type="search"
                      className="community-themes-search"
                      data-testid="community-themes-search"
                      aria-label={t('settings.communityThemes.searchPlaceholder')}
                      placeholder={t('settings.communityThemes.searchPlaceholder')}
                      value={communityThemeQuery}
                      onChange={(e) => setCommunityThemeQuery(e.target.value)}
                    />
                    {communityThemeStatus !== null ? (
                      <p className="panel-note" data-testid="community-themes-status">
                        {communityThemeStatus}
                      </p>
                    ) : null}
                    {filteredDownloaded.length > 0 ? (
                      <div className="community-themes-group">
                        <div className="community-themes-group-label">
                          {t('settings.communityThemes.downloaded', {
                            count: downloadedThemes.length,
                          })}
                        </div>
                        <div className="community-themes-list" data-testid="downloaded-themes-list">
                          {filteredDownloaded.map((theme) => {
                            const isActive =
                              prefs.theme === 'custom' && prefs.activeCommunityThemeId === theme.id
                            const hasIcons = Boolean(
                              theme.icons && Object.keys(theme.icons).length > 0,
                            )
                            const hasFont = theme.font !== undefined && theme.font !== null
                            return (
                              <div
                                key={theme.id}
                                className={`community-theme-row ${isActive ? 'active' : ''}`}
                                data-testid={`downloaded-theme-${theme.id}`}
                              >
                                <div className="community-theme-main">
                                  <div className="community-theme-swatches" aria-hidden="true">
                                    {(
                                      [
                                        theme.colors.bg,
                                        theme.colors.panel,
                                        theme.colors.accent,
                                        theme.colors.text,
                                      ] as const
                                    ).map((hex, index) => (
                                      <span
                                        key={`${theme.id}-dl-sw-${index}`}
                                        className="community-theme-swatch"
                                        style={{ backgroundColor: hex }}
                                      />
                                    ))}
                                  </div>
                                  <div className="community-theme-info">
                                    <div className="community-theme-title-line">
                                      <strong className="community-theme-name">{theme.name}</strong>
                                      {isActive ? (
                                        <span
                                          className="community-theme-active-tag"
                                          data-testid={`community-theme-active-${theme.id}`}
                                        >
                                          {t('settings.communityThemes.active')}
                                        </span>
                                      ) : null}
                                    </div>
                                    <span className="community-theme-meta">
                                      {buildMetaLine(
                                        theme.author,
                                        theme.version,
                                        theme.colorScheme,
                                        hasIcons,
                                        hasFont,
                                      )}
                                    </span>
                                  </div>
                                </div>
                                <div className="community-theme-actions">
                                  <button
                                    type="button"
                                    className="mini-button button-accent"
                                    data-testid={`community-theme-apply-${theme.id}`}
                                    onClick={() => applyCommunityTheme(theme, 'full')}
                                  >
                                    {t('settings.communityThemes.apply')}
                                  </button>
                                  <button
                                    type="button"
                                    className="mini-button"
                                    data-testid={`community-theme-colors-${theme.id}`}
                                    onClick={() => applyCommunityTheme(theme, 'colors-only')}
                                  >
                                    {t('settings.communityThemes.colorsOnly')}
                                  </button>
                                  <button
                                    type="button"
                                    className="mini-button"
                                    data-testid={`community-theme-remove-${theme.id}`}
                                    onClick={() => {
                                      onUpdateDownloadedThemes?.(
                                        removeDownloadedTheme(downloadedThemes, theme.id),
                                      )
                                      if (prefs.activeCommunityThemeId === theme.id) {
                                        onUpdatePrefs({ activeCommunityThemeId: null })
                                      }
                                      const msg = t('settings.communityThemes.removedToast', {
                                        name: theme.name,
                                      })
                                      setCommunityThemeStatus(msg)
                                      onNotify?.(msg)
                                    }}
                                  >
                                    {t('settings.communityThemes.remove')}
                                  </button>
                                </div>
                              </div>
                            )
                          })}
                        </div>
                      </div>
                    ) : null}
                    <div className="community-themes-group">
                      <div className="community-themes-group-label">
                        {t('settings.communityThemes.catalog')}
                      </div>
                      {catalogStatus === 'loading' ? (
                        <p className="community-themes-state" data-testid="community-themes-loading">
                          {t('settings.communityThemes.loading')}
                        </p>
                      ) : catalogStatus === 'error' ? (
                        <div className="community-themes-state" data-testid="community-themes-error">
                          <span>{catalogError}</span>
                          <button
                            type="button"
                            className="mini-button"
                            data-testid="community-themes-retry"
                            onClick={() => {
                              setCommunityThemeStatus(null)
                              setCatalogRefreshNonce((n) => n + 1)
                            }}
                          >
                            {t('settings.communityThemes.retry')}
                          </button>
                        </div>
                      ) : filteredCatalog.length === 0 ? (
                        normalizedQuery && filteredDownloaded.length === 0 ? (
                          <p className="studio-empty-state" data-testid="community-themes-empty">
                            {t('settings.communityThemes.noMatch', {
                              query: communityThemeQuery.trim(),
                            })}
                          </p>
                        ) : null
                      ) : (
                        <div
                          className="community-themes-list"
                          data-testid="community-themes-catalog"
                        >
                          {filteredCatalog.map((entry) => {
                            const isDownloading = downloadingThemeId === entry.id
                            return (
                              <div
                                key={entry.id}
                                className="community-theme-row"
                                data-testid={`catalog-theme-${entry.id}`}
                              >
                                <div className="community-theme-main">
                                  <div className="community-theme-swatches" aria-hidden="true">
                                    {(
                                      [
                                        entry.previewColors.bg,
                                        entry.previewColors.panel,
                                        entry.previewColors.accent,
                                        entry.previewColors.text,
                                      ] as const
                                    ).map((hex, index) => (
                                      <span
                                        key={`${entry.id}-cat-sw-${index}`}
                                        className="community-theme-swatch"
                                        style={{ backgroundColor: hex }}
                                      />
                                    ))}
                                  </div>
                                  <div className="community-theme-info">
                                    <div className="community-theme-title-line">
                                      <strong className="community-theme-name">{entry.name}</strong>
                                    </div>
                                    <span className="community-theme-meta">
                                      {buildMetaLine(
                                        entry.author,
                                        entry.version,
                                        entry.colorScheme,
                                        entry.hasIcons,
                                        entry.hasFont,
                                      )}
                                    </span>
                                    {entry.description ? (
                                      <span className="community-theme-desc">
                                        {entry.description}
                                      </span>
                                    ) : null}
                                  </div>
                                </div>
                                <div className="community-theme-actions">
                                  <button
                                    type="button"
                                    className="mini-button button-accent"
                                    data-testid={`catalog-theme-download-${entry.id}`}
                                    disabled={isDownloading}
                                    onClick={() => {
                                      setDownloadingThemeId(entry.id)
                                      setCommunityThemeStatus(null)
                                      void downloadCommunityThemePack(entry)
                                        .then((pack) => {
                                          onUpdateDownloadedThemes?.(
                                            upsertDownloadedTheme(downloadedThemes, pack),
                                          )
                                          const msg = t(
                                            'settings.communityThemes.downloadedToast',
                                            { name: pack.name },
                                          )
                                          setCommunityThemeStatus(msg)
                                          onNotify?.(msg)
                                        })
                                        .catch((err) => {
                                          const msg =
                                            err instanceof Error
                                              ? err.message
                                              : 'Failed to download community theme'
                                          setCommunityThemeStatus(msg)
                                          onNotify?.(msg)
                                        })
                                        .finally(() => {
                                          setDownloadingThemeId((curr) =>
                                            curr === entry.id ? null : curr,
                                          )
                                        })
                                    }}
                                  >
                                    {isDownloading
                                      ? t('settings.communityThemes.downloading')
                                      : t('settings.communityThemes.download')}
                                  </button>
                                </div>
                              </div>
                            )
                          })}
                        </div>
                      )}
                    </div>
                    <p className="panel-note">{t('settings.communityThemes.note')}</p>
                  </div>
                )
              })()}
              <label className="select-row">
                <span>{t('settings.iconPack')}</span>
                <select
                  data-testid="settings-icon-pack"
                  aria-label={t('settings.iconPack')}
                  value={prefs.iconPack ?? 'default'}
                  onChange={(e) =>
                    onUpdatePrefs({ iconPack: e.target.value as IconPackMode })
                  }
                >
                  <option value="default">{t('settings.iconPack.default')}</option>
                  <option value="custom">{t('settings.iconPack.custom')}</option>
                </select>
              </label>
              <div className="icon-pack-section" data-testid="icon-pack-section">
                <div className="icon-pack-toolbar">
                  <button
                    type="button"
                    className="mini-button"
                    data-testid="icon-pack-import-files"
                    onClick={() => batchIconInputRef.current?.click()}
                  >
                    {t('settings.iconPack.importFiles')}
                  </button>
                  <input
                    ref={batchIconInputRef}
                    className="hidden-input"
                    type="file"
                    multiple
                    accept="image/png,image/jpeg,image/webp,image/gif"
                    data-testid="icon-pack-file-input"
                    onChange={(e) => {
                      const files = e.target.files ? Array.from(e.target.files) : []
                      e.target.value = ''
                      if (files.length === 0) return
                      void (async () => {
                        const result = await importCustomIconsFromFiles(files, customIcons)
                        if (result.matched > 0) {
                          onUpdateCustomIcons?.(result.icons)
                          onUpdatePrefs({ iconPack: 'custom' })
                          onNotify?.(t('settings.iconPack.importedToast', { count: result.matched }))
                        }
                        const ignored = result.skipped + result.rejected
                        setIconPackStatus(
                          ignored > 0
                            ? t('settings.iconPack.importedSkippedStatus', {
                                matched: result.matched,
                                ignored,
                              })
                            : t('settings.iconPack.importedStatus', { matched: result.matched }),
                        )
                      })()
                    }}
                  />
                  <button
                    type="button"
                    className="mini-button"
                    data-testid="icon-pack-import-folder"
                    onClick={() => folderIconInputRef.current?.click()}
                  >
                    {t('settings.iconPack.importFolder')}
                  </button>
                  <input
                    ref={folderIconInputRef}
                    className="hidden-input"
                    type="file"
                    multiple
                    {...({ webkitdirectory: '', directory: '' } as Record<string, string>)}
                    data-testid="icon-pack-folder-input"
                    onChange={(e) => {
                      const files = e.target.files ? Array.from(e.target.files) : []
                      e.target.value = ''
                      if (files.length === 0) return
                      void (async () => {
                        const result = await importCustomIconsFromFiles(files, customIcons)
                        if (result.matched > 0) {
                          onUpdateCustomIcons?.(result.icons)
                          onUpdatePrefs({ iconPack: 'custom' })
                          onNotify?.(t('settings.iconPack.importedToast', { count: result.matched }))
                        }
                        const ignored = result.skipped + result.rejected
                        setIconPackStatus(
                          ignored > 0
                            ? t('settings.iconPack.importedSkippedStatus', {
                                matched: result.matched,
                                ignored,
                              })
                            : t('settings.iconPack.importedStatus', { matched: result.matched }),
                        )
                      })()
                    }}
                  />
                  <button
                    type="button"
                    className="mini-button"
                    data-testid="icon-pack-import-zip"
                    onClick={() => zipIconInputRef.current?.click()}
                  >
                    {t('settings.iconPack.importZip')}
                  </button>
                  <input
                    ref={zipIconInputRef}
                    className="hidden-input"
                    type="file"
                    accept=".zip,application/zip"
                    data-testid="icon-pack-zip-input"
                    onChange={(e) => {
                      const file = e.target.files?.[0]
                      e.target.value = ''
                      if (!file) return
                      void (async () => {
                        try {
                          const bytes = new Uint8Array(await file.arrayBuffer())
                          const result = await importCustomIconsFromZip(bytes, customIcons)
                          if (result.matched > 0) {
                            onUpdateCustomIcons?.(result.icons)
                            onUpdatePrefs({ iconPack: 'custom' })
                            onNotify?.(
                              t('settings.iconPack.importedToast', { count: result.matched }),
                            )
                          }
                          const ignored = result.skipped + result.rejected
                          setIconPackStatus(
                            ignored > 0
                              ? t('settings.iconPack.importedSkippedStatus', {
                                  matched: result.matched,
                                  ignored,
                                })
                              : t('settings.iconPack.importedStatus', { matched: result.matched }),
                          )
                        } catch (err) {
                          const message =
                            err instanceof Error
                              ? err.message
                              : t('settings.iconPack.invalidArchive')
                          setIconPackStatus(message)
                          onNotify?.(message)
                        }
                      })()
                    }}
                  />
                  <button
                    type="button"
                    className="mini-button"
                    data-testid="icon-pack-export-zip"
                    disabled={Object.keys(customIcons).length === 0}
                    onClick={() => {
                      const zipBytes = exportCustomIconsZip(customIcons)
                      downloadBlob(
                        new Blob([new Uint8Array(zipBytes)], { type: 'application/zip' }),
                        'pxlb-custom-icons.zip',
                      )
                      onNotify?.(t('settings.iconPack.exportedZipToast'))
                    }}
                  >
                    {t('settings.iconPack.exportZip')}
                  </button>
                  <button
                    type="button"
                    className="mini-button"
                    data-testid="icon-pack-reset"
                    onClick={() => {
                      onUpdateCustomIcons?.({})
                      onUpdatePrefs({ iconPack: 'default' })
                      setIconPackStatus(null)
                      onNotify?.(t('settings.iconPack.resetToast'))
                    }}
                  >
                    {t('settings.iconPack.reset')}
                  </button>
                </div>
                <p className="panel-note" data-testid="icon-pack-status">
                  {iconPackStatus ??
                    `${Object.keys(customIcons).length} / ${ICON_NAMES.length} · ${t('settings.iconPack.note')}`}
                </p>
                <input
                  type="search"
                  className="icon-pack-search"
                  data-testid="icon-pack-search"
                  aria-label={t('settings.iconPack.searchPlaceholder')}
                  placeholder={t('settings.iconPack.searchPlaceholder')}
                  value={iconSearch}
                  onChange={(e) => setIconSearch(e.target.value)}
                />
                <div className="icon-pack-slots" data-testid="icon-pack-slots">
                  {(() => {
                    const filteredIcons = ICON_NAMES.filter((name) =>
                      iconSearch.trim() === ''
                        ? true
                        : name.includes(iconSearch.trim().toLowerCase()),
                    )
                    if (filteredIcons.length === 0) {
                      return (
                        <p className="studio-empty-state" data-testid="icon-pack-empty-state">
                          {t('settings.iconPack.noMatch', { query: iconSearch.trim() })}
                        </p>
                      )
                    }
                    return filteredIcons.map((name) => {
                      const hasCustom = Boolean(customIcons[name])
                      const slotInputId = `icon-slot-input-${name}`
                      return (
                        <div
                          key={name}
                          className={`icon-pack-slot ${hasCustom ? 'customized' : ''}`}
                          data-testid={`icon-slot-${name}`}
                        >
                        <span className="icon-pack-slot-preview">
                          <Icon name={name} />
                        </span>
                        <span className="icon-pack-slot-name">{name}</span>
                        <input
                          id={slotInputId}
                          className="hidden-input"
                          type="file"
                          accept="image/png,image/jpeg,image/webp,image/gif"
                          data-testid={`icon-slot-input-${name}`}
                          onChange={(e) => {
                            const file = e.target.files?.[0]
                            e.target.value = ''
                            if (!file) return
                            void (async () => {
                              try {
                                const dataUrl = await rasterizeIconFile(file)
                                onUpdateCustomIcons?.({ ...customIcons, [name]: dataUrl })
                                onUpdatePrefs({ iconPack: 'custom' })
                                setIconPackStatus(t('settings.extra.iconUpdated', { name }))
                              } catch {
                                setIconPackStatus(
                                  t('settings.extra.iconLoadFailed', { name: file.name }),
                                )
                              }
                            })()
                          }}
                        />
                        <label
                          htmlFor={slotInputId}
                          className="mini-button"
                          data-testid={`icon-slot-upload-${name}`}
                        >
                          {t('settings.iconPack.replace')}
                        </label>
                        {hasCustom ? (
                          <button
                            type="button"
                            className="mini-button"
                            data-testid={`icon-slot-clear-${name}`}
                            onClick={() => {
                              const nextIcons = { ...customIcons }
                              delete nextIcons[name]
                              onUpdateCustomIcons?.(nextIcons)
                              setIconPackStatus(t('settings.extra.iconCleared', { name }))
                            }}
                          >
                            {t('settings.iconPack.clear')}
                          </button>
                        ) : null}
                      </div>
                    )
                  })
                })()}
              </div>
              </div>
              <label className="select-row">
                <span>{t('settings.uiFont')}</span>
                <select
                  data-testid="settings-ui-font"
                  aria-label={t('settings.uiFont')}
                  value={prefs.uiFontMode ?? 'default'}
                  onChange={(e) => {
                    setUiFontStatus(null)
                    onUpdatePrefs({ uiFontMode: e.target.value as UiFontMode })
                  }}
                >
                  <option value="default">{t('settings.uiFont.default')}</option>
                  <option value="custom">{t('settings.uiFont.custom')}</option>
                </select>
              </label>
              <div className="icon-pack-section" data-testid="ui-font-section">
                <div className="icon-pack-toolbar">
                  <button
                    type="button"
                    className="mini-button"
                    data-testid="ui-font-import-file"
                    onClick={() => fileUiFontInputRef.current?.click()}
                  >
                    {t('settings.uiFont.importFile')}
                  </button>
                  <input
                    ref={fileUiFontInputRef}
                    className="hidden-input"
                    type="file"
                    accept=".ttf,font/ttf,application/font-sfnt,application/x-font-ttf"
                    data-testid="ui-font-file-input"
                    onChange={(e) => {
                      const file = e.target.files?.[0]
                      e.target.value = ''
                      if (!file) return
                      void (async () => {
                        try {
                          const font = await importCustomUiFontFromFile(file)
                          onUpdateCustomUiFont?.(font)
                          onUpdatePrefs({ uiFontMode: 'custom' })
                          setUiFontStatus(`${font.name} (${font.fileName})`)
                          onNotify?.(t('settings.extra.uiFontApplied', { name: font.name }))
                        } catch (err) {
                          const message =
                            err instanceof Error ? err.message : t('settings.extra.invalidTtf')
                          setUiFontStatus(message)
                          onNotify?.(message)
                        }
                      })()
                    }}
                  />
                  <button
                    type="button"
                    className="mini-button"
                    data-testid="ui-font-import-folder"
                    onClick={() => folderUiFontInputRef.current?.click()}
                  >
                    {t('settings.uiFont.importFolder')}
                  </button>
                  <input
                    ref={folderUiFontInputRef}
                    className="hidden-input"
                    type="file"
                    multiple
                    {...({ webkitdirectory: '', directory: '' } as Record<string, string>)}
                    data-testid="ui-font-folder-input"
                    onChange={(e) => {
                      const files = e.target.files ? Array.from(e.target.files) : []
                      e.target.value = ''
                      if (files.length === 0) return
                      void (async () => {
                        const result = await importCustomUiFontFromFiles(files)
                        if (result.font !== null) {
                          onUpdateCustomUiFont?.(result.font)
                          onUpdatePrefs({ uiFontMode: 'custom' })
                          setUiFontStatus(`${result.font.name} (${result.font.fileName})`)
                          onNotify?.(t('settings.extra.uiFontApplied', { name: result.font.name }))
                        } else {
                          const message = result.error ?? t('settings.extra.noValidFont')
                          setUiFontStatus(message)
                          onNotify?.(message)
                        }
                      })()
                    }}
                  />
                  <button
                    type="button"
                    className="mini-button"
                    data-testid="ui-font-reset"
                    onClick={() => {
                      onUpdateCustomUiFont?.(null)
                      onUpdatePrefs({ uiFontMode: 'default' })
                      setUiFontStatus(null)
                      onNotify?.(t('settings.extra.uiFontReset'))
                    }}
                  >
                    {t('settings.uiFont.reset')}
                  </button>
                </div>
                <p className="panel-note" data-testid="ui-font-status">
                  {uiFontStatus ??
                    (customUiFont !== null
                      ? `${customUiFont.name} (${customUiFont.fileName})`
                      : t('settings.uiFont.note'))}
                </p>
              </div>
              </section>

              <section className="studio-section" data-testid="settings-section-workspace">
                <header className="studio-section-head">
                  <span className="studio-section-title">{t('panelManager.title')}</span>
                  <span className="studio-scope-tag accent">
                    {activeProfileId === '3d'
                      ? t('panelManager.profile3d')
                      : t('panelManager.profile2d')}
                  </span>
                </header>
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
                {t('settings.layerOnlyPanel')}
              </label>
              {(() => {
                const bottomDockActive = resolveEffectiveLayerDockPosition(prefs) === 'bottom'
                return (
                  <label
                    className={`check-row ${!bottomDockActive ? 'disabled' : ''}`}
                    title={
                      bottomDockActive
                        ? t('settings.timeline.expandedTitle')
                        : t('settings.timeline.expandedBottomOnlyTitle')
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
                      {t('settings.expandedWidthTimeline')}
                      {!bottomDockActive ? t('settings.expandedWidthTimeline.bottomOnly') : ''}
                    </span>
                  </label>
                )
              })()}
              {(() => {
                const dockOrder = normalizeBottomDockOrder(prefs.bottomDockOrder)
                const dockAlignment = normalizeBottomDockAlignment(prefs.bottomDockAlignment)
                const dockGap = normalizeBottomDockGap(prefs.bottomDockGap)
                const rowPlacement = normalizeTimelineRowPlacement(prefs.timelineRowPlacement)
                const activePreset = detectBottomDockPreset(prefs)
                const bottomDockActive = resolveEffectiveLayerDockPosition(prefs) === 'bottom'
                const expandedTwoRow = bottomDockActive && Boolean(prefs.expandedWidthTimeline)

                const panelLabel = (id: BottomDockPanelId): string => {
                  if (id === 'gesture') return t('gesturePanel.title')
                  if (id === 'palette') return t('palettePanel.title')
                  return t('timeline.titleFull')
                }

                const panelVisible = (id: BottomDockPanelId): boolean => {
                  if (id === 'gesture') return modules.gestureOpen
                  if (id === 'palette') return modules.paletteOpen
                  return modules.layersOpen
                }

                const togglePanelVisible = (id: BottomDockPanelId): void => {
                  if (id === 'gesture') onToggleModule('gestureOpen', !modules.gestureOpen)
                  else if (id === 'palette') onToggleModule('paletteOpen', !modules.paletteOpen)
                  else onToggleModule('layersOpen', !modules.layersOpen)
                }

                return (
                  <div className="bottom-dock-customizer" data-testid="bottom-dock-customizer">
                    <div className="bottom-dock-customizer-head">
                      <span className="bottom-dock-customizer-title">
                        {t('bottomDock.sectionTitle')}
                      </span>
                      <span className="workspace-profile-tag" data-testid="settings-active-profile-tag">
                        {activeProfileId === '3d'
                          ? t('panelManager.profile3d')
                          : t('panelManager.profile2d')}
                      </span>
                      {activePreset === 'custom' ? (
                        <span className="bottom-dock-custom-tag" data-testid="bottom-dock-custom-tag">
                          {t('bottomDock.preset.custom')}
                        </span>
                      ) : null}
                      <button
                        type="button"
                        className="mini-button"
                        data-testid="bottom-dock-reset"
                        onClick={() => onUpdatePrefs(applyBottomDockPreset('default'))}
                      >
                        {t('bottomDock.reset')}
                      </button>
                    </div>
                    <p className="panel-note">{t('bottomDock.dragReorderTip')}</p>

                    <div className="bottom-dock-presets" role="group" aria-label={t('bottomDock.presetsAria')}>
                      {(
                        [
                          { id: 'default', label: t('bottomDock.preset.default') },
                          { id: 'timeline-first', label: t('bottomDock.preset.timelineFirst') },
                          { id: 'wide-timeline', label: t('bottomDock.preset.wideTimeline') },
                          { id: 'compact', label: t('bottomDock.preset.compact') },
                          { id: 'centered', label: t('bottomDock.preset.centered') },
                        ] as const
                      ).map((preset) => (
                        <button
                          key={preset.id}
                          type="button"
                          className={`mini-button ${activePreset === preset.id ? 'active' : ''}`}
                          data-testid={`bottom-dock-preset-${preset.id}`}
                          aria-pressed={activePreset === preset.id}
                          onClick={() => onUpdatePrefs(applyBottomDockPreset(preset.id))}
                        >
                          {preset.label}
                        </button>
                      ))}
                    </div>

                    <div className="bottom-dock-order-list" data-testid="bottom-dock-order-list">
                      {dockOrder.map((panelId, idx) => {
                        const isSideDocked = panelId === 'timeline' && !bottomDockActive
                        const isOpen = panelVisible(panelId)
                        return (
                          <div
                            key={panelId}
                            className="bottom-dock-order-row"
                            data-testid={`bottom-dock-row-${panelId}`}
                          >
                            <span className="bottom-dock-order-index tabular">{idx + 1}</span>
                            <span className="bottom-dock-order-name">
                              {panelLabel(panelId)}
                              {isSideDocked ? ` (${t('bottomDock.sideDockedTag')})` : ''}
                            </span>
                            <div className="bottom-dock-order-actions">
                              <button
                                type="button"
                                className={`mini-button ${isOpen ? 'active' : ''}`}
                                data-testid={`dock-toggle-vis-${panelId}`}
                                aria-pressed={isOpen}
                                title={t('bottomDock.togglePanelVisibility', {
                                  panel: panelLabel(panelId),
                                })}
                                aria-label={t('bottomDock.togglePanelVisibility', {
                                  panel: panelLabel(panelId),
                                })}
                                onClick={() => togglePanelVisible(panelId)}
                              >
                                <Icon name={isOpen ? 'eye' : 'eye-off'} />
                              </button>
                              <button
                                type="button"
                                className="mini-button"
                                data-testid={`dock-move-left-${panelId}`}
                                disabled={idx === 0}
                                title={t('bottomDock.moveLeftAria', { panel: panelLabel(panelId) })}
                                aria-label={t('bottomDock.moveLeftAria', { panel: panelLabel(panelId) })}
                                onClick={() =>
                                  onUpdatePrefs({
                                    bottomDockOrder: moveBottomDockPanelByStep(dockOrder, panelId, -1),
                                  })
                                }
                              >
                                <Icon name="left" />
                              </button>
                              <button
                                type="button"
                                className="mini-button"
                                data-testid={`dock-move-right-${panelId}`}
                                disabled={idx === ALL_BOTTOM_DOCK_PANELS.length - 1}
                                title={t('bottomDock.moveRightAria', { panel: panelLabel(panelId) })}
                                aria-label={t('bottomDock.moveRightAria', { panel: panelLabel(panelId) })}
                                onClick={() =>
                                  onUpdatePrefs({
                                    bottomDockOrder: moveBottomDockPanelByStep(dockOrder, panelId, 1),
                                  })
                                }
                              >
                                <Icon name="right" />
                              </button>
                            </div>
                          </div>
                        )
                      })}
                    </div>

                    <label className="select-row">
                      <span>{t('bottomDock.alignment')}</span>
                      <select
                        data-testid="settings-bottom-dock-alignment"
                        aria-label={t('bottomDock.alignment')}
                        value={dockAlignment}
                        onChange={(e) =>
                          onUpdatePrefs({
                            bottomDockAlignment: e.target.value as BottomDockAlignment,
                          })
                        }
                      >
                        <option value="between-rails">{t('bottomDock.align.betweenRails')}</option>
                        <option value="full-width">{t('bottomDock.align.fullWidth')}</option>
                        <option value="centered">{t('bottomDock.align.centered')}</option>
                      </select>
                    </label>

                    {expandedTwoRow ? (
                      <label className="select-row">
                        <span>{t('bottomDock.timelineRow')}</span>
                        <select
                          data-testid="settings-timeline-row-placement"
                          aria-label={t('bottomDock.timelineRow')}
                          value={rowPlacement}
                          onChange={(e) =>
                            onUpdatePrefs({
                              timelineRowPlacement: e.target.value as BottomDockRowPlacement,
                            })
                          }
                        >
                          <option value="bottom-row">{t('bottomDock.timelineRow.bottom')}</option>
                          <option value="top-row">{t('bottomDock.timelineRow.top')}</option>
                        </select>
                      </label>
                    ) : null}

                    <div className="select-row">
                      <span>{t('bottomDock.spacing')}</span>
                      <div className="bottom-dock-gap-group" role="group" aria-label={t('bottomDock.spacing')}>
                        {([4, 6, 10] as const satisfies readonly BottomDockGap[]).map((gapVal) => (
                          <button
                            key={gapVal}
                            type="button"
                            className={`mini-button ${dockGap === gapVal ? 'active' : ''}`}
                            data-testid={`settings-bottom-dock-gap-${gapVal}`}
                            aria-pressed={dockGap === gapVal}
                            onClick={() => onUpdatePrefs({ bottomDockGap: gapVal })}
                          >
                            {gapVal}px
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="bottom-dock-size-grid">
                      <label className="bottom-dock-size-field">
                        <span>{t('bottomDock.gestureWidth')}</span>
                        <NumericInput
                          min={GESTURE_WIDTH_MIN}
                          max={GESTURE_WIDTH_MAX}
                          aria-label={t('bottomDock.gestureWidth')}
                          value={prefs.gestureDockWidth ?? DEFAULT_GESTURE_WIDTH}
                          onCommit={(val) => onUpdatePrefs({ gestureDockWidth: val })}
                        />
                      </label>
                      <label className="bottom-dock-size-field">
                        <span>{t('bottomDock.gestureHeight')}</span>
                        <NumericInput
                          min={SIDE_DOCK_HEIGHT_MIN}
                          max={SIDE_DOCK_HEIGHT_MAX}
                          aria-label={t('bottomDock.gestureHeight')}
                          value={prefs.gestureDockHeight ?? 148}
                          onCommit={(val) => onUpdatePrefs({ gestureDockHeight: val })}
                        />
                      </label>
                      <label className="bottom-dock-size-field">
                        <span>{t('bottomDock.paletteWidth')}</span>
                        <NumericInput
                          min={PALETTE_WIDTH_MIN}
                          max={PALETTE_WIDTH_MAX}
                          aria-label={t('bottomDock.paletteWidth')}
                          value={prefs.paletteDockWidth ?? DEFAULT_PALETTE_WIDTH}
                          onCommit={(val) => onUpdatePrefs({ paletteDockWidth: val })}
                        />
                      </label>
                      <label className="bottom-dock-size-field">
                        <span>{t('bottomDock.paletteHeight')}</span>
                        <NumericInput
                          min={SIDE_DOCK_HEIGHT_MIN}
                          max={SIDE_DOCK_HEIGHT_MAX}
                          aria-label={t('bottomDock.paletteHeight')}
                          value={prefs.paletteDockHeight ?? 148}
                          onCommit={(val) => onUpdatePrefs({ paletteDockHeight: val })}
                        />
                      </label>
                      <label className="bottom-dock-size-field">
                        <span>{t('bottomDock.timelineHeight')}</span>
                        <NumericInput
                          min={TIMELINE_HEIGHT_MIN}
                          max={TIMELINE_HEIGHT_MAX}
                          aria-label={t('bottomDock.timelineHeight')}
                          value={prefs.timelineDockHeight ?? DEFAULT_TIMELINE_HEIGHT}
                          onCommit={(val) =>
                            onUpdatePrefs({
                              timelineDockHeight: val,
                              timelineDockHeightCustomized: true,
                            })
                          }
                        />
                      </label>
                      {dockAlignment === 'centered' && !expandedTwoRow && bottomDockActive ? (
                        <label className="bottom-dock-size-field">
                          <span>{t('bottomDock.timelineWidth')}</span>
                          <NumericInput
                            min={TIMELINE_WIDTH_MIN}
                            max={TIMELINE_WIDTH_MAX}
                            aria-label={t('bottomDock.timelineWidth')}
                            value={prefs.timelineDockWidth ?? DEFAULT_TIMELINE_WIDTH}
                            onCommit={(val) => onUpdatePrefs({ timelineDockWidth: val })}
                          />
                        </label>
                      ) : null}
                    </div>
                  </div>
                )
              })()}
              </section>

              <section className="studio-section" data-testid="settings-section-project">
                <header className="studio-section-head">
                  <span className="studio-section-title" title={artworkTitle}>
                    {artworkTitle}
                  </span>
                  <span className="studio-scope-tag">{t('settings.localStorage')}</span>
                </header>
              <label className="check-row">
                <input
                  type="checkbox"
                  data-testid="settings-auto-backup"
                  checked={prefs.backupEnabled === true}
                  onChange={(e) => onUpdatePrefs({ backupEnabled: e.target.checked })}
                />
                {t('settings.autoBackup')}
              </label>
              {prefs.backupEnabled === true ? (
                <div className="joystick-slot-config" data-testid="settings-backup-config">
                  <label className="select-row">
                    <span>{t('settings.backup.interval')}</span>
                    <select
                      data-testid="settings-backup-interval"
                      aria-label={t('settings.backup.interval')}
                      value={String(prefs.backupIntervalMinutes ?? 15)}
                      onChange={(e) => onUpdatePrefs({ backupIntervalMinutes: Number(e.target.value) })}
                    >
                      {BACKUP_INTERVAL_OPTIONS.map((minutes) => (
                        <option key={minutes} value={minutes}>
                          {minutes === 1
                            ? t('settings.backup.everyOneMin')
                            : t('settings.backup.everyNMin', { minutes })}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="select-row">
                    <span>{t('settings.backup.versions')}</span>
                    <select
                      data-testid="settings-backup-count"
                      aria-label={t('settings.backup.versions')}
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
                    <span>{t('settings.backup.storage')}</span>
                    <select
                      data-testid="settings-backup-destination"
                      aria-label={t('settings.backup.storage')}
                      value={prefs.backupDestination ?? 'device'}
                      onChange={(e) =>
                        onUpdatePrefs({ backupDestination: e.target.value as BackupDestination })
                      }
                    >
                      <option value="device">{t('settings.backup.device')}</option>
                      <option value="icloud">{t('settings.backup.icloud')}</option>
                    </select>
                  </label>
                  {prefs.backupDestination === 'icloud' ? (
                    <p className="panel-note" data-testid="settings-backup-icloud-note">
                      {t('settings.backup.icloudNote')}
                    </p>
                  ) : null}
                </div>
              ) : null}
              <label className="check-row">
                <input
                  type="checkbox"
                  data-testid="settings-auto-save"
                  checked={prefs.autoSave}
                  onChange={(e) => onUpdatePrefs({ autoSave: e.target.checked })}
                />
                {t('settings.autoSave')}
              </label>
              <label className="check-row">
                <input
                  type="checkbox"
                  data-testid="settings-timelapse-recording"
                  checked={prefs.timelapseEnabled !== false}
                  onChange={(e) => onUpdatePrefs({ timelapseEnabled: e.target.checked })}
                />
                {t('settings.timelapseRecording')}
              </label>
              <div className="layer-props-section">
                <div className="scope-row">
                  <span>
                    {t('settings.timelapseStorage')}
                    <span className="artwork-stats-inline-hint tabular" data-testid="settings-timelapse-usage">
                      {' '}
                      {t('settings.extra.timelapseUsageParens', {
                        frames: timelapseStats.totalFrames,
                        size: formatTimelapseBytes(timelapseStats.totalBytes),
                      })}
                    </span>
                  </span>
                  {onClearTimelapseStorage ? (
                    <button
                      type="button"
                      className="button"
                      data-testid="settings-clear-timelapse"
                      disabled={timelapseStats.totalBytes === 0}
                      onClick={onClearTimelapseStorage}
                    >
                      {t('settings.timelapseClear')}
                    </button>
                  ) : null}
                </div>
              </div>
              <label className="check-row">
                <input
                  type="checkbox"
                  checked={prefs.showToasts}
                  onChange={(e) => onUpdatePrefs({ showToasts: e.target.checked })}
                />
                {t('settings.showToasts')}
              </label>
              <label className="check-row">
                <input
                  type="checkbox"
                  checked={prefs.showOpacity}
                  onChange={(e) => onUpdatePrefs({ showOpacity: e.target.checked })}
                />
                {t('settings.showOpacity')}
              </label>
              <label className="check-row">
                <input
                  type="checkbox"
                  checked={prefs.showHistoryButtons}
                  onChange={(e) => onUpdatePrefs({ showHistoryButtons: e.target.checked })}
                />
                {t('settings.showHistory')}
              </label>
              <label
                className="check-row"
                title={t('settings.extra.indicesTitle')}
              >
                <input
                  type="checkbox"
                  data-testid="settings-indices-start-at-zero"
                  checked={Boolean(prefs.indicesStartAtZero)}
                  onChange={(e) => onUpdatePrefs({ indicesStartAtZero: e.target.checked })}
                />
                {t('settings.indicesZero')}
              </label>
              {(() => {
                const resolvedStats = normalizeArtworkStats(artworkStats)
                return (
                  <div className="layer-props-section">
                    <div className="scope-row">
                      <span>
                        {t('settings.stats')}
                        <span className="artwork-stats-inline-hint tabular">
                          {' '}
                          ({formatTimeSpent(resolvedStats.timeSpentSeconds)} &middot;{' '}
                          {resolvedStats.strokeCount})
                        </span>
                      </span>
                      <button
                        type="button"
                        className="button"
                        data-testid="settings-open-stats"
                        onClick={() => setStatsOpen(true)}
                      >
                        {t('settings.stats.open')}
                      </button>
                    </div>
                  </div>
                )
              })()}
              <div className="layer-props-section">
                <div className="scope-row">
                  <span>{t('storage.location.label')}</span>
                  <div className="storage-location-switch" role="group" aria-label={t('storage.location.label')}>
                    <button
                      type="button"
                      className={`button ${(prefs.storageLocation ?? 'device') === 'device' ? 'active' : ''}`}
                      data-testid="settings-storage-device"
                      onClick={() => onUpdatePrefs({ storageLocation: 'device' })}
                    >
                      {t('storage.location.device')}
                    </button>
                    <button
                      type="button"
                      className={`button ${prefs.storageLocation === 'google-drive' ? 'active' : ''}`}
                      data-testid="settings-storage-drive"
                      onClick={() => onUpdatePrefs({ storageLocation: 'google-drive' })}
                    >
                      {t('storage.location.drive')}
                    </button>
                  </div>
                </div>
                {prefs.storageLocation === 'google-drive' ? (
                  <div className="storage-drive-details" data-testid="settings-drive-section">
                    {(() => {
                      const effectiveState =
                        driveConnectionState ?? (driveNeedsAuth ? 'not-connected' : 'connected')
                      const syncText =
                        driveSyncStatus.state === 'checking'
                          ? t('storage.drive.status.checking')
                          : driveSyncStatus.state === 'syncing'
                            ? t('storage.drive.status.syncing')
                            : driveSyncStatus.state === 'synced'
                              ? t('storage.drive.status.synced')
                              : driveSyncStatus.state === 'offline'
                                ? t('storage.drive.status.offline', {
                                    count: driveSyncStatus.pendingCount,
                                  })
                                : driveSyncStatus.state === 'queued'
                                  ? t('storage.drive.status.queued', {
                                      count: driveSyncStatus.pendingCount,
                                    })
                                  : driveSyncStatus.state === 'conflict'
                                    ? t('storage.drive.status.conflict')
                                    : driveSyncStatus.state === 'auth-required'
                                      ? t('storage.drive.status.authRequired')
                                      : driveSyncStatus.state === 'error'
                                        ? t('storage.drive.status.error', {
                                            message: driveSyncStatus.errorMessage ?? '',
                                          })
                                        : t('storage.drive.status.idle')

                      if (effectiveState === 'restoring') {
                        return (
                          <div className="storage-drive-meta">
                            {driveUserEmail ? (
                              <>
                                <span>{t('storage.drive.connectedAs', { email: driveUserEmail })}</span>
                                <span aria-hidden="true">·</span>
                              </>
                            ) : null}
                            <span className="tabular" data-testid="settings-drive-status">
                              {t('storage.drive.status.restoring')}
                            </span>
                          </div>
                        )
                      }

                      if (effectiveState === 'not-connected') {
                        return (
                          <>
                            <p className="panel-note">{t('storage.drive.needsSignIn')}</p>
                            {onSignInDrive ? (
                              <button
                                type="button"
                                className="gsi-material-button"
                                data-testid="settings-google-signin"
                                disabled={driveSigningIn}
                                onClick={onSignInDrive}
                              >
                                <div className="gsi-material-button-state" />
                                <div className="gsi-material-button-content-wrapper">
                                  <div className="gsi-material-button-icon">
                                    <svg
                                      version="1.1"
                                      xmlns="http://www.w3.org/2000/svg"
                                      viewBox="0 0 48 48"
                                      style={{ display: 'block' }}
                                    >
                                      <path
                                        fill="#EA4335"
                                        d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
                                      />
                                      <path
                                        fill="#4285F4"
                                        d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
                                      />
                                      <path
                                        fill="#FBBC05"
                                        d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
                                      />
                                      <path
                                        fill="#34A853"
                                        d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
                                      />
                                      <path fill="none" d="M0 0h48v48H0z" />
                                    </svg>
                                  </div>
                                  <span className="gsi-material-button-contents">
                                    {t('storage.drive.signIn')}
                                  </span>
                                </div>
                              </button>
                            ) : null}
                          </>
                        )
                      }

                      if (
                        effectiveState === 'auth-expired' ||
                        effectiveState === 'permission-required' ||
                        effectiveState === 'access-denied'
                      ) {
                        const statusMessage =
                          effectiveState === 'permission-required'
                            ? t('storage.drive.status.permissionRequired')
                            : effectiveState === 'access-denied'
                              ? driveConnectionReason === 'accessNotConfigured'
                                ? t('storage.drive.status.apiDisabled')
                                : t('storage.drive.status.accessDenied')
                              : driveConnectionReason === 'popup_blocked'
                                ? t('storage.drive.status.popupBlockedRefresh')
                                : t('storage.drive.status.authExpired')
                        return (
                          <>
                            {driveUserEmail ? (
                              <div className="storage-drive-meta">
                                <span>{t('storage.drive.connectedAs', { email: driveUserEmail })}</span>
                              </div>
                            ) : null}
                            <p className="panel-note" data-testid="settings-drive-status">
                              {statusMessage}
                            </p>
                            <div className="settings-inline-actions">
                              {onReconnectDrive || onSignInDrive ? (
                                <button
                                  type="button"
                                  className="button-accent"
                                  data-testid="settings-google-reconnect"
                                  disabled={driveSigningIn}
                                  onClick={onReconnectDrive ?? onSignInDrive}
                                >
                                  {driveSigningIn
                                    ? t('storage.drive.reconnecting')
                                    : t('storage.drive.reconnect')}
                                </button>
                              ) : null}
                              {onSwitchDriveAccount ? (
                                <button
                                  type="button"
                                  data-testid="settings-google-switch"
                                  disabled={driveSigningIn}
                                  onClick={onSwitchDriveAccount}
                                >
                                  {t('storage.drive.switchAccount')}
                                </button>
                              ) : null}
                              {onSignOutDrive ? (
                                <button
                                  type="button"
                                  data-testid="settings-drive-signout"
                                  onClick={onSignOutDrive}
                                >
                                  {t('storage.drive.signOut')}
                                </button>
                              ) : null}
                            </div>
                          </>
                        )
                      }

                      if (effectiveState === 'temporarily-unavailable') {
                        return (
                          <>
                            <div className="storage-drive-meta">
                              {driveUserEmail ? (
                                <>
                                  <span>{t('storage.drive.connectedAs', { email: driveUserEmail })}</span>
                                  <span aria-hidden="true">·</span>
                                </>
                              ) : null}
                              <span className="tabular" data-testid="settings-drive-status">
                                {t('storage.drive.status.temporarilyUnavailable')}
                              </span>
                            </div>
                            <div className="settings-inline-actions">
                              {onSyncDriveNow ? (
                                <button
                                  type="button"
                                  data-testid="settings-drive-sync-now"
                                  onClick={onSyncDriveNow}
                                >
                                  {t('storage.drive.retrySync')}
                                </button>
                              ) : null}
                              {onSwitchDriveAccount ? (
                                <button
                                  type="button"
                                  data-testid="settings-google-switch"
                                  disabled={driveSigningIn}
                                  onClick={onSwitchDriveAccount}
                                >
                                  {t('storage.drive.switchAccount')}
                                </button>
                              ) : null}
                              {onSignOutDrive ? (
                                <button
                                  type="button"
                                  data-testid="settings-drive-signout"
                                  onClick={onSignOutDrive}
                                >
                                  {t('storage.drive.signOut')}
                                </button>
                              ) : null}
                            </div>
                          </>
                        )
                      }

                      return (
                        <>
                          <div className="storage-drive-meta">
                            {driveUserEmail ? (
                              <>
                                <span>{t('storage.drive.connectedAs', { email: driveUserEmail })}</span>
                                <span aria-hidden="true">·</span>
                              </>
                            ) : null}
                            <span className="tabular" data-testid="settings-drive-status">
                              {syncText}
                            </span>
                          </div>
                          <div className="settings-inline-actions">
                            {onSyncDriveNow ? (
                              <button
                                type="button"
                                data-testid="settings-drive-sync-now"
                                onClick={onSyncDriveNow}
                              >
                                {t('storage.drive.syncNow')}
                              </button>
                            ) : null}
                            {onSwitchDriveAccount ? (
                              <button
                                type="button"
                                data-testid="settings-google-switch"
                                disabled={driveSigningIn}
                                onClick={onSwitchDriveAccount}
                              >
                                {t('storage.drive.switchAccount')}
                              </button>
                            ) : null}
                            {onSignOutDrive ? (
                              <button
                                type="button"
                                data-testid="settings-drive-signout"
                                onClick={onSignOutDrive}
                              >
                                {t('storage.drive.signOut')}
                              </button>
                            ) : null}
                          </div>
                        </>
                      )
                    })()}
                    <p className="panel-note">{t('storage.location.miscLocalNote')}</p>
                  </div>
                ) : null}
                <div className="scope-row">
                  <span>{t('settings.localStorage')}</span>
                  <span className="tabular">
                    {storageBackend === 'indexeddb'
                      ? t('settings.storage.indexeddb')
                      : t('settings.storage.fallback')}
                  </span>
                </div>
                {onSyncProjectFile || onSaveProjectCopy ? (
                  <div className="settings-inline-actions">
                    {onSyncProjectFile ? (
                      <button
                        type="button"
                        data-testid="settings-sync-file"
                        onClick={onSyncProjectFile}
                      >
                        {syncedFileName
                          ? t('settings.sync.activeFile', { name: syncedFileName })
                          : t('settings.syncFile')}
                      </button>
                    ) : null}
                    {onSaveProjectCopy ? (
                      <button
                        type="button"
                        data-testid="settings-save-copy"
                        onClick={onSaveProjectCopy}
                      >
                        {t('settings.saveCopy')}
                      </button>
                    ) : null}
                  </div>
                ) : null}
              </div>
              </section>
            </div>
          )
        ) : null}

        {tab === 'canvas' ? (
          <div className="settings-group">
            <section className="studio-section">
              <header className="studio-section-head">
                <span className="studio-section-title">{t('panelManager.viewSection')}</span>
                <span className="studio-scope-tag">{t('settings.tab.canvas')}</span>
              </header>
            <label className="check-row">
              <input
                type="checkbox"
                checked={prefs.showPixelGrid}
                onChange={(e) => onUpdatePrefs({ showPixelGrid: e.target.checked })}
              />
              {t('settings.canvas.pixelGrid')}
            </label>
            <label className="select-row">
              <span>{t('settings.canvas.gridThreshold')}</span>
              <NumericInput
                min={2}
                max={16}
                aria-label={t('settings.canvas.gridThreshold')}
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
              {t('settings.canvas.tiledMode')}
            </label>
            <label className="check-row">
              <input
                type="checkbox"
                checked={prefs.quickPinchFit}
                onChange={(e) => onUpdatePrefs({ quickPinchFit: e.target.checked })}
              />
              {t('settings.canvas.quickPinchFit')}
            </label>
            <label className="check-row">
              <input
                type="checkbox"
                checked={prefs.canvasRotationEnabled}
                onChange={(e) => onUpdatePrefs({ canvasRotationEnabled: e.target.checked })}
              />
              {t('settings.canvas.rotation')}
            </label>
            <div className="settings-inline-actions">
              <button type="button" onClick={() => onFlipCanvas('horizontal')}>
                <Icon name="flip-h" /> {t('settings.canvas.flipH')}
              </button>
              <button type="button" onClick={() => onFlipCanvas('vertical')}>
                <Icon name="flip-v" /> {t('settings.canvas.flipV')}
              </button>
            </div>
            </section>
            <section className="studio-section">
              <header className="studio-section-head">
                <span className="studio-section-title">{t('settings.canvas.colorMode')}</span>
                <span className="studio-scope-tag" title={artworkTitle}>
                  {artworkTitle}
                </span>
              </header>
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
                    {t('settings.canvas.resize')}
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
                    {t('settings.canvas.guidesGrids')}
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
                    {t('settings.canvas.fxPipeline')}
                  </button>
                ) : null}
              </div>
            ) : null}
            {onConvertColorMode ? (
              <div className="layer-props-section">
                <label className="select-row">
                  <span>{t('settings.canvas.colorMode')}</span>
                  <select
                    aria-label={t('settings.canvas.colorMode')}
                    data-testid="settings-color-mode"
                    value={colorMode}
                    onChange={(e) => onConvertColorMode(e.target.value as PixelColorMode)}
                  >
                    <option value="indexed8">{t('settings.canvas.indexed')}</option>
                    <option value="rgba8">{t('settings.canvas.rgba')}</option>
                  </select>
                </label>
                {colorMode === 'rgba8' && uniqueColorCount > 256 ? (
                  <p className="panel-note" data-testid="rgba-quantize-warning">
                    {t('settings.extra.rgbaQuantizeDetailed', { count: uniqueColorCount })}
                  </p>
                ) : null}
              </div>
            ) : null}
            <button type="button" className="button full-width-btn" onClick={onResetLayout}>
              {t('settings.canvas.resetLayout')}
            </button>
            </section>
          </div>
        ) : null}

        {tab === 'drawing' ? (
          <div className="settings-group">
            <section className="studio-section" data-testid="settings-section-drawing-tools">
              <header className="studio-section-head">
                <span className="studio-section-title">{t('settings.drawing.sectionTools')}</span>
                <span className="studio-scope-tag">{t('settings.tab.drawing')}</span>
              </header>
              <label className="check-row">
                <input
                  type="checkbox"
                  checked={prefs.pixelPerfect}
                  onChange={(e) => onUpdatePrefs({ pixelPerfect: e.target.checked })}
                />
                {t('settings.drawing.pixelPerfect')}
              </label>
              <label className="check-row">
                <input
                  type="checkbox"
                  checked={prefs.returnAfterEyedropper}
                  onChange={(e) => onUpdatePrefs({ returnAfterEyedropper: e.target.checked })}
                />
                {t('settings.drawing.returnEyedropper')}
              </label>
              <label className="select-row">
                <span>{t('settings.drawing.sliderQuickTool')}</span>
                <select
                  aria-label={t('settings.drawing.sliderQuickTool')}
                  value={prefs.sliderQuickTool}
                  onChange={(e) =>
                    onUpdatePrefs({ sliderQuickTool: e.target.value as ToolId })
                  }
                >
                  <option value="eyedropper">{t('tool.eyedropper')}</option>
                  <option value="eraser">{t('tool.eraser')}</option>
                  <option value="brush">{t('tool.brush')}</option>
                  <option value="fill">{t('tool.fill')}</option>
                  <option value="selection">{t('tool.selection')}</option>
                  <option value="move">{t('tool.move')}</option>
                  <option value="pan">{t('tool.hand')}</option>
                </select>
              </label>
              <label className="select-row">
                <span>{t('settings.drawing.threeFingerSlide')}</span>
                <select
                  aria-label={t('settings.drawing.threeFingerSlide')}
                  value={prefs.threeFingerSlide}
                  onChange={(e) =>
                    onUpdatePrefs({ threeFingerSlide: e.target.value as ThreeFingerSlideMode })
                  }
                >
                  <option value="size-opacity">{t('settings.drawing.slideSizeOpacity')}</option>
                  <option value="frames">{t('settings.drawing.slideFrames')}</option>
                  <option value="off">{t('settings.drawing.slideOff')}</option>
                </select>
              </label>
              <label className="check-row">
                <input
                  type="checkbox"
                  checked={prefs.swipeNavigateFrames}
                  onChange={(e) => onUpdatePrefs({ swipeNavigateFrames: e.target.checked })}
                />
                {t('settings.drawing.swipeFrames')}
              </label>
              <label className="check-row">
                <input
                  type="checkbox"
                  data-testid="settings-quick-shape-line"
                  checked={prefs.quickShapeHoldLine ?? true}
                  onChange={(e) => onUpdatePrefs({ quickShapeHoldLine: e.target.checked })}
                />
                {t('settings.drawing.quickShapeLine')}
              </label>
            </section>

            <section className="studio-section" data-testid="settings-section-drawing-gestures">
              <header className="studio-section-head">
                <span className="studio-section-title">{t('settings.drawing.sectionGestures')}</span>
                <span className="studio-scope-tag">{t('settings.tab.drawing')}</span>
              </header>
              <label className="check-row">
                <input
                  type="checkbox"
                  checked={prefs.longPressEyedropper}
                  onChange={(e) => onUpdatePrefs({ longPressEyedropper: e.target.checked })}
                />
                {t('settings.drawing.longPressEyedropper')}
              </label>
              <label className="select-row">
                <span>{t('settings.drawing.pencilSqueeze')}</span>
                <select
                  aria-label={t('settings.drawing.pencilSqueeze')}
                  value={prefs.pencilSqueezeMode}
                  onChange={(e) =>
                    onUpdatePrefs({ pencilSqueezeMode: e.target.value as SqueezeMode })
                  }
                >
                  <option value="tool-customization">{t('settings.drawing.squeezeTools')}</option>
                  <option value="color-palette">{t('settings.drawing.squeezePalette')}</option>
                </select>
              </label>
              <label className="select-row">
                <span>{t('settings.drawing.pencilDoubleTap')}</span>
                <select
                  aria-label={t('settings.drawing.pencilDoubleTap')}
                  value={prefs.pencilDoubleTapAction}
                  onChange={(e) =>
                    onUpdatePrefs({ pencilDoubleTapAction: e.target.value as PencilDoubleTapAction })
                  }
                >
                  <option value="eraser">{t('settings.drawing.doubleTapEraser')}</option>
                  <option value="eyedropper">{t('settings.drawing.doubleTapEyedropper')}</option>
                  <option value="grid">{t('settings.drawing.doubleTapGrid')}</option>
                  <option value="undo">{t('settings.drawing.doubleTapUndo')}</option>
                </select>
              </label>
            </section>

            <section className="studio-section" data-testid="settings-section-drawing-input">
              <header className="studio-section-head">
                <span className="studio-section-title">{t('settings.drawing.sectionInput')}</span>
                <span className="studio-scope-tag">{t('settings.tab.drawing')}</span>
              </header>
              <label className="check-row">
                <input
                  type="checkbox"
                  checked={prefs.pasteAtOriginalCoord ?? true}
                  onChange={(e) => onUpdatePrefs({ pasteAtOriginalCoord: e.target.checked })}
                />
                {t('settings.drawing.pasteOriginal')}
              </label>
              <label className="check-row">
                <input
                  type="checkbox"
                  data-testid="settings-pressure-size"
                  checked={prefs.pressureSizeEnabled ?? true}
                  onChange={(e) => onUpdatePrefs({ pressureSizeEnabled: e.target.checked })}
                />
                {t('settings.drawing.pressureSize')}
              </label>
              <label className="check-row">
                <input
                  type="checkbox"
                  data-testid="settings-pressure-dither"
                  checked={prefs.pressureDitherEnabled ?? false}
                  onChange={(e) => onUpdatePrefs({ pressureDitherEnabled: e.target.checked })}
                />
                {t('settings.drawing.pressureDither')}
              </label>
              <label className="select-row">
                <span>{t('settings.drawing.pressureCurve')}</span>
                <select
                  aria-label={t('settings.drawing.pressureCurve')}
                  data-testid="settings-pressure-curve"
                  value={prefs.pressureCurve ?? 'linear'}
                  onChange={(e) =>
                    onUpdatePrefs({
                      pressureCurve: e.target.value as 'linear' | 'soft' | 'firm' | 'custom',
                    })
                  }
                >
                  <option value="linear">{t('settings.drawing.curveLinear')}</option>
                  <option value="soft">{t('settings.drawing.curveSoft')}</option>
                  <option value="firm">{t('settings.drawing.curveFirm')}</option>
                  <option value="custom">{t('settings.drawing.curveCustom')}</option>
                </select>
              </label>
              {(prefs.pressureCurve ?? 'linear') === 'custom' ? (
                <label className="select-row">
                  <span>
                    {t('settings.drawing.curveCustomGamma', {
                      gamma: (prefs.pressureCurveGamma ?? 1).toFixed(2),
                    })}
                  </span>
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
                  className="button full-width-btn"
                  data-testid="clear-saved-clipboard"
                  disabled={!hasPersistedClipboard}
                  onClick={onClearPersistedClipboard}
                >
                  {hasPersistedClipboard
                    ? t('settings.drawing.clearClipboard')
                    : t('settings.drawing.clipboardEmpty')}
                </button>
              ) : null}
              <p className="panel-note">
                {t('settings.extra.drawingShortcutsNote')}
              </p>
            </section>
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
              {t('settings.anim.onionEnabled')}
            </label>
            <label className="select-row">
              <span>{t('settings.anim.backwardFrames')}</span>
              <NumericInput
                min={0}
                max={4}
                aria-label={t('settings.onion.backwardCount')}
                value={prefs.onionSkin.backward}
                onCommit={(backward) =>
                  onUpdatePrefs({ onionSkin: { ...prefs.onionSkin, backward } })
                }
              />
            </label>
            <label className="select-row">
              <span>{t('settings.anim.forwardFrames')}</span>
              <NumericInput
                min={0}
                max={4}
                aria-label={t('settings.onion.forwardCount')}
                value={prefs.onionSkin.forward}
                onCommit={(forward) =>
                  onUpdatePrefs({ onionSkin: { ...prefs.onionSkin, forward } })
                }
              />
            </label>
            <label className="select-row">
              <span>{t('settings.anim.opacity')}</span>
              <NumericInput
                min={10}
                max={80}
                aria-label={t('settings.onion.opacityLabel')}
                value={prefs.onionSkin.opacity}
                onCommit={(opacity) =>
                  onUpdatePrefs({ onionSkin: { ...prefs.onionSkin, opacity } })
                }
              />
            </label>
            <label className="select-row">
              <span>{t('settings.anim.backwardTint')}</span>
              <StudioColorField
                testId="settings-onion-backward-color"
                label={t('settings.extra.backwardTintAria')}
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
              <span>{t('settings.anim.forwardTint')}</span>
              <StudioColorField
                testId="settings-onion-forward-color"
                label={t('settings.extra.forwardTintAria')}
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
              {t('settings.anim.loopWrap')}
            </label>
          </div>
        ) : null}

        {tab === 'features' ? (
          <div className="settings-group">
            <section className="studio-section">
              <header className="studio-section-head">
                <span className="studio-section-title">{t('panelManager.panelsSection')}</span>
                <span className="studio-scope-tag accent">
                  {activeProfileId === '3d'
                    ? t('panelManager.profile3d')
                    : t('panelManager.profile2d')}
                </span>
              </header>
            <label className="check-row">
              <input
                type="checkbox"
                checked={prefs.leftHanded}
                onChange={(e) => onUpdatePrefs({ leftHanded: e.target.checked })}
              />
              {t('settings.features.leftHanded')}
            </label>
            <label className="check-row">
              <input
                type="checkbox"
                checked={modules.gestureOpen}
                onChange={(e) => onToggleModule('gestureOpen', e.target.checked)}
              />
              {t('settings.features.gesturePad')}
            </label>
            <label className="check-row">
              <input
                type="checkbox"
                checked={modules.paletteOpen}
                onChange={(e) => onToggleModule('paletteOpen', e.target.checked)}
              />
              {t('settings.features.palette')}
            </label>
            <label className="check-row">
              <input
                type="checkbox"
                checked={modules.layersOpen}
                onChange={(e) => onToggleModule('layersOpen', e.target.checked)}
              />
              {t('settings.features.timelineLayers')}
            </label>
            <label className="check-row">
              <input
                type="checkbox"
                checked={modules.previewOpen}
                onChange={(e) => onToggleModule('previewOpen', e.target.checked)}
              />
              {t('settings.features.preview')}
            </label>
            <label className="check-row">
              <input
                type="checkbox"
                checked={modules.symmetryOpen}
                onChange={(e) => onToggleModule('symmetryOpen', e.target.checked)}
              />
              {t('settings.features.symmetry')}
            </label>
            <label className="check-row">
              <input
                type="checkbox"
                checked={modules.referenceOpen}
                onChange={(e) => onToggleModule('referenceOpen', e.target.checked)}
              />
              {t('settings.features.reference')}
            </label>
            <label className="check-row">
              <input
                type="checkbox"
                checked={modules.contextOpen}
                onChange={(e) => onToggleModule('contextOpen', e.target.checked)}
              />
              {t('settings.features.contextMenu')}
            </label>
            <label className="check-row">
              <input
                type="checkbox"
                checked={prefs.layerFlashEnabled ?? true}
                onChange={(e) => onUpdatePrefs({ layerFlashEnabled: e.target.checked })}
              />
              {t('settings.features.layerFlash')}
            </label>
            </section>
            {modules.handyJoystickOpen !== undefined ? (
              <section className="studio-section">
                <header className="studio-section-head">
                  <span className="studio-section-title">{t('settings.features.handyJoystick')}</span>
                  <span className="studio-scope-tag">
                    {modules.handyJoystickOpen ? t('panelManager.shown') : t('panelManager.hidden')}
                  </span>
                </header>
                <label className="check-row">
                  <input
                    type="checkbox"
                    data-testid="settings-handy-joystick"
                    checked={modules.handyJoystickOpen}
                    onChange={(e) => onToggleModule('handyJoystickOpen', e.target.checked)}
                  />
                  {t('settings.features.handyJoystick')}
                </label>
                {modules.handyJoystickOpen ? (
                  <div className="joystick-slot-config" data-testid="joystick-slot-config">
                    <p className="panel-note">
                      {t('settings.extra.joystickSlotsNote', { count: JOYSTICK_SLOT_COUNT })}
                    </p>
                    {normalizeJoystickSlots(prefs.joystickSlots).map((slot, index) => {
                      const resetAfter = normalizeJoystickResetAfter(prefs.joystickResetAfter)[index] === true
                      return (
                        <div className="joystick-slot-row" key={`joystick-slot-${index}`}>
                          <label className="select-row">
                            <span>{t('settings.features.slot')} {index + 1}</span>
                            <select
                              data-testid={`joystick-slot-${index}`}
                              aria-label={t('settings.joystick.slotAria', { slot: index + 1 })}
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
                              <option value="">{t('settings.features.none')}</option>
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
                              aria-label={t('settings.extra.joystickResetAfterAria', { slot: index + 1 })}
                              disabled={slot === null}
                              checked={slot !== null && resetAfter}
                              onChange={(e) => {
                                const flags = [...normalizeJoystickResetAfter(prefs.joystickResetAfter)]
                                flags[index] = e.target.checked
                                onUpdatePrefs({ joystickResetAfter: flags })
                              }}
                            />
                            {t('settings.features.resetAfter')}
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
                      {t('settings.features.resetJoystick')}
                    </button>
                  </div>
                ) : null}
              </section>
            ) : null}
          </div>
        ) : null}

        {tab === 'keyboard' ? (
          <div className="settings-group" data-testid="settings-keyboard-panel">
            <div className="shortcuts-toolbar">
              <input
                type="search"
                className="shortcuts-search"
                data-testid="shortcuts-search"
                aria-label={t('settings.extra.filterShortcutsAria')}
                placeholder={t('settings.keyboard.searchPlaceholder')}
                value={shortcutQuery}
                onChange={(e) => setShortcutQuery(e.target.value)}
              />
              {onOpenShortcutsReference !== undefined ? (
                <button
                  type="button"
                  className="button"
                  data-testid="open-shortcuts-reference"
                  title={t('settings.extra.defaultsRefTitle')}
                  onClick={onOpenShortcutsReference}
                >
                  {t('settings.keyboard.defaults')}
                </button>
              ) : null}
              <button
                type="button"
                className="button"
                data-testid="shortcuts-reset-all"
                onClick={() => {
                  setCapturingActionId(null)
                  onUpdatePrefs({ keyboardShortcuts: {} })
                  onNotify?.(t('settings.extra.shortcutsResetToast'))
                }}
              >
                {t('settings.keyboard.reset')}
              </button>
            </div>
            <p className="panel-note">
              {t('settings.keyboard.note')}
            </p>
            {(() => {
              const resolvedMap = resolveKeyboardShortcuts(prefs.keyboardShortcuts)
              const query = shortcutQuery.trim().toLowerCase()
              const renderedCategories = SHORTCUT_CATEGORY_ORDER.map((category) => {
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
                                {t('settings.keyboard.defaultLabel')} {defaultDisplay}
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
                              {isCapturing
                                ? t('settings.keyboard.pressKey')
                                : formatShortcutForDisplay(binding)}
                            </button>
                            {isCustomized ? (
                              <button
                                type="button"
                                className="shortcut-clear-btn shortcut-restore-btn"
                                data-testid={`shortcut-restore-${desc.id}`}
                                aria-label={t('settings.extra.restoreDefaultAria', {
                                  label: desc.label,
                                  combo: defaultDisplay,
                                })}
                                title={t('settings.extra.restoreDefaultTitle', {
                                  combo: defaultDisplay,
                                })}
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
                                      t('settings.extra.restoredCleared', {
                                        combo: defaultDisplay,
                                        label: clearedLabel,
                                      }),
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
                              title={t('settings.keyboard.clearKeyAria', {
                                label: desc.label,
                              })}
                              aria-label={t('settings.keyboard.clearKeyAria', {
                                label: desc.label,
                              })}
                              disabled={binding === ''}
                              onClick={() => {
                                setCapturingActionId(null)
                                const { nextMap } = assignShortcutBinding(resolvedMap, desc.id, '')
                                onUpdatePrefs({
                                  keyboardShortcuts: extractShortcutOverrides(nextMap),
                                })
                              }}
                            >
                              <Icon name="close" />
                            </button>
                          </div>
                        </div>
                      )
                    })}
                  </div>
                )
              }).filter((c): c is NonNullable<typeof c> => c !== null)

              if (renderedCategories.length === 0) {
                return (
                  <p className="studio-empty-state" data-testid="shortcuts-empty-state">
                    {t('shortcutsModal.noMatch', { query: shortcutQuery.trim() })}
                  </p>
                )
              }
              return renderedCategories
            })()}
          </div>
        ) : null}
      </div>
    </div>,
    getStudioPortalTarget(),
  )
}
