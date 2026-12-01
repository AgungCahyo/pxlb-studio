import { useCallback, useState, type Dispatch, type SetStateAction } from 'react'
import type { ProjectDocument } from '@pxlb/document'
import type { ReferenceImage } from '../components/FloatingPanels'
import { createHistory, type EditorHistory } from '../history'
import { createDocumentFromImageFile, importImageFileAsLayer } from '../imageDrop'
import { compositeDocument, type EditorSelection, type EditorSnapshot, type Point } from '../model'
import { saveProjectToGallery, type SavedProjectEntry } from '../persistence'
import { translateActive } from '../locale'
import { editorPathForProject, navigateTo } from '../routing'

export interface UseReferenceBoardControllerParams {
  readonly documentModel: ProjectDocument
  readonly commitDocument: (next: EditorSnapshot | ProjectDocument, label: string) => void
  readonly notify: (message: string) => void
  readonly setReferenceOpen: Dispatch<SetStateAction<boolean>>
  readonly setHistory: Dispatch<SetStateAction<EditorHistory>>
  readonly setGalleryEntries: Dispatch<SetStateAction<SavedProjectEntry[]>>
  readonly applyImmediateZoomPan: (nextZoom: number, nextPan: Point, nextRot?: number) => void
  readonly computeFitZoom: (docW: number, docH: number) => number
  readonly setSelection: Dispatch<SetStateAction<EditorSelection | null>>
  readonly setGalleryOpen: Dispatch<SetStateAction<boolean>>
}

export function useReferenceBoardController({
  documentModel,
  commitDocument,
  notify,
  setReferenceOpen,
  setHistory,
  setGalleryEntries,
  applyImmediateZoomPan,
  computeFitZoom,
  setSelection,
  setGalleryOpen,
}: UseReferenceBoardControllerParams) {
  const [references, setReferences] = useState<ReferenceImage[]>([])
  const [activeReferenceId, setActiveReferenceId] = useState<string | null>(null)

  const addDroppedReferenceFiles = useCallback(
    (files: readonly File[]): void => {
      if (files.length === 0) return
      const added: ReferenceImage[] = files.map((file, idx) => ({
        id: crypto.randomUUID(),
        name: file.name,
        url: URL.createObjectURL(file),
        pinned: false,
        x: 90 + idx * 24,
        y: 90 + idx * 24,
        width: 180,
        sampling: 'nearest',
      }))
      setReferences((current) => [...current, ...added])
      const first = added[0]
      if (first !== undefined) setActiveReferenceId(first.id)
      setReferenceOpen(true)
      notify(translateActive('msg.importedRefs', { count: added.length }))
    },
    [notify, setReferenceOpen],
  )

  const addReferenceFiles = useCallback(
    (files: FileList | null): void => {
      if (files === null || files.length === 0) return
      addDroppedReferenceFiles([...files])
    },
    [addDroppedReferenceFiles],
  )

  const handleDropImageAsLayer = useCallback(
    (file: File): void => {
      void importImageFileAsLayer(documentModel, file).then((res) => {
        if (res === null) {
          notify(translateActive('msg.decodeImageFailed', { name: file.name }))
          return
        }
        commitDocument(
          { document: res.document, activeLayerId: res.layerId },
          translateActive('msg.importedAsLayerCommit', { name: file.name }),
        )
      })
    },
    [documentModel, commitDocument, notify],
  )

  const handleDropImageAsArtwork = useCallback(
    (file: File): void => {
      void createDocumentFromImageFile(file).then((snap) => {
        if (snap === null) {
          notify(translateActive('msg.decodeImageFailed', { name: file.name }))
          return
        }
        setHistory(createHistory(snap))
        const comp = compositeDocument(snap.document)
        setGalleryEntries(saveProjectToGallery(snap.document, comp))
        applyImmediateZoomPan(
          computeFitZoom(snap.document.canvas.width, snap.document.canvas.height),
          { x: 0, y: 0 },
          0,
        )
        setSelection(null)
        setGalleryOpen(false)
        navigateTo(editorPathForProject(snap.document.id))
        notify(translateActive('msg.importedProject', { title: snap.document.meta.title }))
      })
    },
    [
      setHistory,
      setGalleryEntries,
      applyImmediateZoomPan,
      computeFitZoom,
      setSelection,
      setGalleryOpen,
      notify,
    ],
  )

  const removeReference = useCallback(
    (id: string): void => {
      const target = references.find((image) => image.id === id)
      if (target !== undefined) URL.revokeObjectURL(target.url)
      const next = references.filter((image) => image.id !== id)
      if (activeReferenceId === id) setActiveReferenceId(next[0]?.id ?? null)
      setReferences(next)
    },
    [references, activeReferenceId],
  )

  const toggleReferencePin = useCallback((id: string): void => {
    setReferences((prev) =>
      prev.map((img) => (img.id === id ? { ...img, pinned: !img.pinned } : img)),
    )
  }, [])

  const movePinnedReference = useCallback((id: string, x: number, y: number): void => {
    setReferences((prev) => prev.map((img) => (img.id === id ? { ...img, x, y } : img)))
  }, [])

  const resizePinnedReference = useCallback((id: string, w: number): void => {
    setReferences((prev) => prev.map((img) => (img.id === id ? { ...img, width: w } : img)))
  }, [])

  const setReferenceSampling = useCallback((id: string, sampling: ReferenceImage['sampling']): void => {
    setReferences((prev) => prev.map((img) => (img.id === id ? { ...img, sampling } : img)))
  }, [])

  return {
    references,
    setReferences,
    activeReferenceId,
    setActiveReferenceId,
    addDroppedReferenceFiles,
    addReferenceFiles,
    handleDropImageAsLayer,
    handleDropImageAsArtwork,
    removeReference,
    toggleReferencePin,
    movePinnedReference,
    resizePinnedReference,
    setReferenceSampling,
  }
}
