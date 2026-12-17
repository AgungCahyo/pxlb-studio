import { useEffect, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { DisclosureGroup } from './inspector/InspectorPrimitives'
import { StudioColorField } from './StudioColorField'
import { getStudioPortalTarget, handleModalFocusTrapKeyDown } from './StudioModal'
import { handleTablistKeyDown } from './tablistKeyboard'
import { NumericInput } from '../input/NumericInput'
import {
  SHORTCUT_CATEGORY_LABELS,
  SHORTCUT_CATEGORY_ORDER,
  SHORTCUT_DESCRIPTORS,
  assignShortcutBinding,
  detectShortcutProfile,
  exportShortcutsJson,
  extractShortcutOverrides,
  findStructuralShortcutConflict,
  formatShortcutForDisplay,
  getShortcutProfileOverrides,
  importShortcutsJson,
  resolveKeyboardShortcuts,
  shortcutFromKeyboardEvent,
  swapShortcutBindings,
  type HoldAltOverride,
  type HoldSpaceOverride,
  type MouseMiddleAction,
  type MouseRightAction,
  type MouseWheelAction,
  type ShortcutActionId,
  type ShortcutProfileId,
  type StylusBarrelPrimaryAction,
  type StylusBarrelSecondaryAction,
  type KeyboardShortcutMap,
} from '../config/keyboardShortcuts'
import {
  getAllWorkspaceLayouts,
  applySavedWorkspaceLayoutToProfile,
  deleteWorkspaceLayout,
  duplicateWorkspaceLayout,
  exportWorkspaceLayoutsJson,
  importWorkspaceLayoutsJson,
  renameWorkspaceLayout,
  saveCustomWorkspaceLayout,
  type FloatingPanelBounds,
  type SavedWorkspaceLayout,
} from '../config/workspaceLayouts'
import {
  USER_GUIDE_TOPIC_DEFS,
  type UserGuideTopicId,
} from '../config/userGuideTopicsMeta'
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
import { resolveAllowedWorkspaceProfileId } from '../config/featureFlags'
import {
  resolveEffectiveLayerDockPosition,
  resolveWorkspaceProfile,
} from '../config/workspaceDefaults'
import {
  ALL_BOTTOM_DOCK_PANELS,
  DEFAULT_GESTURE_WIDTH,
  DEFAULT_PALETTE_WIDTH,
  DEFAULT_PROPERTIES_DOCK_WIDTH,
  DEFAULT_TIMELINE_HEIGHT,
  DEFAULT_TIMELINE_WIDTH,
  GESTURE_WIDTH_MAX,
  GESTURE_WIDTH_MIN,
  PALETTE_WIDTH_MAX,
  PALETTE_WIDTH_MIN,
  PROPERTIES_DOCK_WIDTH_MAX,
  PROPERTIES_DOCK_WIDTH_MIN,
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
  type PropertiesDockSide,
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
  EMPTY_TIMELAPSE_STATS,
  formatTimelapseBytes,
  type TimelapseStorageStats,
} from '../timelapseStorage'
import type { SqueezeMode } from './QuickActionMenu'
import { STUDIO_LOCALES, translateActive, type MessageId, type StudioLocale } from '../locale'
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
  COMMUNITY_THEME_PORTAL_URL,
  buildApplyCommunityThemeResult,
  buildCommunityThemeContributionArchive,
  buildCommunityThemeSubmissionMailto,
  downloadCommunityThemePack,
  fetchCommunityThemeCatalog,
  importCommunityThemeZip,
  removeDownloadedTheme,
  sanitizeCommunityThemeId,
  upsertDownloadedTheme,
  validateCommunityThemeContribution,
  type CommunityThemeCatalogEntry,
  type CommunityThemeContributionIssue,
  type DownloadedCommunityTheme,
} from '../communityThemes'
import type { StorageLocationMode, SyncStatusState } from '../storage/storageContracts'
import { parseDriveConnectionReason } from '../integrations/driveRuntime'
import { PWAInstallButton } from '../pwa/PWAInstallButton'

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

export type SettingsCategory = 'appearance' | 'workspace' | 'input' | 'shortcuts' | 'storage'

export type SettingsTab =
  | 'general'
  | 'canvas'
  | 'drawing'
  | 'animation'
  | 'features'
  | 'keyboard'
  | SettingsCategory

export function normalizeSettingsCategory(tab: SettingsTab): SettingsCategory {
  if (tab === 'general' || tab === 'appearance') return 'appearance'
  if (tab === 'canvas' || tab === 'animation' || tab === 'features' || tab === 'workspace') {
    return 'workspace'
  }
  if (tab === 'drawing' || tab === 'input') return 'input'
  if (tab === 'keyboard' || tab === 'shortcuts') return 'shortcuts'
  return 'storage'
}

const SETTINGS_CATEGORIES: readonly SettingsCategory[] = [
  'appearance',
  'workspace',
  'input',
  'shortcuts',
  'storage',
] as const

const CATEGORY_MESSAGE_IDS: Record<SettingsCategory, MessageId> = {
  appearance: 'settings.cat.appearance',
  workspace: 'settings.cat.workspace',
  input: 'settings.cat.input',
  shortcuts: 'settings.cat.shortcuts',
  storage: 'settings.cat.storage',
}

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
  readonly pixelSnap?: boolean
  readonly freehandSnap?: boolean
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
  readonly shortcutProfile?: ShortcutProfileId
  readonly holdSpaceOverride?: HoldSpaceOverride
  readonly holdAltOverride?: HoldAltOverride
  readonly mouseMiddleAction?: MouseMiddleAction
  readonly mouseRightAction?: MouseRightAction
  readonly mouseWheelAction?: MouseWheelAction
  readonly stylusBarrelPrimaryAction?: StylusBarrelPrimaryAction
  readonly stylusBarrelSecondaryAction?: StylusBarrelSecondaryAction
  readonly joystickSlots?: readonly JoystickSlot[]
  readonly joystickResetAfter?: readonly boolean[]
  readonly joystickPosition?: JoystickPosition
  readonly pressureSizeEnabled?: boolean
  readonly pressureOpacityEnabled?: boolean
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
  readonly propertiesDockSide?: PropertiesDockSide
  readonly propertiesDockWidth?: number
  readonly savedWorkspaceLayouts?: readonly SavedWorkspaceLayout[]
  readonly activeWorkspaceLayoutId?: string | null
  readonly floatingPanelBounds?: Readonly<Record<string, FloatingPanelBounds>>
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
  readonly hasPersistedClipboard?: boolean
  readonly storageBackend?: 'indexeddb' | 'localstorage'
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
  }
  readonly onUpdatePrefs: (patch: Partial<WorkspacePreferences>) => void
  readonly onUpdateCustomIcons?: (next: CustomIconMap) => void
  readonly onUpdateCustomUiFont?: (next: CustomUiFont | null) => void
  readonly onUpdateDownloadedThemes?: (next: readonly DownloadedCommunityTheme[]) => void
  readonly onToggleModule: (key: 'gestureOpen' | 'paletteOpen' | 'layersOpen', value: boolean) => void
  readonly onResetLayout: () => void
  readonly onSignInDrive?: () => void
  readonly onReconnectDrive?: () => void
  readonly onSwitchDriveAccount?: () => void
  readonly onSignOutDrive?: () => void
  readonly onSyncDriveNow?: () => void
  readonly onClearPersistedClipboard?: () => void
  readonly onClearTimelapseStorage?: () => void
  readonly onCaptureStateChange?: (capturing: boolean) => void
  readonly onNotify?: (message: string) => void
  readonly onOpenShortcutsReference?: () => void
  readonly onOpenUserGuide?: (topic?: UserGuideTopicId) => void
  readonly requestedTab?: { readonly tab: SettingsTab; readonly nonce: number } | null
  readonly customAssetsOpen?: boolean
  readonly onToggleCustomAssets?: () => void
  readonly onClose: () => void
}

interface SearchableSectionDescriptor {
  readonly id: string
  readonly category: SettingsCategory
  readonly matches: (normalizedQuery: string) => boolean
  readonly render: (scopeLabel: string) => ReactNode
}

