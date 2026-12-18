import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { TextPlacement, TextPlacementHandler, TextPlacementPhase } from '../components/textPlacement'
import { TEXT_FONT_MIN, textFontMax } from '../components/textPlacement'
import type { TextAlignMode, TextToolParams } from '../pixquareTools'
import type { PersistedTextToolConfig } from '../tools/toolSystem'

export interface UseTextEditingStateOptions {
  readonly documentId: string
  readonly docWidth: number
  readonly docHeight: number
  readonly activeColor: string
  readonly textToolConfig: PersistedTextToolConfig
  readonly onUpdateTextToolConfig: (patch: Partial<PersistedTextToolConfig>) => void
  readonly onResetTextToolConfig: () => void
  readonly onStampText: (params: TextToolParams) => boolean
}

export function useTextEditingState({
  documentId,
  docWidth,
  docHeight,
  activeColor,
  textToolConfig,
  onUpdateTextToolConfig,
  onResetTextToolConfig,
  onStampText,
}: UseTextEditingStateOptions) {
  const [textEditingOpen, setTextEditingOpen] = useState(false)
  const [textValue, setTextValue] = useState('PIXEL')
  const [customFonts, setCustomFonts] = useState<string[]>([])
  const [textColor, setTextColor] = useState(activeColor)
  const [textX, setTextX] = useState(2)
  const [textY, setTextY] = useState(4)
  const [textPreviewOn, setTextPreviewOn] = useState(false)
  const [textColorActive, setTextColorActive] = useState(false)
  const [fontImportError, setFontImportError] = useState('')

  const fontFamily = textToolConfig.fontFamily
  const fontSize = Math.min(textFontMax(docHeight), Math.max(TEXT_FONT_MIN, textToolConfig.fontSize))
  const textAa = textToolConfig.antiAlias
  const textThreshold = textToolConfig.threshold
  const textAlign: TextAlignMode = textToolConfig.align
  const textLineSpacing = textToolConfig.lineSpacing
  const textLetterSpacing = textToolConfig.letterSpacing

  const liveTextRef = useRef<TextPlacement>({ x: textX, y: textY, fontSize })
  liveTextRef.current = { x: textX, y: textY, fontSize }

  const textSnapRef = useRef<TextPlacement | null>(null)
  const textUndoRef = useRef<TextPlacement[]>([])
  const textRedoRef = useRef<TextPlacement[]>([])
  const textPlacementRef = useRef<TextPlacementHandler | null>(null)

  const [boundDocumentId, setBoundDocumentId] = useState(documentId)
  if (boundDocumentId !== documentId) {
    setBoundDocumentId(documentId)
    setTextPreviewOn(false)
    setTextEditingOpen(false)
    setTextX((value) => Math.min(value, Math.max(0, docWidth - 1)))
    setTextY((value) => Math.min(value, Math.max(0, docHeight - 1)))
    textUndoRef.current = []
    textRedoRef.current = []
  }

  const applyPlacement = useCallback(
    (next: TextPlacement): void => {
      setTextX(next.x)
      setTextY(next.y)
      onUpdateTextToolConfig({ fontSize: next.fontSize })
    },
    [onUpdateTextToolConfig],
  )

  useEffect(() => {
    textPlacementRef.current = (next, phase: TextPlacementPhase) => {
      if (phase === 'start') {
        textSnapRef.current = liveTextRef.current
        return
      }
      applyPlacement(next)
      if (phase !== 'end') return
      const start = textSnapRef.current
      textSnapRef.current = null
      if (start === null) return
      if (start.x === next.x && start.y === next.y && start.fontSize === next.fontSize) return
      textUndoRef.current.push(start)
      textRedoRef.current = []
    }
    return () => {
      textPlacementRef.current = null
    }
  }, [applyPlacement])

  useEffect(() => {
    if (!textEditingOpen) return
    const onKey = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') {
        const target = event.target
        if (
          target instanceof HTMLElement &&
          target.closest('.modal-backdrop, .context-menu, .color-picker-modal, .tool-panel, .studio-modal-backdrop') !== null
        ) {
          return
        }
        if (
          document.querySelector(
            '.color-picker-modal, .studio-modal-backdrop, .modal-backdrop, .context-menu, .tool-panel, [role="dialog"][aria-modal="true"], [role="alertdialog"][aria-modal="true"]',
          ) !== null
        ) {
          return
        }
        event.preventDefault()
        event.stopPropagation()
        setTextEditingOpen(false)
        return
      }
      const target = event.target
      if (target instanceof HTMLElement && target.closest('input, textarea, select') !== null) return
      const mod = event.ctrlKey || event.metaKey
      if (!mod) return
      const key = event.key.toLowerCase()
      const undo = key === 'z' && !event.shiftKey
      const redo = key === 'y' || (key === 'z' && event.shiftKey)
      if (!undo && !redo) return
      if (undo && textUndoRef.current.length === 0) return
      if (redo && textRedoRef.current.length === 0) return
      event.preventDefault()
      event.stopPropagation()
      const current = liveTextRef.current
      if (undo) {
        const previous = textUndoRef.current.pop()
        if (previous === undefined) return
        textRedoRef.current.push(current)
        applyPlacement(previous)
      } else {
        const next = textRedoRef.current.pop()
        if (next === undefined) return
        textUndoRef.current.push(current)
        applyPlacement(next)
      }
    }
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  }, [applyPlacement, textEditingOpen])

  useEffect(() => {
    if (!textColorActive) return
    setTextColor(activeColor)
  }, [activeColor, textColorActive])

  const openTextEditing = useCallback(() => {
    setTextEditingOpen(true)
    setTextPreviewOn(true)
  }, [])

  const closeTextEditing = useCallback(() => {
    setTextEditingOpen(false)
  }, [])

  const addCustomFont = useCallback((fontName: string) => {
    setCustomFonts((prev) => (prev.includes(fontName) ? prev : [...prev, fontName]))
  }, [])

  const commitTextX = useCallback((value: number) => {
    const current = liveTextRef.current
    if (current.x === value) return
    textUndoRef.current.push(current)
    textRedoRef.current = []
    setTextX(value)
  }, [])

  const commitTextY = useCallback((value: number) => {
    const current = liveTextRef.current
    if (current.y === value) return
    textUndoRef.current.push(current)
    textRedoRef.current = []
    setTextY(value)
  }, [])

  const textParams: TextToolParams = useMemo(
    () => ({
      text: textValue,
      fontFamily,
      fontSize,
      color: textColor,
      antiAlias: textAa,
      threshold: textThreshold,
      x: textX,
      y: textY,
      align: textAlign,
      lineSpacing: textLineSpacing,
      letterSpacing: textLetterSpacing,
    }),
    [
      textValue,
      fontFamily,
      fontSize,
      textColor,
      textAa,
      textThreshold,
      textX,
      textY,
      textAlign,
      textLineSpacing,
      textLetterSpacing,
    ],
  )

  const textPreview: TextToolParams | null =
    textEditingOpen && textPreviewOn ? textParams : null

  const handleStampText = useCallback(() => {
    const committed = onStampText(textParams)
    if (committed) {
      setTextEditingOpen(false)
    }
  }, [onStampText, textParams])

  return {
    textEditingOpen,
    openTextEditing,
    closeTextEditing,
    textValue,
    setTextValue,
    customFonts,
    addCustomFont,
    textColor,
    setTextColor,
    textColorActive,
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
    updateTextToolConfig: onUpdateTextToolConfig,
    resetTextToolConfig: onResetTextToolConfig,
    textPreview,
    textPlacementRef,
    handleStampText,
  }
}

export type TextEditingController = ReturnType<typeof useTextEditingState>
