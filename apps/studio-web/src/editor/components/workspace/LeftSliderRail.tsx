import type { Dispatch, MutableRefObject, SetStateAction } from 'react'
import { TOOL_ICON_MAP } from '../../config/workspaceDefaults'
import { canRedo, canUndo, type EditorHistory, type HistoryEditContext } from '../../history'
import { Icon } from '../../icons'
import type { MessageId } from '../../locale'
import { useStudioText } from '../../localeContext'
import type { ToolId } from '../../model'
import type { WorkspacePreferences } from '../SettingsModal'
import {
  BrushSizeBoardPopover,
  SliderBookmarkPopover,
  VerticalPixelSlider,
} from '../SliderPopovers'

import { TOOL_PARAM_BOUNDS, toolSupportsOpacity, toolUsesBrushSize } from '../../tools/toolSystem'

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
  readonly brushSize: number
  readonly brushOpacity: number
  readonly prefs: WorkspacePreferences
  readonly history: EditorHistory
  readonly historyContext?: HistoryEditContext | undefined
  readonly bookmarkPopover: 'size' | 'opacity' | null
  readonly sizeBoardOpen: boolean
  readonly sliderQuickRef: MutableRefObject<SliderQuickState | null>
  readonly shapeDragActive?: boolean
  readonly shapeModifier?: 'none' | 'move' | 'rotate'
  readonly onSetShapeModifier?: (mod: 'none' | 'move' | 'rotate') => void
  readonly onChangeBrushSize: (size: number) => void
  readonly onChangeBrushOpacity: (opacity: number) => void
  readonly onToggleBookmarkPopover: (which: 'size' | 'opacity') => void
  readonly onCloseBookmarkPopover: () => void
  readonly onToggleSizeBoard: () => void
  readonly onOpenSizeBoard: () => void
  readonly onCloseSizeBoard: () => void
  readonly onSelectTool: (tool: ToolId) => void
  readonly onRestoreQuickTool: (prevTool: ToolId, silent?: boolean) => void
  readonly onUpdatePrefs: Dispatch<SetStateAction<WorkspacePreferences>>
  readonly onUndo: () => void
  readonly onRedo: () => void
}

