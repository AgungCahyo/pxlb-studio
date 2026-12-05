import { useState } from 'react'
import { Icon } from '../icons'
import { useStudioText } from '../localeContext'
import { StudioModal } from './StudioModal'
import {
  SHORTCUT_CATEGORY_LABELS,
  SHORTCUT_CATEGORY_ORDER,
  SHORTCUT_DESCRIPTORS,
  STRUCTURAL_SHORTCUTS,
  extractShortcutOverrides,
  formatShortcutForDisplay,
  resolveKeyboardShortcuts,
  type ShortcutActionId,
} from '../config/keyboardShortcuts'

interface KeyboardShortcutsModalProps {
  readonly open: boolean
  readonly keyboardShortcuts?: Partial<Record<ShortcutActionId, string>> | undefined
  readonly onResetAll: () => void
  readonly onOpenSettingsKeyboard: () => void
  readonly onOpenUserGuide?: () => void
  readonly onClose: () => void
}

export function KeyboardShortcutsModal({
  open,
  keyboardShortcuts,
  onResetAll,
  onOpenSettingsKeyboard,
  onOpenUserGuide,
  onClose,
}: KeyboardShortcutsModalProps) {
  const t = useStudioText()
  const [query, setQuery] = useState('')

  if (!open) return null

  const resolvedMap = resolveKeyboardShortcuts(keyboardShortcuts)
  const overrideCount = Object.keys(extractShortcutOverrides(resolvedMap)).length
  const normalizedQuery = query.trim().toLowerCase()

  const filteredStructural = STRUCTURAL_SHORTCUTS.filter((item) => {
    if (normalizedQuery === '') return true
    return (
      item.label.toLowerCase().includes(normalizedQuery) ||
      item.keys.toLowerCase().includes(normalizedQuery) ||
      item.scope.toLowerCase().includes(normalizedQuery)
    )
  })

  return (
    <StudioModal
      open={open}
      onClose={onClose}
      backdropClassName="modal-backdrop"
      backdropTestId="shortcuts-reference-modal"
      role="dialog"
      ariaLabel={t('shortcutsModal.extra.aria')}
    >
      <div
        className="shortcuts-ref-card bevel-panel"
        onClick={(e) => e.stopPropagation()}
        onPointerDown={(e) => e.stopPropagation()}
      >
        <header className="shortcuts-ref-header">
          <div>
            <h3>{t('shortcutsModal.extra.title')}</h3>
            <p className="shortcuts-ref-subtitle">
              {t('shortcutsModal.extra.subtitle', {
                customCount: SHORTCUT_DESCRIPTORS.length,
                fixedCount: STRUCTURAL_SHORTCUTS.length,
              })}
              {overrideCount > 0
                ? t('shortcutsModal.extra.customizedSuffix', { count: overrideCount })
                : t('shortcutsModal.extra.allDefaultsSuffix')}
            </p>
          </div>
          <button
            type="button"
            className="mini-button"
            data-testid="shortcuts-ref-close"
            aria-label={t('shortcutsModal.close')}
            onClick={onClose}
          >
            <Icon name="close" />
          </button>
        </header>

        <div className="shortcuts-ref-toolbar">
          <input
            type="search"
            className="shortcuts-search"
            data-testid="shortcuts-ref-search"
            aria-label={t('shortcutsModal.extra.filterAria')}
            placeholder={t('shortcutsModal.extra.filterPlaceholder')}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
          <button
            type="button"
            className="button"
            data-testid="shortcuts-ref-customize"
            onClick={onOpenSettingsKeyboard}
          >
            {t('shortcutsModal.customize')}
          </button>
          {onOpenUserGuide !== undefined ? (
            <button
              type="button"
              className="button"
              data-testid="shortcuts-ref-user-guide"
              onClick={onOpenUserGuide}
            >
              {t('settings.userGuide.title')}
            </button>
          ) : null}
          <button
            type="button"
            className="button"
            data-testid="shortcuts-ref-reset"
            disabled={overrideCount === 0}
            onClick={onResetAll}
          >
            {t('shortcutsModal.resetDefaults')}
          </button>
        </div>

        <div className="shortcuts-ref-body">
          {SHORTCUT_CATEGORY_ORDER.map((category) => {
            const categoryLabel = SHORTCUT_CATEGORY_LABELS[category]
            const items = SHORTCUT_DESCRIPTORS.filter((desc) => {
              if (desc.category !== category) return false
              if (normalizedQuery === '') return true
              const activeDisplay = formatShortcutForDisplay(resolvedMap[desc.id]).toLowerCase()
              const defaultDisplay = formatShortcutForDisplay(desc.defaultBinding).toLowerCase()
              return (
                desc.label.toLowerCase().includes(normalizedQuery) ||
                categoryLabel.toLowerCase().includes(normalizedQuery) ||
                activeDisplay.includes(normalizedQuery) ||
                defaultDisplay.includes(normalizedQuery) ||
                resolvedMap[desc.id].toLowerCase().includes(normalizedQuery) ||
                desc.defaultBinding.toLowerCase().includes(normalizedQuery)
              )
            })
            if (items.length === 0) return null
            return (
              <section
                key={category}
                className="shortcuts-ref-section"
                data-testid={`shortcuts-ref-cat-${category}`}
              >
                <div className="shortcuts-ref-cat-header">
                  <span>{categoryLabel}</span>
                  <span className="shortcuts-ref-cols-head">
                    <span>{t('shortcutsModal.active')}</span>
                    <span>{t('shortcutsModal.default')}</span>
                  </span>
                </div>
                {items.map((desc) => {
                  const activeBinding = resolvedMap[desc.id]
                  const customized = activeBinding !== desc.defaultBinding
                  return (
                    <div
                      key={desc.id}
                      className={`shortcuts-ref-row ${customized ? 'is-customized' : ''}`}
                      data-testid={`shortcut-ref-row-${desc.id}`}
                    >
                      <span className="shortcuts-ref-action">
                        {desc.label}
                        {customized ? (
                          <span className="shortcuts-ref-badge">{t('shortcutsModal.modified')}</span>
                        ) : null}
                      </span>
                      <span className="shortcuts-ref-keys">
                        <kbd
                          className={`shortcut-keycap compact ${activeBinding === '' ? 'unassigned' : ''}`}
                          data-testid={`shortcut-ref-active-${desc.id}`}
                        >
                          {formatShortcutForDisplay(activeBinding)}
                        </kbd>
                        <kbd
                          className="shortcut-keycap compact default-cap"
                          data-testid={`shortcut-ref-default-${desc.id}`}
                        >
                          {formatShortcutForDisplay(desc.defaultBinding)}
                        </kbd>
                      </span>
                    </div>
                  )
                })}
              </section>
            )
          })}

          {filteredStructural.length > 0 ? (
            <section
              className="shortcuts-ref-section"
              data-testid="shortcuts-ref-structural"
            >
              <div className="shortcuts-ref-cat-header">
                <span>{t('shortcutsModal.fixedHeading')}</span>
                <span className="shortcuts-ref-cols-head">
                  <span>{t('shortcutsModal.extra.colScope')}</span>
                  <span>{t('shortcutsModal.extra.colBinding')}</span>
                </span>
              </div>
              {filteredStructural.map((item) => (
                <div
                  key={item.id}
                  className="shortcuts-ref-row"
                  data-testid={`shortcut-ref-row-${item.id}`}
                >
                  <span className="shortcuts-ref-action">{item.label}</span>
                  <span className="shortcuts-ref-keys">
                    <span className="shortcuts-ref-scope">{item.scope}</span>
                    <kbd className="shortcut-keycap compact default-cap">{item.keys}</kbd>
                  </span>
                </div>
              ))}
            </section>
          ) : null}
        </div>
      </div>
    </StudioModal>
  )
}
