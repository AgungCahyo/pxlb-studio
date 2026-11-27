import { useRef, useState } from 'react'
import { Icon } from '../icons'
import type { SpriteSheetLayout } from '../export'
import type { EditorSelection } from '../model'

export interface PngExportOptions {
  readonly scale: number
  readonly trim: boolean
  readonly selectionOnly: boolean
}

export interface SpriteSheetExportOptions {
  readonly layout: SpriteSheetLayout
  readonly columns: number
  readonly outerPadding: number
  readonly innerPadding: number
  readonly scale: number
}

interface ExportModalProps {
  readonly open: boolean
  readonly docTitle: string
  readonly docWidth: number
  readonly docHeight: number
  readonly frameCount: number
  readonly selection: EditorSelection | null
  readonly onClose: () => void
  readonly onExportPng: (opts: PngExportOptions) => void
  readonly onExportSpriteSheet: (opts: SpriteSheetExportOptions) => void
  readonly onExportGif: (scale: number) => void
  readonly onExportProjectJson: () => void
  readonly onImportProjectJson: (jsonText: string) => void
}

export function ExportModal({
  open,
  docTitle,
  docWidth,
  docHeight,
  frameCount,
  selection,
  onClose,
  onExportPng,
  onExportSpriteSheet,
  onExportGif,
  onExportProjectJson,
  onImportProjectJson,
}: ExportModalProps) {
  const [tab, setTab] = useState<'png' | 'sheet' | 'gif' | 'backup'>('png')
  const [pngScale, setPngScale] = useState(4)
  const [trimEdges, setTrimEdges] = useState(false)
  const [selectionOnly, setSelectionOnly] = useState(false)

  const [sheetLayout, setSheetLayout] = useState<SpriteSheetLayout>('horizontal')
  const [sheetColumns, setSheetColumns] = useState(4)
  const [outerPadding, setOuterPadding] = useState(0)
  const [innerPadding, setInnerPadding] = useState(0)
  const [sheetScale, setSheetScale] = useState(2)

  const [gifScale, setGifScale] = useState(4)
  const importInputRef = useRef<HTMLInputElement | null>(null)

  if (!open) return null

  const outPngW =
    selectionOnly && selection !== null ? selection.rect.width * pngScale : docWidth * pngScale
  const outPngH =
    selectionOnly && selection !== null ? selection.rect.height * pngScale : docHeight * pngScale

  return (
    <div
      className="gallery-backdrop"
      data-testid="export-modal"
      onClick={onClose}
      onPointerDown={(e) => e.stopPropagation()}
    >
      <div className="export-dialog bevel-panel" onClick={(e) => e.stopPropagation()}>
        <header className="dock-head">
          <Icon name="export" />
          <span>Export Studio — {docTitle}</span>
          <button
            type="button"
            className="mini-button"
            aria-label="Close export studio"
            onClick={onClose}
          >
            <Icon name="chevron" />
          </button>
        </header>

        <div className="settings-tabs">
          <button
            type="button"
            className={`settings-tab ${tab === 'png' ? 'active' : ''}`}
            onClick={() => setTab('png')}
          >
            PNG Image
          </button>
          <button
            type="button"
            className={`settings-tab ${tab === 'sheet' ? 'active' : ''}`}
            onClick={() => setTab('sheet')}
          >
            Sprite Sheet
          </button>
          <button
            type="button"
            className={`settings-tab ${tab === 'gif' ? 'active' : ''}`}
            onClick={() => setTab('gif')}
          >
            Animated GIF
          </button>
          <button
            type="button"
            className={`settings-tab ${tab === 'backup' ? 'active' : ''}`}
            onClick={() => setTab('backup')}
          >
            Project .pxlb
          </button>
        </div>

        <div className="export-body">
          {tab === 'png' ? (
            <div className="settings-group">
              <label className="select-row">
                <span>Pixel Scale (Nearest)</span>
                <select value={pngScale} onChange={(e) => setPngScale(Number(e.target.value))}>
                  {[1, 2, 4, 8, 12, 16].map((s) => (
                    <option key={s} value={s}>
                      {s}× ({docWidth * s} × {docHeight * s} px)
                    </option>
                  ))}
                </select>
              </label>
              <label className="check-row">
                <input
                  type="checkbox"
                  checked={trimEdges}
                  onChange={(e) => setTrimEdges(e.target.checked)}
                />
                <span>Trim transparent borders</span>
              </label>
              <label className="check-row">
                <input
                  type="checkbox"
                  disabled={selection === null}
                  checked={selectionOnly && selection !== null}
                  onChange={(e) => setSelectionOnly(e.target.checked)}
                />
                <span>
                  Selection region only{' '}
                  {selection !== null ? `(${selection.rect.width}×${selection.rect.height})` : '(none active)'}
                </span>
              </label>
              <p className="panel-note tabular">
                Output preview: {trimEdges ? 'Auto-cropped · ' : ''}
                {outPngW} × {outPngH} px PNG
              </p>
              <button
                type="button"
                className="button button-accent full-width-btn"
                onClick={() => {
                  onExportPng({
                    scale: pngScale,
                    trim: trimEdges,
                    selectionOnly: selectionOnly && selection !== null,
                  })
                  onClose()
                }}
              >
                Download Scaled PNG
              </button>
            </div>
          ) : null}

          {tab === 'sheet' ? (
            <div className="settings-group">
              <label className="select-row">
                <span>Sheet Layout ({frameCount} frames)</span>
                <select
                  value={sheetLayout}
                  onChange={(e) => setSheetLayout(e.target.value as SpriteSheetLayout)}
                >
                  <option value="horizontal">Horizontal Strip</option>
                  <option value="vertical">Vertical Strip</option>
                  <option value="grid">Grid Matrix</option>
                </select>
              </label>
              {sheetLayout === 'grid' ? (
                <label className="select-row">
                  <span>Columns</span>
                  <input
                    type="number"
                    min={1}
                    max={32}
                    value={sheetColumns}
                    onChange={(e) => setSheetColumns(Math.max(1, Number(e.target.value) || 4))}
                  />
                </label>
              ) : null}
              <label className="select-row">
                <span>Outer Padding (px)</span>
                <input
                  type="number"
                  min={0}
                  max={32}
                  value={outerPadding}
                  onChange={(e) => setOuterPadding(Math.max(0, Number(e.target.value) || 0))}
                />
              </label>
              <label className="select-row">
                <span>Frame Spacing (px)</span>
                <input
                  type="number"
                  min={0}
                  max={32}
                  value={innerPadding}
                  onChange={(e) => setInnerPadding(Math.max(0, Number(e.target.value) || 0))}
                />
              </label>
              <label className="select-row">
                <span>Export Scale</span>
                <select value={sheetScale} onChange={(e) => setSheetScale(Number(e.target.value))}>
                  {[1, 2, 4, 8].map((s) => (
                    <option key={s} value={s}>
                      {s}×
                    </option>
                  ))}
                </select>
              </label>
              <button
                type="button"
                className="button button-accent full-width-btn"
                onClick={() => {
                  onExportSpriteSheet({
                    layout: sheetLayout,
                    columns: sheetColumns,
                    outerPadding,
                    innerPadding,
                    scale: sheetScale,
                  })
                  onClose()
                }}
              >
                Download Sprite Sheet PNG
              </button>
            </div>
          ) : null}

          {tab === 'gif' ? (
            <div className="settings-group">
              <label className="select-row">
                <span>GIF Scale ({frameCount} frame{frameCount === 1 ? '' : 's'})</span>
                <select value={gifScale} onChange={(e) => setGifScale(Number(e.target.value))}>
                  {[1, 2, 4, 6, 8].map((s) => (
                    <option key={s} value={s}>
                      {s}× ({docWidth * s} × {docHeight * s} px)
                    </option>
                  ))}
                </select>
              </label>
              <p className="panel-note">
                Uses per-frame timeline durations in pure GIF89a with infinite Netscape loop.
              </p>
              <button
                type="button"
                className="button button-accent full-width-btn"
                onClick={() => {
                  onExportGif(gifScale)
                  onClose()
                }}
              >
                Download Animated GIF
              </button>
            </div>
          ) : null}

          {tab === 'backup' ? (
            <div className="settings-group">
              <p className="panel-note">
                Save or restore full multi-layer, multi-frame `.pxlb.json` project files including palettes and linked cels.
              </p>
              <button
                type="button"
                className="button button-accent full-width-btn"
                onClick={() => {
                  onExportProjectJson()
                  onClose()
                }}
              >
                Download .pxlb.json Project
              </button>
              <button
                type="button"
                className="full-width-btn"
                onClick={() => importInputRef.current?.click()}
              >
                Import .pxlb.json File...
              </button>
              <input
                ref={importInputRef}
                className="hidden-input"
                type="file"
                accept=".json,.pxlb,.pxlb.json"
                onChange={(e) => {
                  const file = e.target.files?.[0]
                  if (file === undefined) return
                  void file.text().then((text) => {
                    onImportProjectJson(text)
                    onClose()
                  })
                  e.target.value = ''
                }}
              />
            </div>
          ) : null}
        </div>
      </div>
    </div>
  )
}
