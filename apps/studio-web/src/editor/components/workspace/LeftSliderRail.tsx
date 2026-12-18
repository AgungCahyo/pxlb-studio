import type { MutableRefObject } from 'react'
import { TOOL_ICON_MAP } from '../../config/workspaceDefaults'
import { canRedo, canUndo, type EditorHistory, type HistoryEditContext } from '../../history'
import { Icon } from '../../icons'
import type { MessageId } from '../../locale'
import { useStudioText } from '../../localeContext'
import type { ToolId } from '../../model'
import type { WorkspacePreferences } from '../SettingsModal'

const TOOL_LABEL_KEYS: Record<ToolId, MessageId> = {
  move: 'tool.move',
  brush: 'tool.brush',
  eraser: 'tool.eraser',
  line: 'tool.line',
  rect: 'tool.shape',
  selection: 'tool.selection',
  fill: 'tool.fill',
  eyedropper: 'tool.eyedropper',
  liquify: 'tool.liquify',
  pan: 'tool.hand',
  'light-brush': 'tool.lightBrush',
  'light-beam': 'tool.lightBeam',
  'light-streak': 'tool.lightStreak',
  'light-trail': 'tool.lightTrail',
  'neon-pen': 'tool.neonPen',
}

export interface SliderQuickState {
  readonly prevTool: ToolId
  readonly quickTool: ToolId
  readonly timer: number | null
  held: boolean
}

export interface LeftSliderRailProps {
  readonly tool: ToolId
  readonly toolRef: MutableRefObject<ToolId>
  readonly prefs: WorkspacePreferences
  readonly history: EditorHistory
  readonly historyContext?: HistoryEditContext | undefined
  readonly sliderQuickRef: MutableRefObject<SliderQuickState | null>
  readonly shapeDragActive?: boolean
  readonly shapeModifier?: 'none' | 'move' | 'rotate'
  readonly onSetShapeModifier?: (mod: 'none' | 'move' | 'rotate') => void
  readonly onSelectTool: (tool: ToolId) => void
  readonly onRestoreQuickTool: (prevTool: ToolId, silent?: boolean) => void
  readonly onUndo: () => void
  readonly onRedo: () => void
}

