import type { Dispatch, MutableRefObject, SetStateAction } from 'react'
import { TOOL_ICON_MAP } from '../../config/workspaceDefaults'
import { canRedo, canUndo, type EditorHistory } from '../../history'
import { Icon } from '../../icons'
import type { ToolId } from '../../model'
import type { WorkspacePreferences } from '../SettingsModal'
import {
  BrushSizeBoardPopover,
  SliderBookmarkPopover,
  VerticalPixelSlider,
} from '../SliderPopovers'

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
  const strokeActive =
    tool === 'brush' ||
    tool === 'eraser' ||
    tool === 'line' ||
    tool === 'rect' ||
    tool === 'fill'

  return (
    <>
      <aside
        className="slider-rail"
        aria-label="Size and opacity controls"
        data-testid="slider-rail"
      >
        <div
          className={`vslider ${strokeActive ? '' : 'inactive-stroke'}`}
          title="Stroke size ([ / ]) · Tap readout for bookmarks · Swipe slider sideways for Size Board"
        >
          <div className="slider-head-row">
            <button
              type="button"
              className={`slider-val-btn tabular ${bookmarkPopover === 'size' ? 'active' : ''}`}
              data-testid="brush-size-value"
              aria-label="Brush size bookmarks"
              onClick={() => onToggleBookmarkPopover('size')}
            >
              {brushSize}px
            </button>
            <button
              type="button"
              className={`slider-board-trigger ${sizeBoardOpen ? 'active' : ''}`}
              data-testid="brush-size-board-trigger"
              title="Open 1–32px Brush Size Board"
              aria-label="Open brush size board"
              onClick={onToggleSizeBoard}
            >
              <Icon name="board" />
            </button>
          </div>
          <VerticalPixelSlider
            testId="brush-size"
            ariaLabel="Brush size"
            min={1}
            max={32}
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
          aria-label={`Quick tool (${prefs.sliderQuickTool})`}
          title={`Tap or hold for quick ${prefs.sliderQuickTool} (configurable in Settings > Drawing)`}
          onPointerDown={() => {
            const prevTool = toolRef.current
            const quickTool = prefs.sliderQuickTool
            const timer = window.setTimeout(() => {
              if (sliderQuickRef.current !== null) {
                sliderQuickRef.current.held = true
              }
            }, 180)
            sliderQuickRef.current = { prevTool, quickTool, timer, held: false }
            onSelectTool(quickTool)
          }}
          onPointerUp={() => {
            const st = sliderQuickRef.current
            if (st === null) return
            if (st.timer !== null) window.clearTimeout(st.timer)
            if (st.held) {
              onRestoreQuickTool(st.prevTool)
            }
            sliderQuickRef.current = null
          }}
          onPointerCancel={() => {
            const st = sliderQuickRef.current
            if (st === null) return
            if (st.timer !== null) window.clearTimeout(st.timer)
            if (st.held) {
              onRestoreQuickTool(st.prevTool, true)
            }
            sliderQuickRef.current = null
          }}
        >
          <Icon name={TOOL_ICON_MAP[prefs.sliderQuickTool]} />
        </button>

        {prefs.showOpacity ? (
          <div
            className={`vslider ${strokeActive ? '' : 'inactive-stroke'}`}
            title="Brush opacity · Tap readout for bookmarks"
          >
            <button
              type="button"
              className={`slider-val-btn tabular ${bookmarkPopover === 'opacity' ? 'active' : ''}`}
              data-testid="brush-opacity-value"
              aria-label="Brush opacity bookmarks"
              onClick={() => onToggleBookmarkPopover('opacity')}
            >
              {brushOpacity}%
            </button>
            <VerticalPixelSlider
              testId="brush-opacity"
              ariaLabel="Brush opacity"
              min={0}
              max={100}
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
              aria-label="Undo"
              title="Undo (2-finger tap)"
              disabled={!canUndo(history)}
              onClick={onUndo}
            >
              <Icon name="undo" />
            </button>
            <button
              type="button"
              className="icon-button"
              data-testid="redo"
              aria-label="Redo"
              title="Redo (3-finger tap)"
              disabled={!canRedo(history)}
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
            aria-label="Live shape move and rotate modifiers"
          >
            <button
              type="button"
              className={`shape-live-mod-btn ${shapeModifier === 'move' ? 'active' : ''}`}
              data-testid="shape-live-move"
              aria-label="Hold to move shape"
              title="Hold (or hold Space) while dragging to move shape"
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
              <span>Move</span>
            </button>
            <button
              type="button"
              className={`shape-live-mod-btn ${shapeModifier === 'rotate' ? 'active' : ''}`}
              data-testid="shape-live-rotate"
              aria-label="Hold to rotate shape"
              title="Hold (or hold Alt) while dragging to rotate shape"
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
              <span>Rotate</span>
            </button>
          </div>
        ) : null}
      </aside>

      <SliderBookmarkPopover
        open={bookmarkPopover === 'size'}
        label="Size"
        unit="px"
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
        label="Opacity"
        unit="%"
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