export function SettingsModal({
  open,
  prefs,
  activeProfileId = '2d',
  customIcons = {},
  customUiFont = null,
  downloadedThemes = [],
  hasPersistedClipboard = false,
  storageBackend = 'indexeddb',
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
  onResetLayout,
  onSignInDrive,
  onReconnectDrive,
  onSwitchDriveAccount,
  onSignOutDrive,
  onSyncDriveNow,
  onClearPersistedClipboard,
  onClearTimelapseStorage,
  onCaptureStateChange,
  onNotify,
  onOpenShortcutsReference,
  onOpenUserGuide,
  requestedTab = null,
  customAssetsOpen: controlledCustomAssetsOpen,
  onToggleCustomAssets,
  onClose,
}: SettingsModalProps) {
  const t = useStudioText()
  const [category, setCategory] = useState<SettingsCategory>('appearance')
  const [globalQuery, setGlobalQuery] = useState('')
  const [localCustomAssetsOpen, setLocalCustomAssetsOpen] = useState(false)
  const customAssetsOpen = controlledCustomAssetsOpen ?? localCustomAssetsOpen
  const toggleCustomAssets = onToggleCustomAssets ?? (() => setLocalCustomAssetsOpen((o) => !o))
  const [shortcutQuery, setShortcutQuery] = useState('')
  const [capturingActionId, setCapturingActionId] = useState<ShortcutActionId | null>(null)
  const [lastClearedConflict, setLastClearedConflict] = useState<{
    readonly actionId: ShortcutActionId
    readonly clearedActionId: ShortcutActionId
    readonly prevBinding: string
    readonly newBinding: string
  } | null>(null)
  const [layoutNameDraft, setLayoutNameDraft] = useState('')
  const [renamingLayoutId, setRenamingLayoutId] = useState<string | null>(null)
  const [renamingLayoutName, setRenamingLayoutName] = useState('')
  const [iconSearch, setIconSearch] = useState('')
  const [iconPackStatus, setIconPackStatus] = useState<string | null>(null)
  const [uiFontStatus, setUiFontStatus] = useState<string | null>(null)
  const [catalogEntries, setCatalogEntries] = useState<readonly CommunityThemeCatalogEntry[]>([])
  const [catalogStatus, setCatalogStatus] = useState<'idle' | 'loading' | 'ready' | 'error'>('idle')
  const [catalogError, setCatalogError] = useState<string | null>(null)
  const [downloadingThemeId, setDownloadingThemeId] = useState<string | null>(null)
  const [communityThemeQuery, setCommunityThemeQuery] = useState('')
  const [communityThemeStatus, setCommunityThemeStatus] = useState<string | null>(null)
  const [contributeOpen, setContributeOpen] = useState(false)
  const [contribName, setContribName] = useState(() =>
    translateActive('settings.communityThemes.defaultName'),
  )
  const [contribId, setContribId] = useState('')
  const [contribAuthor, setContribAuthor] = useState('')
  const [contribVersion, setContribVersion] = useState('1.0.0')
  const [contribDescription, setContribDescription] = useState('')
  const [contribIncludeIcons, setContribIncludeIcons] = useState(true)
  const [contribIncludeFont, setContribIncludeFont] = useState(true)
  const [contribStatus, setContribStatus] = useState<string | null>(null)
  const [catalogRefreshNonce, setCatalogRefreshNonce] = useState(0)
  const lastFetchedNonceRef = useRef<number | null>(null)
  const dialogRef = useRef<HTMLDivElement | null>(null)
  const onCloseRef = useRef(onClose)
  onCloseRef.current = onClose
  const batchIconInputRef = useRef<HTMLInputElement | null>(null)
  const folderIconInputRef = useRef<HTMLInputElement | null>(null)
  const zipIconInputRef = useRef<HTMLInputElement | null>(null)
  const zipThemeInputRef = useRef<HTMLInputElement | null>(null)
  const fileUiFontInputRef = useRef<HTMLInputElement | null>(null)
  const folderUiFontInputRef = useRef<HTMLInputElement | null>(null)
  const importLayoutsInputRef = useRef<HTMLInputElement | null>(null)
  const importShortcutsInputRef = useRef<HTMLInputElement | null>(null)

  const trimmedGlobalQuery = globalQuery.trim()
  const normalizedGlobalQuery = trimmedGlobalQuery.toLowerCase()
  const isSearching = normalizedGlobalQuery !== ''

  useEffect(() => {
    if (!open || (category !== 'appearance' && !isSearching)) return
    if (lastFetchedNonceRef.current === catalogRefreshNonce) return
    let cancelled = false
    const controller = new AbortController()
    setCatalogStatus('loading')
    setCatalogError(null)
    void fetchCommunityThemeCatalog(controller.signal)
      .then((entries) => {
        if (cancelled) return
        lastFetchedNonceRef.current = catalogRefreshNonce
        setCatalogEntries(entries)
        setCatalogStatus('ready')
      })
      .catch((err) => {
        if (cancelled || (err instanceof Error && err.name === 'AbortError')) return
        lastFetchedNonceRef.current = catalogRefreshNonce
        setCatalogStatus('error')
        setCatalogError(
          err instanceof Error ? err.message : translateActive('settings.communityThemes.loadFailed'),
        )
      })
    return () => {
      cancelled = true
      controller.abort()
    }
  }, [open, category, isSearching, catalogRefreshNonce])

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
      if (capturingActionId !== null) return
      if (event.key === 'Tab') {
        handleModalFocusTrapKeyDown(event, dialogRef.current)
        return
      }
      if (event.defaultPrevented || event.key !== 'Escape') return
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
      setCategory(normalizeSettingsCategory(requestedTab.tab))
      setGlobalQuery('')
    }
  }, [requestedTab])

  useEffect(() => {
    const captureEligible = open && (category === 'shortcuts' || isSearching)
    const active = captureEligible && capturingActionId !== null
    onCaptureStateChange?.(active)
    return () => {
      onCaptureStateChange?.(false)
    }
  }, [open, category, isSearching, capturingActionId, onCaptureStateChange])

  useEffect(() => {
    if (!open || (category !== 'shortcuts' && !isSearching)) {
      setCapturingActionId(null)
    }
  }, [open, category, isSearching])

  useEffect(() => {
    if (!open || (category !== 'shortcuts' && !isSearching) || capturingActionId === null) return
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
      const prevBinding = currentMap[capturingActionId]
      const { nextMap, clearedActionId } = assignShortcutBinding(
        currentMap,
        capturingActionId,
        combo,
      )
      const nextOverrides = extractShortcutOverrides(nextMap)
      onUpdatePrefs({
        keyboardShortcuts: nextOverrides,
        shortcutProfile: detectShortcutProfile(nextOverrides),
      })
      setCapturingActionId(null)
      if (clearedActionId !== null) {
        setLastClearedConflict({
          actionId: capturingActionId,
          clearedActionId,
          prevBinding,
          newBinding: combo,
        })
        const clearedLabel =
          SHORTCUT_DESCRIPTORS.find((d) => d.id === clearedActionId)?.label ?? clearedActionId
        onNotify?.(
          t('settings.extra.assignedCleared', {
            combo: formatShortcutForDisplay(combo),
            label: clearedLabel,
          }),
        )
      } else {
        setLastClearedConflict(null)
        const structuralConflict = findStructuralShortcutConflict(combo, capturingActionId)
        if (structuralConflict !== null) {
          onNotify?.(
            t('shortcuts.conflict.structural', {
              combo: structuralConflict.combo,
              label: structuralConflict.label,
            }),
          )
        }
      }
    }
    window.addEventListener('keydown', onCaptureKeyDown, true)
    return () => {
      window.removeEventListener('keydown', onCaptureKeyDown, true)
    }
  }, [open, category, isSearching, capturingActionId, prefs.keyboardShortcuts, onUpdatePrefs, onNotify, t])

  if (!open) return null

  const containsAny = (q: string, phrases: readonly string[]): boolean => {
    return phrases.some((p) => p.toLowerCase().includes(q))
  }

  const customAssetsExpanded = customAssetsOpen || isSearching
  const contributeExpanded = contributeOpen || isSearching

  const renderLanguageAndThemeSection = (scopeLabel: string) => (
    <section className="studio-section" data-testid="settings-section-app" key="appearance-theme">
      <header className="studio-section-head">
        <span className="studio-section-title">
          {t('settings.language')} &amp; {t('settings.theme')}
        </span>
        <span className="studio-scope-tag">{scopeLabel}</span>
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
              <span className="community-themes-title">{t('settings.communityThemes')}</span>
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
                        onUpdateDownloadedThemes?.(upsertDownloadedTheme(downloadedThemes, imported))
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
                    const hasIcons = Boolean(theme.icons && Object.keys(theme.icons).length > 0)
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
                <div className="community-themes-list" data-testid="community-themes-catalog">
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
                              <span className="community-theme-desc">{entry.description}</span>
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
                                  const msg = t('settings.communityThemes.downloadedToast', {
                                    name: pack.name,
                                  })
                                  setCommunityThemeStatus(msg)
                                  onNotify?.(msg)
                                })
                                .catch((err) => {
                                  const msg =
                                    err instanceof Error
                                      ? err.message
                                      : translateActive('settings.communityThemes.downloadFailed')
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
            {(() => {
              const activeColors = resolveThemeColors(prefs.theme, prefs.customThemeColors)
              const contribIconCount = Object.keys(customIcons).length
              const hasCustomFont = customUiFont !== null && customUiFont !== undefined
              const buildContribInput = () => ({
                name: contribName,
                id: contribId,
                author: contribAuthor,
                version: contribVersion,
                description: contribDescription,
                colors: activeColors,
                customIcons,
                customUiFont,
                includeIcons: contribIncludeIcons && contribIconCount > 0,
                includeFont: contribIncludeFont && hasCustomFont,
              })
              const contribPreflight = validateCommunityThemeContribution(buildContribInput())
              const contribAssetParts = [t('settings.communityThemes.assetColors')]
              if (contribPreflight.iconCount > 0) {
                contribAssetParts.push(t('settings.communityThemes.assetIcons'))
              }
              if (contribPreflight.hasFont) {
                contribAssetParts.push(t('settings.communityThemes.assetFont'))
              }
              const issueLabel = (issue: CommunityThemeContributionIssue): string => {
                switch (issue) {
                  case 'missingName':
                    return t('settings.communityThemes.contributeIssueName')
                  case 'invalidId':
                    return t('settings.communityThemes.contributeIssueId')
                  case 'missingAuthor':
                    return t('settings.communityThemes.contributeIssueAuthor')
                  case 'invalidVersion':
                    return t('settings.communityThemes.contributeIssueVersion')
                  case 'archiveTooLarge':
                    return t('settings.communityThemes.contributeIssueLarge')
                  case 'invalidColors':
                    return t('settings.theme')
                }
              }
              const mailtoHref = buildCommunityThemeSubmissionMailto(contribPreflight)
              const schemeLabel =
                contribPreflight.colorScheme === 'dark'
                  ? t('settings.communityThemes.schemeDark')
                  : t('settings.communityThemes.schemeLight')
              return (
                <DisclosureGroup
                  label={t('settings.communityThemes.contributeToggle')}
                  expanded={contributeExpanded}
                  onToggle={() => setContributeOpen((o) => !o)}
                  toggleTestId="community-theme-contribute-toggle"
                  panelTestId="community-theme-contribute-panel"
                >
                  <p className="panel-note">{t('settings.communityThemes.contributeNote')}</p>
                  <div className="contribute-theme-preview">
                    <div className="community-theme-swatches" aria-hidden="true">
                      {(
                        [
                          activeColors.bg,
                          activeColors.panel,
                          activeColors.accent,
                          activeColors.text,
                        ] as const
                      ).map((hex, index) => (
                        <span
                          key={`contrib-sw-${index}`}
                          className="community-theme-swatch"
                          style={{ backgroundColor: hex }}
                        />
                      ))}
                    </div>
                    <span className="contribute-theme-scheme">{schemeLabel}</span>
                  </div>
                  <div className="contribute-theme-grid">
                    <label className="contribute-theme-field">
                      <span>{t('settings.communityThemes.contributeName')}</span>
                      <input
                        type="text"
                        data-testid="contribute-theme-name"
                        value={contribName}
                        maxLength={64}
                        onChange={(e) => {
                          setContribName(e.target.value)
                          setContribStatus(null)
                        }}
                      />
                    </label>
                    <label className="contribute-theme-field">
                      <span>{t('settings.communityThemes.contributeId')}</span>
                      <input
                        type="text"
                        data-testid="contribute-theme-id"
                        placeholder={sanitizeCommunityThemeId(contribName) ?? 'my-custom-theme'}
                        value={contribId}
                        maxLength={48}
                        onChange={(e) => {
                          setContribId(e.target.value)
                          setContribStatus(null)
                        }}
                      />
                    </label>
                    <label className="contribute-theme-field">
                      <span>{t('settings.communityThemes.contributeAuthor')}</span>
                      <input
                        type="text"
                        data-testid="contribute-theme-author"
                        value={contribAuthor}
                        maxLength={48}
                        placeholder={t('settings.communityThemes.authorPlaceholder')}
                        onChange={(e) => {
                          setContribAuthor(e.target.value)
                          setContribStatus(null)
                        }}
                      />
                    </label>
                    <label className="contribute-theme-field">
                      <span>{t('settings.communityThemes.contributeVersion')}</span>
                      <input
                        type="text"
                        data-testid="contribute-theme-version"
                        value={contribVersion}
                        maxLength={24}
                        placeholder="1.0.0"
                        onChange={(e) => {
                          setContribVersion(e.target.value)
                          setContribStatus(null)
                        }}
                      />
                    </label>
                    <label className="contribute-theme-field contribute-theme-field-wide">
                      <span>{t('settings.communityThemes.contributeDesc')}</span>
                      <input
                        type="text"
                        data-testid="contribute-theme-description"
                        value={contribDescription}
                        maxLength={180}
                        onChange={(e) => {
                          setContribDescription(e.target.value)
                          setContribStatus(null)
                        }}
                      />
                    </label>
                  </div>
                  <div className="contribute-theme-assets">
                    <label className="contribute-theme-check">
                      <input
                        type="checkbox"
                        data-testid="contribute-theme-include-icons"
                        checked={contribIncludeIcons && contribIconCount > 0}
                        disabled={contribIconCount === 0}
                        onChange={(e) => {
                          setContribIncludeIcons(e.target.checked)
                          setContribStatus(null)
                        }}
                      />
                      <span>
                        {t('settings.communityThemes.contributeIncludeIcons', {
                          count: contribIconCount,
                        })}
                      </span>
                    </label>
                    <label className="contribute-theme-check">
                      <input
                        type="checkbox"
                        data-testid="contribute-theme-include-font"
                        checked={contribIncludeFont && hasCustomFont}
                        disabled={!hasCustomFont}
                        onChange={(e) => {
                          setContribIncludeFont(e.target.checked)
                          setContribStatus(null)
                        }}
                      />
                      <span>
                        {t('settings.communityThemes.contributeIncludeFont', {
                          name: hasCustomFont
                            ? customUiFont.fileName
                            : t('settings.communityThemes.contributeNoFont'),
                        })}
                      </span>
                    </label>
                  </div>
                  <p
                    className={`contribute-theme-preflight ${contribPreflight.ready ? 'ready' : 'warn'}`}
                    data-testid="contribute-theme-preflight"
                  >
                    {contribPreflight.ready && contribPreflight.sanitizedId
                      ? t('settings.communityThemes.contributeReady', {
                          id: contribPreflight.sanitizedId,
                          scheme: schemeLabel,
                          assets: contribAssetParts.join(', '),
                        })
                      : t('settings.communityThemes.contributeFixFields', {
                          issues: contribPreflight.issues.map(issueLabel).join(', '),
                        })}
                  </p>
                  {contribStatus !== null ? (
                    <p className="panel-note" data-testid="contribute-theme-status">
                      {contribStatus}
                    </p>
                  ) : null}
                  <div className="contribute-theme-actions">
                    <button
                      type="button"
                      className="mini-button button-accent"
                      data-testid="contribute-theme-download-zip"
                      disabled={!contribPreflight.ready}
                      onClick={() => {
                        const built = buildCommunityThemeContributionArchive(buildContribInput())
                        downloadBlob(
                          new Blob([new Uint8Array(built.zipBytes)], { type: 'application/zip' }),
                          built.fileName,
                        )
                        const msg = t('settings.communityThemes.contributePackagedToast', {
                          file: built.fileName,
                        })
                        setContribStatus(msg)
                        onNotify?.(msg)
                      }}
                    >
                      {t('settings.communityThemes.contributeDownloadZip')}
                    </button>
                    <button
                      type="button"
                      className="mini-button"
                      data-testid="contribute-theme-save-local"
                      disabled={!contribPreflight.ready}
                      onClick={() => {
                        const built = buildCommunityThemeContributionArchive(buildContribInput())
                        onUpdateDownloadedThemes?.(
                          upsertDownloadedTheme(downloadedThemes, built.theme),
                        )
                        const msg = t('settings.communityThemes.contributeSavedLocalToast', {
                          name: built.theme.name,
                        })
                        setContribStatus(msg)
                        onNotify?.(msg)
                      }}
                    >
                      {t('settings.communityThemes.contributeSaveLocal')}
                    </button>
                    <button
                      type="button"
                      className="mini-button"
                      data-testid="contribute-theme-copy-json"
                      disabled={!contribPreflight.ready}
                      onClick={() => {
                        const built = buildCommunityThemeContributionArchive(buildContribInput())
                        const jsonText = JSON.stringify(built.manifest, null, 2)
                        void (async () => {
                          try {
                            if (!navigator.clipboard?.writeText) {
                              throw new Error('Clipboard unavailable')
                            }
                            await navigator.clipboard.writeText(jsonText)
                            const msg = t('settings.communityThemes.contributeCopiedJson')
                            setContribStatus(msg)
                            onNotify?.(msg)
                          } catch {
                            const msg = t('settings.communityThemes.contributeCopyFailed')
                            setContribStatus(msg)
                            onNotify?.(msg)
                          }
                        })()
                      }}
                    >
                      {t('settings.communityThemes.contributeCopyJson')}
                    </button>
                  </div>
                  <div
                    className="contribute-theme-channels"
                    data-testid="contribute-theme-channels"
                  >
                    <strong className="contribute-theme-channels-title">
                      {t('settings.communityThemes.contributeChannelsTitle')}
                    </strong>
                    <code className="contribute-theme-tree">
                      {`${contribPreflight.sanitizedId ?? 'my-theme'}/{theme.json, colors.json, images/, font/, README.md}`}
                    </code>
                    <p className="panel-note">
                      {t('settings.communityThemes.contributeChannelsHint')}
                    </p>
                    <div className="contribute-theme-links">
                      <button
                        type="button"
                        className="mini-button"
                        data-testid="contribute-theme-spec-link"
                        onClick={() => onOpenUserGuide?.('themes')}
                      >
                        {t('settings.communityThemes.contributeLinkSpec')}
                      </button>
                      <a
                        className="mini-button"
                        href={mailtoHref}
                        data-testid="contribute-theme-email-link"
                      >
                        {t('settings.communityThemes.contributeLinkEmail')}
                      </a>
                      <a
                        className="mini-button"
                        href={COMMUNITY_THEME_PORTAL_URL}
                        target="_blank"
                        rel="noopener noreferrer"
                        data-testid="contribute-theme-community-link"
                      >
                        {t('settings.communityThemes.contributeLinkCommunity')}
                      </a>
                    </div>
                  </div>
                </DisclosureGroup>
              )
            })()}
          </div>
        )
      })()}
    </section>
  )

  const renderCustomAssetsSection = (scopeLabel: string) => (
    <section
      className="studio-section"
      data-testid="settings-section-custom-assets"
      key="appearance-assets"
    >
      <header className="studio-section-head">
        <span className="studio-section-title">{t('settings.section.customAssets')}</span>
        <span className="studio-scope-tag">{scopeLabel}</span>
      </header>
      <DisclosureGroup
        label={t('settings.section.customAssets')}
        expanded={customAssetsExpanded}
        onToggle={toggleCustomAssets}
        toggleTestId="settings-custom-assets-toggle"
        panelTestId="settings-custom-assets-panel"
      >
        <label className="select-row">
          <span>{t('settings.iconPack')}</span>
          <select
            data-testid="settings-icon-pack"
            aria-label={t('settings.iconPack')}
            value={prefs.iconPack ?? 'default'}
            onChange={(e) => onUpdatePrefs({ iconPack: e.target.value as IconPackMode })}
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
                  } catch (err) {
                    const message =
                      err instanceof Error ? err.message : t('settings.iconPack.invalidArchive')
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
      </DisclosureGroup>
    </section>
  )

  const renderInterfaceComfortSection = (scopeLabel: string) => (
    <section
      className="studio-section"
      data-testid="settings-section-interface-comfort"
      key="appearance-comfort"
    >
      <header className="studio-section-head">
        <span className="studio-section-title">{t('settings.section.interfaceComfort')}</span>
        <span className="studio-scope-tag">{scopeLabel}</span>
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
          checked={prefs.showToasts}
          onChange={(e) => onUpdatePrefs({ showToasts: e.target.checked })}
        />
        {t('settings.showToasts')}
      </label>
      <div className="settings-field-block">
        <label className="check-row" title={t('settings.extra.indicesTitle')}>
          <input
            type="checkbox"
            data-testid="settings-indices-start-at-zero"
            checked={Boolean(prefs.indicesStartAtZero)}
            onChange={(e) => onUpdatePrefs({ indicesStartAtZero: e.target.checked })}
          />
          {t('settings.indicesZero')}
        </label>
        <p className="settings-desc">{t('settings.desc.indicesZero')}</p>
      </div>
      <div className="user-guide-block" data-testid="settings-user-guide-block">
        <div className="user-guide-head">
          <div className="user-guide-copy">
            <span className="user-guide-title">{t('settings.userGuide.title')}</span>
            <p className="settings-desc">{t('settings.userGuide.desc')}</p>
          </div>
          <div className="user-guide-actions">
            <button
              type="button"
              className="mini-button button-accent"
              data-testid="settings-user-guide-link"
              onClick={() => onOpenUserGuide?.('tools')}
            >
              {t('settings.userGuide.open')}
            </button>
            {onOpenShortcutsReference !== undefined ? (
              <button
                type="button"
                className="mini-button"
                data-testid="settings-user-guide-shortcuts"
                onClick={onOpenShortcutsReference}
              >
                {t('settings.userGuide.shortcutsBtn')}
              </button>
            ) : null}
          </div>
        </div>
        <div className="user-guide-topics" data-testid="settings-user-guide-topics">
          {USER_GUIDE_TOPIC_DEFS.map((topic) => (
            <button
              key={topic.id}
              type="button"
              className="user-guide-topic-link"
              data-testid={`settings-user-guide-topic-${topic.id}`}
              onClick={() => onOpenUserGuide?.(topic.id)}
            >
              {t(topic.labelKey)}
            </button>
          ))}
        </div>
      </div>
    </section>
  )

  const renderWorkspaceLayoutSection = (scopeLabel: string) => (
    <section className="studio-section" data-testid="settings-section-workspace" key="ws-layout">
      <header className="studio-section-head">
        <span className="studio-section-title">{t('panelManager.title')}</span>
        <span className="studio-scope-tag accent">
          {scopeLabel} ·{' '}
          {resolveAllowedWorkspaceProfileId(activeProfileId) === '3d'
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
      <div className="settings-field-block">
        <label className="check-row">
          <input
            type="checkbox"
            checked={prefs.layerFlashEnabled ?? true}
            onChange={(e) => onUpdatePrefs({ layerFlashEnabled: e.target.checked })}
          />
          {t('settings.features.layerFlash')}
        </label>
        <p className="settings-desc">{t('settings.desc.layerFlash')}</p>
      </div>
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
              <span className="bottom-dock-customizer-title">{t('bottomDock.sectionTitle')}</span>
              <span className="workspace-profile-tag" data-testid="settings-active-profile-tag">
                {resolveAllowedWorkspaceProfileId(activeProfileId) === '3d'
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

      {(() => {
        const effectiveProfile = resolveWorkspaceProfile(prefs, activeProfileId)
        const customLayouts = prefs.savedWorkspaceLayouts ?? []
        const allLayouts = getAllWorkspaceLayouts(customLayouts)
        const applyLayout = (layout: SavedWorkspaceLayout): void => {
          const applied = applySavedWorkspaceLayoutToProfile(
            layout,
            effectiveProfile,
            activeProfileId,
          )
          onUpdatePrefs({
            ...applied,
            activeWorkspaceLayoutId: layout.id,
          })
          onNotify?.(t('pro.workspace.appliedLayout', { name: layout.name }))
        }
        return (
          <div className="bottom-dock-customizer" data-testid="workspace-layouts-section">
            <div className="bottom-dock-customizer-head">
              <span className="bottom-dock-customizer-title">
                {t('pro.workspace.layoutsHeading')}
              </span>
              <div className="bottom-dock-order-actions">
                <button
                  type="button"
                  className="mini-button"
                  data-testid="workspace-layout-export-btn"
                  disabled={customLayouts.length === 0}
                  onClick={() => {
                    downloadBlob(
                      new Blob([exportWorkspaceLayoutsJson(customLayouts)], {
                        type: 'application/json',
                      }),
                      'pxlb-workspace-layouts.json',
                    )
                  }}
                >
                  {t('pro.workspace.exportLayouts')}
                </button>
                <button
                  type="button"
                  className="mini-button"
                  data-testid="workspace-layout-import-btn"
                  onClick={() => importLayoutsInputRef.current?.click()}
                >
                  {t('pro.workspace.importLayouts')}
                </button>
                <input
                  ref={importLayoutsInputRef}
                  className="hidden-input"
                  type="file"
                  accept=".json,application/json"
                  data-testid="workspace-layout-import-input"
                  onChange={(e) => {
                    const file = e.target.files?.[0]
                    e.target.value = ''
                    if (!file) return
                    void file.text().then((raw) => {
                      const res = importWorkspaceLayoutsJson(raw, customLayouts)
                      if (res.importedCount > 0) {
                        onUpdatePrefs({ savedWorkspaceLayouts: res.nextLayouts })
                        onNotify?.(
                          t('pro.workspace.importedLayouts', { count: res.importedCount }),
                        )
                      }
                    })
                  }}
                />
              </div>
            </div>

            <label className="select-row">
              <span>{t('pro.workspace.propertiesDockSide')}</span>
              <select
                data-testid="settings-properties-dock-side"
                aria-label={t('pro.workspace.propertiesDockSide')}
                value={effectiveProfile.propertiesDockSide}
                onChange={(e) =>
                  onUpdatePrefs({ propertiesDockSide: e.target.value as PropertiesDockSide })
                }
              >
                <option value="right">{t('pro.props.dockSideRight')}</option>
                <option value="left">{t('pro.props.dockSideLeft')}</option>
                <option value="floating">{t('pro.props.dockSideFloating')}</option>
              </select>
            </label>

            <label className="select-row">
              <span>{t('pro.workspace.propertiesDockWidth')}</span>
              <NumericInput
                min={PROPERTIES_DOCK_WIDTH_MIN}
                max={PROPERTIES_DOCK_WIDTH_MAX}
                defaultValue={DEFAULT_PROPERTIES_DOCK_WIDTH}
                data-testid="settings-properties-dock-width"
                aria-label={t('pro.workspace.propertiesDockWidth')}
                value={effectiveProfile.propertiesDockWidth}
                onCommit={(val) => onUpdatePrefs({ propertiesDockWidth: val })}
              />
            </label>

            <div className="workspace-layout-save-row">
              <input
                type="text"
                className="shortcuts-search"
                data-testid="workspace-layout-name-input"
                aria-label={t('pro.workspace.layoutNamePlaceholder')}
                placeholder={t('pro.workspace.layoutNamePlaceholder')}
                value={layoutNameDraft}
                onChange={(e) => setLayoutNameDraft(e.target.value)}
              />
              <button
                type="button"
                className="mini-button button-accent"
                data-testid="workspace-layout-save-btn"
                onClick={() => {
                  const res = saveCustomWorkspaceLayout(
                    customLayouts,
                    layoutNameDraft,
                    effectiveProfile,
                  )
                  onUpdatePrefs({
                    savedWorkspaceLayouts: res.nextLayouts,
                    activeWorkspaceLayoutId: res.created.id,
                  })
                  setLayoutNameDraft('')
                  onNotify?.(t('pro.workspace.appliedLayout', { name: res.created.name }))
                }}
              >
                {t('pro.workspace.saveLayout')}
              </button>
            </div>

            <div className="workspace-layout-list" data-testid="workspace-layout-list">
              {allLayouts.map((layout) => {
                const isActive = prefs.activeWorkspaceLayoutId === layout.id
                const isRenaming = renamingLayoutId === layout.id
                return (
                  <div
                    key={layout.id}
                    className={`workspace-layout-card ${isActive ? 'is-active' : ''}`}
                    data-testid={`workspace-layout-card-${layout.id}`}
                  >
                    <div className="workspace-layout-card-info">
                      {isRenaming ? (
                        <input
                          type="text"
                          className="workspace-layout-rename-input"
                          data-testid={`workspace-layout-rename-input-${layout.id}`}
                          aria-label={t('pro.workspace.rename')}
                          value={renamingLayoutName}
                          onChange={(e) => setRenamingLayoutName(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                              e.preventDefault()
                              onUpdatePrefs({
                                savedWorkspaceLayouts: renameWorkspaceLayout(
                                  customLayouts,
                                  layout.id,
                                  renamingLayoutName,
                                ),
                              })
                              setRenamingLayoutId(null)
                            } else if (e.key === 'Escape') {
                              e.stopPropagation()
                              setRenamingLayoutId(null)
                            }
                          }}
                        />
                      ) : (
                        <span className="bottom-dock-order-name">{layout.name}</span>
                      )}
                      {layout.builtIn ? (
                        <span className="studio-scope-tag">{t('pro.workspace.builtInTag')}</span>
                      ) : null}
                    </div>
                    <div className="bottom-dock-order-actions">
                      <button
                        type="button"
                        className={`mini-button ${isActive ? 'active' : ''}`}
                        data-testid={`workspace-layout-apply-${layout.id}`}
                        onClick={() => applyLayout(layout)}
                      >
                        {t('pro.workspace.apply')}
                      </button>
                      <button
                        type="button"
                        className="mini-button"
                        data-testid={`workspace-layout-duplicate-${layout.id}`}
                        onClick={() =>
                          onUpdatePrefs({
                            savedWorkspaceLayouts: duplicateWorkspaceLayout(
                              customLayouts,
                              layout.id,
                              t('pro.presets.copyWord'),
                            ),
                          })
                        }
                      >
                        {t('pro.workspace.duplicate')}
                      </button>
                      {!layout.builtIn ? (
                        <>
                          {isRenaming ? (
                            <button
                              type="button"
                              className="mini-button button-accent"
                              data-testid={`workspace-layout-rename-confirm-${layout.id}`}
                              onClick={() => {
                                onUpdatePrefs({
                                  savedWorkspaceLayouts: renameWorkspaceLayout(
                                    customLayouts,
                                    layout.id,
                                    renamingLayoutName,
                                  ),
                                })
                                setRenamingLayoutId(null)
                              }}
                            >
                              ✓
                            </button>
                          ) : (
                            <button
                              type="button"
                              className="mini-button"
                              data-testid={`workspace-layout-rename-${layout.id}`}
                              onClick={() => {
                                setRenamingLayoutId(layout.id)
                                setRenamingLayoutName(layout.name)
                              }}
                            >
                              {t('pro.workspace.rename')}
                            </button>
                          )}
                          <button
                            type="button"
                            className="mini-button"
                            data-testid={`workspace-layout-delete-${layout.id}`}
                            onClick={() =>
                              onUpdatePrefs({
                                savedWorkspaceLayouts: deleteWorkspaceLayout(
                                  customLayouts,
                                  layout.id,
                                ),
                                ...(prefs.activeWorkspaceLayoutId === layout.id
                                  ? { activeWorkspaceLayoutId: null }
                                  : {}),
                              })
                            }
                          >
                            {t('pro.workspace.delete')}
                          </button>
                        </>
                      ) : null}
                    </div>
                  </div>
                )
              })}
            </div>
          </div>
        )
      })()}

      <button
        type="button"
        className="button full-width-btn"
        data-testid="settings-reset-layout"
        onClick={onResetLayout}
      >
        {t('settings.canvas.resetLayout')}
      </button>
    </section>
  )

  const renderHudAndViewAidsSection = (scopeLabel: string) => (
    <section className="studio-section" data-testid="settings-section-hud-chrome" key="ws-hud">
      <header className="studio-section-head">
        <span className="studio-section-title">{t('settings.section.hudChrome')}</span>
        <span className="studio-scope-tag">{scopeLabel}</span>
      </header>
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
      <div className="settings-field-block">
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
        <p className="settings-desc">{t('settings.desc.gridThreshold')}</p>
      </div>
      <div className="layer-props-section">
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
                onionSkin: { ...prefs.onionSkin, backwardColor },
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
                onionSkin: { ...prefs.onionSkin, forwardColor },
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
                onionSkin: { ...prefs.onionSkin, loopWrap: e.target.checked },
              })
            }
          />
          {t('settings.anim.loopWrap')}
        </label>
        <p className="settings-desc">{t('settings.desc.onionDefaults')}</p>
      </div>
    </section>
  )

  const renderInputToolsSection = (scopeLabel: string) => (
    <section className="studio-section" data-testid="settings-section-drawing-tools" key="input-tools">
      <header className="studio-section-head">
        <span className="studio-section-title">{t('settings.drawing.sectionTools')}</span>
        <span className="studio-scope-tag">{scopeLabel}</span>
      </header>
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
          onChange={(e) => onUpdatePrefs({ sliderQuickTool: e.target.value as ToolId })}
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
      <div className="settings-field-block">
        <label className="check-row">
          <input
            type="checkbox"
            data-testid="settings-quick-shape-line"
            checked={prefs.quickShapeHoldLine ?? true}
            onChange={(e) => onUpdatePrefs({ quickShapeHoldLine: e.target.checked })}
          />
          {t('settings.drawing.quickShapeLine')}
        </label>
        <p className="settings-desc">{t('settings.desc.quickShapeLine')}</p>
      </div>
      <div className="settings-field-block">
        <label className="check-row">
          <input
            type="checkbox"
            checked={prefs.pasteAtOriginalCoord ?? true}
            onChange={(e) => onUpdatePrefs({ pasteAtOriginalCoord: e.target.checked })}
          />
          {t('settings.drawing.pasteOriginal')}
        </label>
        <p className="settings-desc">{t('settings.desc.pasteOriginal')}</p>
      </div>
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

      <div className="bottom-dock-customizer" data-testid="settings-input-overrides">
        <div className="bottom-dock-customizer-head">
          <span className="bottom-dock-customizer-title">{t('pro.input.overridesHeading')}</span>
        </div>
        <label className="select-row">
          <span>{t('pro.input.holdSpaceLabel')}</span>
          <select
            data-testid="settings-hold-space-override"
            aria-label={t('pro.input.holdSpaceLabel')}
            value={prefs.holdSpaceOverride ?? 'pan'}
            onChange={(e) =>
              onUpdatePrefs({ holdSpaceOverride: e.target.value as HoldSpaceOverride })
            }
          >
            <option value="pan">{t('pro.input.pan')}</option>
            <option value="eyedropper">{t('pro.input.eyedropper')}</option>
            <option value="zoom-drag">{t('pro.input.zoomDrag')}</option>
            <option value="none">{t('pro.input.none')}</option>
          </select>
        </label>
        <label className="select-row">
          <span>{t('pro.input.holdAltLabel')}</span>
          <select
            data-testid="settings-hold-alt-override"
            aria-label={t('pro.input.holdAltLabel')}
            value={prefs.holdAltOverride ?? 'eyedropper'}
            onChange={(e) =>
              onUpdatePrefs({ holdAltOverride: e.target.value as HoldAltOverride })
            }
          >
            <option value="eyedropper">{t('pro.input.eyedropper')}</option>
            <option value="erase">{t('pro.input.erase')}</option>
            <option value="swap-color">{t('pro.input.swapColor')}</option>
            <option value="none">{t('pro.input.none')}</option>
          </select>
        </label>
        <label className="select-row">
          <span>{t('pro.input.mouseMiddleLabel')}</span>
          <select
            data-testid="settings-mouse-middle-action"
            aria-label={t('pro.input.mouseMiddleLabel')}
            value={prefs.mouseMiddleAction ?? 'pan'}
            onChange={(e) =>
              onUpdatePrefs({ mouseMiddleAction: e.target.value as MouseMiddleAction })
            }
          >
            <option value="pan">{t('pro.input.pan')}</option>
            <option value="eyedropper">{t('pro.input.eyedropper')}</option>
            <option value="reset-zoom">{t('pro.input.resetZoom')}</option>
            <option value="none">{t('pro.input.none')}</option>
          </select>
        </label>
        <label className="select-row">
          <span>{t('pro.input.mouseRightLabel')}</span>
          <select
            data-testid="settings-mouse-right-action"
            aria-label={t('pro.input.mouseRightLabel')}
            value={prefs.mouseRightAction ?? 'context-menu'}
            onChange={(e) =>
              onUpdatePrefs({ mouseRightAction: e.target.value as MouseRightAction })
            }
          >
            <option value="context-menu">{t('pro.input.contextMenu')}</option>
            <option value="eyedropper">{t('pro.input.eyedropper')}</option>
            <option value="erase">{t('pro.input.erase')}</option>
            <option value="swap-color">{t('pro.input.swapColor')}</option>
          </select>
        </label>
        <label className="select-row">
          <span>{t('pro.input.mouseWheelLabel')}</span>
          <select
            data-testid="settings-mouse-wheel-action"
            aria-label={t('pro.input.mouseWheelLabel')}
            value={prefs.mouseWheelAction ?? 'zoom'}
            onChange={(e) =>
              onUpdatePrefs({ mouseWheelAction: e.target.value as MouseWheelAction })
            }
          >
            <option value="zoom">{t('pro.input.zoom')}</option>
            <option value="brush-size">{t('pro.input.brushSize')}</option>
            <option value="frame-scrub">{t('pro.input.frameScrub')}</option>
            <option value="layer-cycle">{t('pro.input.layerCycle')}</option>
          </select>
        </label>
      </div>
    </section>
  )

  const renderInputGesturesSection = (scopeLabel: string) => (
    <section
      className="studio-section"
      data-testid="settings-section-drawing-gestures"
      key="input-gestures"
    >
      <header className="studio-section-head">
        <span className="studio-section-title">{t('settings.drawing.sectionGestures')}</span>
        <span className="studio-scope-tag">{scopeLabel}</span>
      </header>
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
          onChange={(e) => onUpdatePrefs({ pencilSqueezeMode: e.target.value as SqueezeMode })}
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
  )

  const renderInputPressureSection = (scopeLabel: string) => (
    <section className="studio-section" data-testid="settings-section-drawing-input" key="input-stylus">
      <header className="studio-section-head">
        <span className="studio-section-title">{t('settings.drawing.sectionInput')}</span>
        <span className="studio-scope-tag">{scopeLabel}</span>
      </header>
      <label className="check-row">
        <input
          type="checkbox"
          data-testid="settings-pressure-size"
          checked={prefs.pressureSizeEnabled ?? true}
          onChange={(e) => onUpdatePrefs({ pressureSizeEnabled: e.target.checked })}
        />
        {t('settings.drawing.pressureSize')}
      </label>
      <div className="settings-field-block">
        <label className="check-row">
          <input
            type="checkbox"
            data-testid="settings-pressure-dither"
            checked={prefs.pressureDitherEnabled ?? false}
            onChange={(e) => onUpdatePrefs({ pressureDitherEnabled: e.target.checked })}
          />
          {t('settings.drawing.pressureDither')}
        </label>
        <p className="settings-desc">{t('settings.desc.pressureDither')}</p>
      </div>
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
        <div className="select-row">
          <span>
            {t('settings.drawing.curveCustomGamma', {
              gamma: (prefs.pressureCurveGamma ?? 1).toFixed(2),
            })}
          </span>
          <div className="slider-num-pair">
            <input
              type="range"
              data-testid="settings-pressure-gamma"
              min={0.3}
              max={3.0}
              step={0.05}
              value={prefs.pressureCurveGamma ?? 1}
              onChange={(e) => onUpdatePrefs({ pressureCurveGamma: Number(e.target.value) || 1 })}
            />
            <NumericInput
              min={0.3}
              max={3.0}
              integer={false}
              step={0.05}
              defaultValue={1}
              data-testid="settings-pressure-gamma-num"
              aria-label={t('settings.drawing.curveCustom')}
              value={Number((prefs.pressureCurveGamma ?? 1).toFixed(2))}
              onCommit={(val) => onUpdatePrefs({ pressureCurveGamma: val })}
            />
          </div>
        </div>
      ) : null}
      <label className="select-row">
        <span>{t('pro.input.stylusBarrelPrimaryLabel')}</span>
        <select
          data-testid="settings-stylus-barrel-primary"
          aria-label={t('pro.input.stylusBarrelPrimaryLabel')}
          value={prefs.stylusBarrelPrimaryAction ?? 'quick-menu'}
          onChange={(e) =>
            onUpdatePrefs({
              stylusBarrelPrimaryAction: e.target.value as StylusBarrelPrimaryAction,
            })
          }
        >
          <option value="quick-menu">{t('pro.input.quickMenu')}</option>
          <option value="eyedropper">{t('pro.input.eyedropper')}</option>
          <option value="eraser">{t('pro.input.eraser')}</option>
          <option value="pan">{t('pro.input.pan')}</option>
          <option value="undo">{t('pro.input.undo')}</option>
          <option value="none">{t('pro.input.none')}</option>
        </select>
      </label>
      <label className="select-row">
        <span>{t('pro.input.stylusBarrelSecondaryLabel')}</span>
        <select
          data-testid="settings-stylus-barrel-secondary"
          aria-label={t('pro.input.stylusBarrelSecondaryLabel')}
          value={prefs.stylusBarrelSecondaryAction ?? 'double-tap-pref'}
          onChange={(e) =>
            onUpdatePrefs({
              stylusBarrelSecondaryAction: e.target.value as StylusBarrelSecondaryAction,
            })
          }
        >
          <option value="double-tap-pref">{t('pro.input.doubleTapPref')}</option>
          <option value="eyedropper">{t('pro.input.eyedropper')}</option>
          <option value="eraser">{t('pro.input.eraser')}</option>
          <option value="pan">{t('pro.input.pan')}</option>
          <option value="undo">{t('pro.input.undo')}</option>
          <option value="none">{t('pro.input.none')}</option>
        </select>
      </label>
      <p className="panel-note">{t('settings.extra.drawingShortcutsNote')}</p>
    </section>
  )

  const renderJoystickSlotsSection = (scopeLabel: string) => (
    <section className="studio-section" data-testid="settings-section-joystick" key="input-joystick">
      <header className="studio-section-head">
        <span className="studio-section-title">{t('settings.features.handyJoystick')}</span>
        <span className="studio-scope-tag">{scopeLabel}</span>
      </header>
      <div className="joystick-slot-config" data-testid="joystick-slot-config">
        <p className="panel-note">
          {t('settings.extra.joystickSlotsNote', { count: JOYSTICK_SLOT_COUNT })}
        </p>
        {normalizeJoystickSlots(prefs.joystickSlots).map((slot, index) => {
          const resetAfter = normalizeJoystickResetAfter(prefs.joystickResetAfter)[index] === true
          return (
            <div className="joystick-slot-row" key={`joystick-slot-${index}`}>
              <label className="select-row">
                <span>
                  {t('settings.features.slot')} {index + 1}
                </span>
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
    </section>
  )

  const renderShortcutsSection = (scopeLabel: string) => {
    const resolvedMap = resolveKeyboardShortcuts(prefs.keyboardShortcuts)
    const customizedCount = SHORTCUT_DESCRIPTORS.filter(
      (desc) => resolvedMap[desc.id] !== desc.defaultBinding,
    ).length
    const sectionHeaderMatches =
      isSearching &&
      containsAny(normalizedGlobalQuery, [
        t('settings.cat.shortcuts'),
        t('settings.keyboard.note'),
        t('settings.keyboard.defaults'),
        t('settings.keyboard.reset'),
      ])
    const localQuery = shortcutQuery.trim().toLowerCase()
    const effectiveFilter =
      localQuery !== ''
        ? localQuery
        : isSearching && !sectionHeaderMatches
          ? normalizedGlobalQuery
          : ''

    const detectedProfile = detectShortcutProfile(prefs.keyboardShortcuts)
    const activeProfileValue: ShortcutProfileId =
      prefs.shortcutProfile && prefs.shortcutProfile === detectedProfile
        ? prefs.shortcutProfile
        : detectedProfile

    return (
      <section className="studio-section" data-testid="settings-keyboard-panel" key="shortcuts-panel">
        {isSearching ? (
          <header className="studio-section-head">
            <span className="studio-section-title">{t('settings.cat.shortcuts')}</span>
            <span className="studio-scope-tag">{scopeLabel}</span>
          </header>
        ) : null}
        <div className="shortcuts-profile-bar">
          <label className="select-row">
            <span>{t('pro.shortcuts.profileLabel')}</span>
            <select
              data-testid="shortcut-profile-select"
              aria-label={t('pro.shortcuts.profileLabel')}
              value={activeProfileValue}
              onChange={(e) => {
                const chosen = e.target.value as ShortcutProfileId
                if (chosen === 'custom') return
                const overrides = getShortcutProfileOverrides(chosen)
                setCapturingActionId(null)
                setLastClearedConflict(null)
                onUpdatePrefs({
                  keyboardShortcuts: overrides,
                  shortcutProfile: chosen,
                })
              }}
            >
              <option value="pxlb-default">{t('pro.shortcuts.profileDefault')}</option>
              <option value="aseprite">{t('pro.shortcuts.profileAseprite')}</option>
              <option value="photoshop">{t('pro.shortcuts.profilePhotoshop')}</option>
              <option value="custom" disabled={activeProfileValue !== 'custom'}>
                {t('pro.shortcuts.profileCustom')}
              </option>
            </select>
          </label>
          <div className="shortcuts-profile-io">
            <button
              type="button"
              className="mini-button"
              data-testid="shortcuts-export-btn"
              onClick={() => {
                downloadBlob(
                  new Blob([exportShortcutsJson(prefs.keyboardShortcuts ?? {})], {
                    type: 'application/json',
                  }),
                  'pxlb-shortcuts.json',
                )
              }}
            >
              {t('pro.shortcuts.exportJson')}
            </button>
            <button
              type="button"
              className="mini-button"
              data-testid="shortcuts-import-btn"
              onClick={() => importShortcutsInputRef.current?.click()}
            >
              {t('pro.shortcuts.importJson')}
            </button>
            <input
              ref={importShortcutsInputRef}
              className="hidden-input"
              type="file"
              accept=".json,application/json"
              data-testid="shortcuts-import-input"
              onChange={(e) => {
                const file = e.target.files?.[0]
                e.target.value = ''
                if (!file) return
                void file.text().then((raw) => {
                  const imported = importShortcutsJson(raw)
                  if (imported !== null) {
                    setCapturingActionId(null)
                    setLastClearedConflict(null)
                    onUpdatePrefs({
                      keyboardShortcuts: imported,
                      shortcutProfile: detectShortcutProfile(imported),
                    })
                    onNotify?.(
                      t('pro.shortcuts.importedCount', {
                        count: Object.keys(imported).length,
                      }),
                    )
                  }
                })
              }}
            />
          </div>
        </div>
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
          {customizedCount > 0 ? (
            <span className="shortcuts-custom-count" data-testid="shortcuts-custom-count">
              {t('shortcuts.customizedCount', { count: customizedCount })}
            </span>
          ) : null}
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
              setLastClearedConflict(null)
              onUpdatePrefs({ keyboardShortcuts: {}, shortcutProfile: 'pxlb-default' })
              onNotify?.(t('settings.extra.shortcutsResetToast'))
            }}
          >
            {t('settings.keyboard.reset')}
          </button>
        </div>
        <p className="panel-note">{t('settings.keyboard.note')}</p>
        {(() => {
          const renderedCategories = SHORTCUT_CATEGORY_ORDER.map((scCat) => {
            const items = SHORTCUT_DESCRIPTORS.filter((desc) => {
              if (desc.category !== scCat) return false
              if (effectiveFilter === '') return true
              const display = formatShortcutForDisplay(resolvedMap[desc.id]).toLowerCase()
              const defaultDisplay = formatShortcutForDisplay(desc.defaultBinding).toLowerCase()
              return (
                desc.label.toLowerCase().includes(effectiveFilter) ||
                SHORTCUT_CATEGORY_LABELS[scCat].toLowerCase().includes(effectiveFilter) ||
                display.includes(effectiveFilter) ||
                defaultDisplay.includes(effectiveFilter) ||
                resolvedMap[desc.id].toLowerCase().includes(effectiveFilter) ||
                desc.defaultBinding.toLowerCase().includes(effectiveFilter)
              )
            })
            if (items.length === 0) return null
            return (
              <div key={scCat} className="shortcuts-category">
                <div className="shortcuts-category-title">{SHORTCUT_CATEGORY_LABELS[scCat]}</div>
                {items.map((desc) => {
                  const binding = resolvedMap[desc.id]
                  const isCapturing = capturingActionId === desc.id
                  const isCustomized = binding !== desc.defaultBinding
                  const defaultDisplay = formatShortcutForDisplay(desc.defaultBinding)
                  const structuralConflict = isCustomized
                    ? findStructuralShortcutConflict(binding, desc.id)
                    : null
                  const clearedConflictForRow =
                    lastClearedConflict?.actionId === desc.id ? lastClearedConflict : null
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
                        {structuralConflict !== null ? (
                          <div className="shortcut-conflict-actions">
                            <span
                              className="shortcut-conflict-hint"
                              data-testid={`shortcut-conflict-${desc.id}`}
                            >
                              {t('shortcuts.conflict.structural', {
                                combo: structuralConflict.combo,
                                label: structuralConflict.label,
                              })}
                            </span>
                            <button
                              type="button"
                              className="mini-button"
                              data-testid={`shortcut-structural-revert-${desc.id}`}
                              onClick={() => {
                                const { nextMap } = assignShortcutBinding(
                                  resolvedMap,
                                  desc.id,
                                  desc.defaultBinding,
                                )
                                const overrides = extractShortcutOverrides(nextMap)
                                onUpdatePrefs({
                                  keyboardShortcuts: overrides,
                                  shortcutProfile: detectShortcutProfile(overrides),
                                })
                              }}
                            >
                              {t('pro.shortcuts.revertConflict')}
                            </button>
                          </div>
                        ) : null}
                        {clearedConflictForRow !== null ? (
                          <div
                            className="shortcut-conflict-actions"
                            data-testid={`shortcut-cleared-conflict-${desc.id}`}
                          >
                            <span className="shortcut-conflict-hint">
                              {t('pro.shortcuts.clearedConflict', {
                                label:
                                  SHORTCUT_DESCRIPTORS.find(
                                    (d) => d.id === clearedConflictForRow.clearedActionId,
                                  )?.label ?? clearedConflictForRow.clearedActionId,
                              })}
                            </span>
                            <button
                              type="button"
                              className="mini-button"
                              data-testid={`shortcut-conflict-swap-${desc.id}`}
                              onClick={() => {
                                const restoredPrev: KeyboardShortcutMap = {
                                  ...resolvedMap,
                                  [desc.id]: clearedConflictForRow.prevBinding,
                                  [clearedConflictForRow.clearedActionId]:
                                    clearedConflictForRow.newBinding,
                                }
                                const swapped = swapShortcutBindings(
                                  restoredPrev,
                                  desc.id,
                                  clearedConflictForRow.clearedActionId,
                                )
                                const overrides = extractShortcutOverrides(swapped)
                                onUpdatePrefs({
                                  keyboardShortcuts: overrides,
                                  shortcutProfile: detectShortcutProfile(overrides),
                                })
                                setLastClearedConflict(null)
                              }}
                            >
                              {t('pro.shortcuts.swapConflict')}
                            </button>
                            <button
                              type="button"
                              className="mini-button"
                              data-testid={`shortcut-conflict-keep-${desc.id}`}
                              onClick={() => setLastClearedConflict(null)}
                            >
                              {t('pro.shortcuts.keepBinding')}
                            </button>
                            <button
                              type="button"
                              className="mini-button"
                              data-testid={`shortcut-conflict-revert-${desc.id}`}
                              onClick={() => {
                                const reverted: KeyboardShortcutMap = {
                                  ...resolvedMap,
                                  [desc.id]: clearedConflictForRow.prevBinding,
                                  [clearedConflictForRow.clearedActionId]:
                                    clearedConflictForRow.newBinding,
                                }
                                const overrides = extractShortcutOverrides(reverted)
                                onUpdatePrefs({
                                  keyboardShortcuts: overrides,
                                  shortcutProfile: detectShortcutProfile(overrides),
                                })
                                setLastClearedConflict(null)
                              }}
                            >
                              {t('pro.shortcuts.revertConflict')}
                            </button>
                          </div>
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
                              setLastClearedConflict(null)
                              const { nextMap, clearedActionId } = assignShortcutBinding(
                                resolvedMap,
                                desc.id,
                                desc.defaultBinding,
                              )
                              const overrides = extractShortcutOverrides(nextMap)
                              onUpdatePrefs({
                                keyboardShortcuts: overrides,
                                shortcutProfile: detectShortcutProfile(overrides),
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
                            setLastClearedConflict(null)
                            const { nextMap } = assignShortcutBinding(resolvedMap, desc.id, '')
                            const overrides = extractShortcutOverrides(nextMap)
                            onUpdatePrefs({
                              keyboardShortcuts: overrides,
                              shortcutProfile: detectShortcutProfile(overrides),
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
                {t('shortcutsModal.noMatch', {
                  query: shortcutQuery.trim() || trimmedGlobalQuery,
                })}
              </p>
            )
          }
          return renderedCategories
        })()}
      </section>
    )
  }

  const renderCloudSyncSection = (scopeLabel: string) => (
    <section
      className="studio-section"
      data-testid="settings-section-cloud-sync"
      key="storage-cloud"
    >
      <header className="studio-section-head">
        <span className="studio-section-title">{t('settings.section.cloudSync')}</span>
        <span className="studio-scope-tag">{scopeLabel}</span>
      </header>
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

              const parsedReason = parseDriveConnectionReason(driveConnectionReason)
              const inlineConnectError =
                parsedReason.kind === 'unauthorized-domain'
                  ? t('storage.drive.status.unauthorizedDomain', { domain: parsedReason.domain })
                  : parsedReason.kind === 'popup-blocked'
                    ? t('storage.drive.status.popupBlockedRefresh')
                    : parsedReason.kind === 'auth-config'
                      ? t('storage.drive.status.authConfigError')
                      : parsedReason.kind === 'network'
                        ? t('storage.drive.status.temporarilyUnavailable')
                        : parsedReason.kind === 'sign-in-error'
                          ? t('storage.drive.status.signInError', { detail: parsedReason.detail })
                          : parsedReason.kind === 'popup-cancelled'
                            ? t('msg.driveSignInFailed')
                            : null

              if (effectiveState === 'not-connected') {
                return (
                  <>
                    <p className="panel-note">{t('storage.drive.needsSignIn')}</p>
                    {inlineConnectError !== null ? (
                      <p
                        className="panel-note drive-connect-error"
                        role="alert"
                        data-testid="settings-drive-error"
                      >
                        {inlineConnectError}
                      </p>
                    ) : null}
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
                  inlineConnectError !== null &&
                  (parsedReason.kind === 'unauthorized-domain' ||
                    parsedReason.kind === 'auth-config' ||
                    parsedReason.kind === 'sign-in-error')
                    ? inlineConnectError
                    : effectiveState === 'permission-required'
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
        <div className="scope-row">
          <span>{t('pwa.offlineSectionTitle')}</span>
          <PWAInstallButton testId="settings-pwa-install" showInstalledLabel />
        </div>
        <p className="panel-note">{t('pwa.offlineReadyNote')}</p>
      </div>
    </section>
  )

  const renderBackupsSection = (scopeLabel: string) => (
    <section className="studio-section" data-testid="settings-section-backups" key="storage-backups">
      <header className="studio-section-head">
        <span className="studio-section-title">{t('settings.section.backups')}</span>
        <span className="studio-scope-tag">{scopeLabel}</span>
      </header>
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
              value="device"
              onChange={() => onUpdatePrefs({ backupDestination: 'device' })}
            >
              <option value="device">{t('settings.backup.device')}</option>
            </select>
          </label>
        </div>
      ) : null}
    </section>
  )

  const renderTimelapseSection = (scopeLabel: string) => (
    <section
      className="studio-section"
      data-testid="settings-section-timelapse"
      key="storage-timelapse"
    >
      <header className="studio-section-head">
        <span className="studio-section-title">{t('settings.section.timelapse')}</span>
        <span className="studio-scope-tag">{scopeLabel}</span>
      </header>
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
    </section>
  )

  const sections: readonly SearchableSectionDescriptor[] = [
    {
      id: 'appearance-theme',
      category: 'appearance',
      matches: (q) =>
        containsAny(q, [
          t('settings.cat.appearance'),
          t('settings.language'),
          t('settings.language.note'),
          t('settings.theme'),
          t('settings.theme.dark'),
          t('settings.theme.classic'),
          t('settings.theme.citrus'),
          t('settings.theme.custom'),
          t('settings.theme.colorNote'),
          t('settings.communityThemes'),
          t('settings.communityThemes.contributeToggle'),
          t('settings.communityThemes.contributeChannelsTitle'),
          t('settings.communityThemes.contributeDownloadZip'),
          t('settings.communityThemes.contributeLinkCommunity'),
          t('settings.communityThemes.contributeLinkEmail'),
          t('settings.communityThemes.contributeLinkSpec'),
          'contribute',
          'pxlb community',
        ]),
      render: renderLanguageAndThemeSection,
    },
    {
      id: 'appearance-assets',
      category: 'appearance',
      matches: (q) =>
        containsAny(q, [
          t('settings.cat.appearance'),
          t('settings.section.customAssets'),
          t('settings.iconPack'),
          t('settings.iconPack.importFiles'),
          t('settings.iconPack.importZip'),
          t('settings.uiFont'),
          t('settings.uiFont.importFile'),
        ]),
      render: renderCustomAssetsSection,
    },
    {
      id: 'appearance-comfort',
      category: 'appearance',
      matches: (q) =>
        containsAny(q, [
          t('settings.cat.appearance'),
          t('settings.section.interfaceComfort'),
          t('settings.features.leftHanded'),
          t('settings.showToasts'),
          t('settings.indicesZero'),
          t('settings.desc.indicesZero'),
          t('settings.userGuide.title'),
          t('settings.userGuide.desc'),
          t('settings.userGuide.open'),
          t('settings.userGuide.shortcutsBtn'),
          t('settings.userGuide.topicShortcuts'),
          t('settings.userGuide.topicWorkflows3d'),
          'documentation',
          'user guide',
          'help',
        ]),
      render: renderInterfaceComfortSection,
    },
    {
      id: 'ws-layout',
      category: 'workspace',
      matches: (q) =>
        containsAny(q, [
          t('settings.cat.workspace'),
          t('panelManager.title'),
          t('settings.layerPanel'),
          t('settings.layerOnlyPanel'),
          t('settings.expandedWidthTimeline'),
          t('settings.features.layerFlash'),
          t('settings.desc.layerFlash'),
          t('bottomDock.sectionTitle'),
          t('bottomDock.alignment'),
          t('bottomDock.spacing'),
          t('settings.canvas.resetLayout'),
          t('pro.workspace.layoutsHeading'),
          t('pro.workspace.propertiesDockSide'),
          t('pro.workspace.propertiesDockWidth'),
          'properties',
          'workspace layout',
        ]),
      render: renderWorkspaceLayoutSection,
    },
    {
      id: 'ws-hud',
      category: 'workspace',
      matches: (q) =>
        containsAny(q, [
          t('settings.cat.workspace'),
          t('settings.section.hudChrome'),
          t('settings.showOpacity'),
          t('settings.showHistory'),
          t('settings.canvas.gridThreshold'),
          t('settings.desc.gridThreshold'),
          t('settings.anim.backwardFrames'),
          t('settings.anim.forwardFrames'),
          t('settings.anim.opacity'),
          t('settings.anim.backwardTint'),
          t('settings.anim.forwardTint'),
          t('settings.anim.loopWrap'),
          t('settings.desc.onionDefaults'),
          'onion skin',
        ]),
      render: renderHudAndViewAidsSection,
    },
    {
      id: 'input-tools',
      category: 'input',
      matches: (q) =>
        containsAny(q, [
          t('settings.cat.input'),
          t('settings.drawing.sectionTools'),
          t('settings.drawing.returnEyedropper'),
          t('settings.drawing.sliderQuickTool'),
          t('settings.drawing.quickShapeLine'),
          t('settings.desc.quickShapeLine'),
          t('settings.drawing.pasteOriginal'),
          t('settings.desc.pasteOriginal'),
          t('settings.drawing.clearClipboard'),
          t('settings.drawing.clipboardEmpty'),
          t('pro.input.overridesHeading'),
          t('pro.input.holdSpaceLabel'),
          t('pro.input.holdAltLabel'),
          t('pro.input.mouseMiddleLabel'),
          t('pro.input.mouseRightLabel'),
          t('pro.input.mouseWheelLabel'),
          'mouse wheel right click middle click space alt',
        ]),
      render: renderInputToolsSection,
    },
    {
      id: 'input-gestures',
      category: 'input',
      matches: (q) =>
        containsAny(q, [
          t('settings.cat.input'),
          t('settings.drawing.sectionGestures'),
          t('settings.canvas.quickPinchFit'),
          t('settings.canvas.rotation'),
          t('settings.drawing.threeFingerSlide'),
          t('settings.drawing.swipeFrames'),
          t('settings.drawing.longPressEyedropper'),
          t('settings.drawing.pencilSqueeze'),
          t('settings.drawing.pencilDoubleTap'),
        ]),
      render: renderInputGesturesSection,
    },
    {
      id: 'input-stylus',
      category: 'input',
      matches: (q) =>
        containsAny(q, [
          t('settings.cat.input'),
          t('settings.drawing.sectionInput'),
          t('settings.drawing.pressureSize'),
          t('settings.drawing.pressureDither'),
          t('settings.desc.pressureDither'),
          t('settings.drawing.pressureCurve'),
          t('pro.input.stylusBarrelPrimaryLabel'),
          t('pro.input.stylusBarrelSecondaryLabel'),
          'stylus barrel button',
        ]),
      render: renderInputPressureSection,
    },
    {
      id: 'input-joystick',
      category: 'input',
      matches: (q) =>
        containsAny(q, [
          t('settings.cat.input'),
          t('settings.features.handyJoystick'),
          t('settings.features.slot'),
          t('settings.features.resetAfter'),
          t('settings.features.resetJoystick'),
        ]),
      render: renderJoystickSlotsSection,
    },
    {
      id: 'shortcuts-panel',
      category: 'shortcuts',
      matches: (q) => {
        if (
          containsAny(q, [
            t('settings.cat.shortcuts'),
            t('settings.keyboard.note'),
            t('settings.keyboard.defaults'),
            t('settings.keyboard.reset'),
            t('pro.shortcuts.profileLabel'),
            t('pro.shortcuts.exportJson'),
            t('pro.shortcuts.importJson'),
            'aseprite photoshop profile',
          ])
        ) {
          return true
        }
        const resolvedMap = resolveKeyboardShortcuts(prefs.keyboardShortcuts)
        return SHORTCUT_DESCRIPTORS.some((desc) => {
          const display = formatShortcutForDisplay(resolvedMap[desc.id]).toLowerCase()
          const defDisplay = formatShortcutForDisplay(desc.defaultBinding).toLowerCase()
          return (
            desc.label.toLowerCase().includes(q) ||
            SHORTCUT_CATEGORY_LABELS[desc.category].toLowerCase().includes(q) ||
            display.includes(q) ||
            defDisplay.includes(q) ||
            resolvedMap[desc.id].toLowerCase().includes(q) ||
            desc.defaultBinding.toLowerCase().includes(q)
          )
        })
      },
      render: renderShortcutsSection,
    },
    {
      id: 'storage-cloud',
      category: 'storage',
      matches: (q) =>
        containsAny(q, [
          t('settings.cat.storage'),
          t('settings.section.cloudSync'),
          t('storage.location.label'),
          t('storage.location.device'),
          t('storage.location.drive'),
          t('settings.localStorage'),
          'google drive',
          'indexeddb',
        ]),
      render: renderCloudSyncSection,
    },
    {
      id: 'storage-backups',
      category: 'storage',
      matches: (q) =>
        containsAny(q, [
          t('settings.cat.storage'),
          t('settings.section.backups'),
          t('settings.autoSave'),
          t('settings.autoBackup'),
          t('settings.backup.interval'),
          t('settings.backup.versions'),
          t('settings.backup.storage'),
        ]),
      render: renderBackupsSection,
    },
    {
      id: 'storage-timelapse',
      category: 'storage',
      matches: (q) =>
        containsAny(q, [
          t('settings.cat.storage'),
          t('settings.section.timelapse'),
          t('settings.timelapseRecording'),
          t('settings.timelapseStorage'),
          t('settings.timelapseClear'),
        ]),
      render: renderTimelapseSection,
    },
  ]

  const matchedSearchSections = isSearching
    ? sections.filter((s) => s.matches(normalizedGlobalQuery))
    : []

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

      <div className="settings-search-bar">
        <input
          type="search"
          className="settings-search-input"
          data-testid="settings-search"
          aria-label={t('settings.searchPlaceholder')}
          placeholder={t('settings.searchPlaceholder')}
          value={globalQuery}
          onChange={(e) => setGlobalQuery(e.target.value)}
        />
        {globalQuery !== '' ? (
          <button
            type="button"
            className="mini-button"
            data-testid="settings-search-clear"
            aria-label={t('settings.searchClear')}
            title={t('settings.searchClear')}
            onClick={() => setGlobalQuery('')}
          >
            <Icon name="close" />
          </button>
        ) : null}
      </div>

      {!isSearching ? (
        <div
          className="settings-tabs"
          role="tablist"
          aria-label={t('settings.dialog')}
          onKeyDown={(event) =>
            handleTablistKeyDown(event, SETTINGS_CATEGORIES, category, setCategory)
          }
        >
          {SETTINGS_CATEGORIES.map((id) => (
            <button
              key={id}
              type="button"
              role="tab"
              data-testid={`settings-tab-${id}`}
              aria-selected={category === id}
              tabIndex={category === id ? 0 : -1}
              className={`settings-tab ${category === id ? 'active' : ''}`}
              onClick={() => setCategory(id)}
            >
              {t(CATEGORY_MESSAGE_IDS[id])}
            </button>
          ))}
        </div>
      ) : null}

      <div className="settings-body">
        {isSearching ? (
          matchedSearchSections.length === 0 ? (
            <p className="studio-empty-state" data-testid="settings-search-empty">
              {t('settings.searchNoMatch', { query: trimmedGlobalQuery })}
            </p>
          ) : (
            <div className="settings-group" data-testid="settings-search-results">
              <div className="settings-search-results-head">
                {t('settings.searchResultsTitle', { count: matchedSearchSections.length })}
              </div>
              {matchedSearchSections.map((sec) =>
                sec.render(t(CATEGORY_MESSAGE_IDS[sec.category])),
              )}
            </div>
          )
        ) : (
          <div className="settings-group">
            {sections
              .filter((s) => s.category === category)
              .map((sec) => sec.render(t(CATEGORY_MESSAGE_IDS[sec.category])))}
          </div>
        )}
      </div>
    </div>,
    getStudioPortalTarget(),
  )
}