export function LeftSliderRail({
  tool,
  toolRef,
  prefs,
  history,
  historyContext = '2d',
  sliderQuickRef,
  shapeDragActive = false,
  shapeModifier = 'none',
  onSetShapeModifier,
  onSelectTool,
  onRestoreQuickTool,
  onUndo,
  onRedo,
}: LeftSliderRailProps) {
  const t = useStudioText()
  const quickToolLabel = t(TOOL_LABEL_KEYS[prefs.sliderQuickTool])

  return (
    <aside
      className="slider-rail"
      aria-label={t('rail.controlsAria')}
      data-testid="slider-rail"
    >
      <button
        type="button"
        className={`quick-eyedropper ${tool === prefs.sliderQuickTool ? 'active' : ''}`}
        data-testid="quick-eyedropper"
        aria-pressed={tool === prefs.sliderQuickTool}
        aria-label={t('rail.quickToolAria', { tool: quickToolLabel })}
        title={t('rail.quickToolTitle', { tool: quickToolLabel })}
        onPointerDown={(event) => {
          const prevTool = toolRef.current
          const quickTool = prefs.sliderQuickTool
          const timer = window.setTimeout(() => {
            if (sliderQuickRef.current !== null) {
              sliderQuickRef.current.held = true
            }
          }, 180)
          sliderQuickRef.current = { prevTool, quickTool, timer, held: false }
          if (typeof event.currentTarget.setPointerCapture === 'function') {
            try {
              event.currentTarget.setPointerCapture(event.pointerId)
            } catch {
              // ignore synthetic pointer events without active OS pointer
            }
          }
          onSelectTool(quickTool)
        }}
        onPointerUp={(event) => {
          const st = sliderQuickRef.current
          sliderQuickRef.current = null
          if (st === null) return
          if (st.timer !== null) window.clearTimeout(st.timer)
          if (st.held) {
            onRestoreQuickTool(st.prevTool)
          }
          if (
            typeof event.currentTarget.hasPointerCapture === 'function' &&
            event.currentTarget.hasPointerCapture(event.pointerId)
          ) {
            event.currentTarget.releasePointerCapture(event.pointerId)
          }
        }}
        onPointerCancel={(event) => {
          const st = sliderQuickRef.current
          sliderQuickRef.current = null
          if (st === null) return
          if (st.timer !== null) window.clearTimeout(st.timer)
          onRestoreQuickTool(st.prevTool, true)
          if (
            typeof event.currentTarget.hasPointerCapture === 'function' &&
            event.currentTarget.hasPointerCapture(event.pointerId)
          ) {
            event.currentTarget.releasePointerCapture(event.pointerId)
          }
        }}
        onLostPointerCapture={() => {
          const st = sliderQuickRef.current
          sliderQuickRef.current = null
          if (st === null) return
          if (st.timer !== null) window.clearTimeout(st.timer)
          onRestoreQuickTool(st.prevTool, true)
        }}
      >
        <Icon name={TOOL_ICON_MAP[prefs.sliderQuickTool]} />
      </button>

      {prefs.showHistoryButtons ? (
        <div className="history-pair">
          <button
            type="button"
            className="icon-button"
            data-testid="undo"
            aria-label={t('rail.undo')}
            title={t('rail.undo')}
            disabled={!canUndo(history, historyContext)}
            onClick={onUndo}
          >
            <Icon name="undo" />
          </button>
          <button
            type="button"
            className="icon-button"
            data-testid="redo"
            aria-label={t('rail.redo')}
            title={t('rail.redo')}
            disabled={!canRedo(history, historyContext)}
            onClick={onRedo}
          >
            <Icon name="redo" />
          </button>
        </div>
      ) : null}
      {shapeDragActive && onSetShapeModifier !== undefined ? (
        <div
          className="shape-live-modifiers"
          data-testid="shape-live-modifiers"
          aria-label={`${t('rail.moveShape')} / ${t('rail.rotateShape')}`}
        >
          <button
            type="button"
            className={`shape-live-mod-btn ${shapeModifier === 'move' ? 'active' : ''}`}
            data-testid="shape-live-move"
            aria-label={t('rail.extra.moveShapeHint')}
            title={t('rail.moveShapeTitle')}
            onPointerDown={(e) => {
              e.stopPropagation()
              if (typeof e.currentTarget.setPointerCapture === 'function') {
                try {
                  e.currentTarget.setPointerCapture(e.pointerId)
                } catch {
                  // ignore synthetic events
                }
              }
              onSetShapeModifier('move')
            }}
            onPointerUp={() => onSetShapeModifier('none')}
            onPointerCancel={() => onSetShapeModifier('none')}
            onLostPointerCapture={() => onSetShapeModifier('none')}
          >
            <Icon name="move" />
            <span>{t('rail.moveShape')}</span>
          </button>
          <button
            type="button"
            className={`shape-live-mod-btn ${shapeModifier === 'rotate' ? 'active' : ''}`}
            data-testid="shape-live-rotate"
            aria-label={t('rail.extra.rotShapeHint')}
            title={t('rail.rotateShapeTitle')}
            onPointerDown={(e) => {
              e.stopPropagation()
              if (typeof e.currentTarget.setPointerCapture === 'function') {
                try {
                  e.currentTarget.setPointerCapture(e.pointerId)
                } catch {
                  // ignore synthetic events
                }
              }
              onSetShapeModifier('rotate')
            }}
            onPointerUp={() => onSetShapeModifier('none')}
            onPointerCancel={() => onSetShapeModifier('none')}
            onLostPointerCapture={() => onSetShapeModifier('none')}
          >
            <Icon name="rotate-free" />
            <span>{t('rail.rotateShape')}</span>
          </button>
        </div>
      ) : null}
    </aside>
  )
}

