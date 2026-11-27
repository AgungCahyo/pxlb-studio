import { useState } from 'react'
import { Icon } from '../icons'
import type { OnionSkinConfig } from '../model'

export type StudioTheme = 'retro-dark' | 'pixquare-classic' | 'dark-citrus'

export type SettingsTab = 'general' | 'canvas' | 'drawing' | 'animation' | 'features'

export interface WorkspacePreferences {
  readonly theme: StudioTheme
  readonly leftHanded: boolean
  readonly autoSave: boolean
  readonly showToasts: boolean
  readonly showOpacity: boolean
  readonly showHistoryButtons: boolean
  readonly showPixelGrid: boolean
  readonly gridThreshold: number
  readonly tiledMode: boolean
  readonly pixelPerfect: boolean
  readonly returnAfterEyedropper: boolean
  readonly onionSkin: OnionSkinConfig
}

interface SettingsModalProps {
  readonly open: boolean
  readonly prefs: WorkspacePreferences
  readonly modules: {
    readonly gestureOpen: boolean
    readonly paletteOpen: boolean
    readonly layersOpen: boolean
    readonly previewOpen: boolean
    readonly symmetryOpen: boolean
    readonly referenceOpen: boolean
    readonly contextOpen: boolean
  }
  readonly onUpdatePrefs: (patch: Partial<WorkspacePreferences>) => void
  readonly onToggleModule: (key: keyof SettingsModalProps['modules'], value: boolean) => void
  readonly onFlipCanvas: (direction: 'horizontal' | 'vertical') => void
  readonly onResetLayout: () => void
  readonly onClose: () => void
}

export function SettingsModal({
  open,
  prefs,
  modules,
  onUpdatePrefs,
  onToggleModule,
  onFlipCanvas,
  onResetLayout,
  onClose,
}: SettingsModalProps) {
  const [tab, setTab] = useState<SettingsTab>('features')

  if (!open) return null

  return (
    <div
      className="settings-popover pixquare-settings"
      role="dialog"
      aria-label="Workspace settings"
      data-testid="settings-dialog"
      onPointerDown={(event) => event.stopPropagation()}
    >
      <header className="dock-head">
        <span>Settings</span>
        <button
          type="button"
          className="mini-button"
          aria-label="Close settings"
          onClick={onClose}
        >
          <Icon name="chevron" />
        </button>
      </header>

      <div className="settings-tabs" role="tablist">
        {(
          [
            ['general', 'General'],
            ['canvas', 'Canvas'],
            ['drawing', 'Drawing'],
            ['animation', 'Animation'],
            ['features', 'Features'],
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            role="tab"
            aria-selected={tab === id}
            className={`settings-tab ${tab === id ? 'active' : ''}`}
            onClick={() => setTab(id)}
          >
            {label}
          </button>
        ))}
      </div>

      <div className="settings-body">
        {tab === 'general' ? (
          <div className="settings-group">
            <label className="select-row">
              <span>Theme</span>
              <select
                aria-label="Studio theme"
                value={prefs.theme}
                onChange={(e) =>
                  onUpdatePrefs({ theme: e.target.value as StudioTheme })
                }
              >
                <option value="retro-dark">Pixquare Dark</option>
                <option value="pixquare-classic">Pixquare Classic Gray</option>
                <option value="dark-citrus">Dark Citrus</option>
              </select>
            </label>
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
          </div>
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
              <input
                type="number"
                min={2}
                max={16}
                value={prefs.gridThreshold}
                onChange={(e) =>
                  onUpdatePrefs({ gridThreshold: Math.max(2, Math.min(16, Number(e.target.value) || 6)) })
                }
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
            <div className="settings-inline-actions">
              <button type="button" onClick={() => onFlipCanvas('horizontal')}>
                <Icon name="flip-h" /> Flip H
              </button>
              <button type="button" onClick={() => onFlipCanvas('vertical')}>
                <Icon name="flip-v" /> Flip V
              </button>
            </div>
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
            <p className="panel-note">
              Shortcuts: B Brush · E Eraser · L Line · R Shape · S Select · G Fill · I Eyedropper · M Move · H Hand · [ ] Size · Ctrl+Z/Y Undo/Redo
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
              <input
                type="number"
                min={0}
                max={4}
                value={prefs.onionSkin.backward}
                onChange={(e) =>
                  onUpdatePrefs({
                    onionSkin: {
                      ...prefs.onionSkin,
                      backward: Math.max(0, Math.min(4, Number(e.target.value) || 0)),
                    },
                  })
                }
              />
            </label>
            <label className="select-row">
              <span>Forward frames</span>
              <input
                type="number"
                min={0}
                max={4}
                value={prefs.onionSkin.forward}
                onChange={(e) =>
                  onUpdatePrefs({
                    onionSkin: {
                      ...prefs.onionSkin,
                      forward: Math.max(0, Math.min(4, Number(e.target.value) || 0)),
                    },
                  })
                }
              />
            </label>
            <label className="select-row">
              <span>Onion opacity (%)</span>
              <input
                type="number"
                min={10}
                max={80}
                value={prefs.onionSkin.opacity}
                onChange={(e) =>
                  onUpdatePrefs({
                    onionSkin: {
                      ...prefs.onionSkin,
                      opacity: Math.max(10, Math.min(80, Number(e.target.value) || 35)),
                    },
                  })
                }
              />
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
          </div>
        ) : null}
      </div>
    </div>
  )
}