export function LeftSliderRail({
  tool,
  toolRef,
  brushSize,
  brushOpacity,
  prefs,
  history,
  historyContext = '2d',
  bookmarkPopover,
  sizeBoardOpen,
  sliderQuickRef,
  shapeDragActive = false,
  shapeModifier = 'none',
  onSetShapeModifier,
  onChangeBrushSize,
  onChangeBrushOpacity,
  onToggleBookmarkPopover,
  onCloseBookmarkPopover,
  onToggleSizeBoard,
  onOpenSizeBoard,
  onCloseSizeBoard,
  onSelectTool,
  onRestoreQuickTool,
  onUpdatePrefs,
  onUndo,
  onRedo,
}: LeftSliderRailProps) {
  const t = useStudioText()
  const quickToolLabel = t(TOOL_LABEL_KEYS[prefs.sliderQuickTool])
  const sizeActive = toolUsesBrushSize(tool)
  const opacityActive = toolSupportsOpacity(tool)

  return (
    <>
      <aside
        className="slider-rail"
        aria-label={t('rail.controlsAria')}
        data-testid="slider-rail"
      >
        <div
          className={`vslider ${sizeActive ? '' : 'inactive-stroke'}`}
          title={t('rail.brushSize')}
        >
          <div className="slider-head-row">
            <button
              type="button"
              className={`slider-val-btn tabular ${bookmarkPopover === 'size' ? 'active' : ''}`}
              data-testid="brush-size-value"
              aria-label={t('rail.extra.sizeBookmarksBtnAria')}
              aria-expanded={bookmarkPopover === 'size'}
              aria-haspopup="dialog"
              title={t('rail.brushSizeBookmarks')}
              onClick={() => onToggleBookmarkPopover('size')}
            >
              {brushSize}px
            </button>
            <button
              type="button"
              className={`slider-board-trigger ${sizeBoardOpen ? 'active' : ''}`}
              data-testid="brush-size-board-trigger"
              title={t('popover.brushBoard.title')}
              aria-label={t('rail.openBrushBoard')}
              aria-expanded={sizeBoardOpen}
              aria-haspopup="dialog"
              onClick={onToggleSizeBoard}
            >
              <Icon name="board" />
            </button>
          </div>
          <VerticalPixelSlider
            testId="brush-size"
            ariaLabel={t('rail.brushSize')}
            min={TOOL_PARAM_BOUNDS.brushSize.min}
            max={TOOL_PARAM_BOUNDS.brushSize.max}
            value={brushSize}
            bookmarks={prefs.sizeBookmarks}
            onChange={onChangeBrushSize}
            onHorizontalSwipe={onOpenSizeBoard}
          />
        </div>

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

        {prefs.showOpacity ? (
          <div
            className={`vslider ${opacityActive ? '' : 'inactive-stroke'}`}
            title={t('rail.brushOpacity')}
          >
            <button
              type="button"
              className={`slider-val-btn tabular ${bookmarkPopover === 'opacity' ? 'active' : ''}`}
              data-testid="brush-opacity-value"
              aria-label={t('rail.extra.opacityBookmarksBtnAria')}
              aria-expanded={bookmarkPopover === 'opacity'}
              aria-haspopup="dialog"
              title={t('rail.brushOpacityBookmarks')}
              onClick={() => onToggleBookmarkPopover('opacity')}
            >
              {brushOpacity}%
            </button>
            <VerticalPixelSlider
              testId="brush-opacity"
              ariaLabel={t('rail.brushOpacity')}
              min={TOOL_PARAM_BOUNDS.brushOpacity.min}
              max={TOOL_PARAM_BOUNDS.brushOpacity.max}
              value={brushOpacity}
              bookmarks={prefs.opacityBookmarks}
              onChange={onChangeBrushOpacity}
            />
          </div>
        ) : null}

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

      <SliderBookmarkPopover
        open={bookmarkPopover === 'size'}
        label={t('rail.brushSize')}
        testIdKey="size"
        unit="px"
        min={1}
        max={32}
        defaultValue={1}
        currentValue={brushSize}
        bookmarks={prefs.sizeBookmarks}
        topOffsetPx={72}
        onSelectValue={onChangeBrushSize}
        onAddBookmark={(val) =>
          onUpdatePrefs((p) => ({
            ...p,
            sizeBookmarks: [...new Set([...p.sizeBookmarks, val])].sort((a, b) => a - b),
          }))
        }
        onRemoveBookmark={(val) =>
          onUpdatePrefs((p) => ({
            ...p,
            sizeBookmarks: p.sizeBookmarks.filter((b) => b !== val),
          }))
        }
        onClose={onCloseBookmarkPopover}
      />

      <SliderBookmarkPopover
        open={bookmarkPopover === 'opacity'}
        label={t('layerProps.opacity')}
        testIdKey="opacity"
        unit="%"
        min={0}
        max={100}
        defaultValue={100}
        currentValue={brushOpacity}
        bookmarks={prefs.opacityBookmarks}
        topOffsetPx={220}
        onSelectValue={onChangeBrushOpacity}
        onAddBookmark={(val) =>
          onUpdatePrefs((p) => ({
            ...p,
            opacityBookmarks: [...new Set([...p.opacityBookmarks, val])].sort((a, b) => a - b),
          }))
        }
        onRemoveBookmark={(val) =>
          onUpdatePrefs((p) => ({
            ...p,
            opacityBookmarks: p.opacityBookmarks.filter((b) => b !== val),
          }))
        }
        onClose={onCloseBookmarkPopover}
      />

      <BrushSizeBoardPopover
        open={sizeBoardOpen}
        brushSize={brushSize}
        bookmarks={prefs.sizeBookmarks}
        onSelectSize={onChangeBrushSize}
        onToggleBookmark={(val) =>
          onUpdatePrefs((p) => ({
            ...p,
            sizeBookmarks: p.sizeBookmarks.includes(val)
              ? p.sizeBookmarks.filter((b) => b !== val)
              : [...p.sizeBookmarks, val].sort((a, b) => a - b),
          }))
        }
        onClose={onCloseSizeBoard}
      />
    </>
  )
}
