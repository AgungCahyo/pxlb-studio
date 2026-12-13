import type { Dispatch, MutableRefObject, SetStateAction } from 'react'
import {
  addFrame,
  type ArtworkStats,
  type Id,
  type Project3DSettings,
  type ProjectDocument,
} from '@pxlb/document'
import { withDocumentStats } from '../stats'
import { CANVAS_MAX_EDGE_CEILING, canvasLimitMessage } from '../canvasLimits'
import { clearRecoverySnapshot } from '../storage'
import { createHistory, type EditorHistory } from '../history'
import {
  compositeDocument,
  createEditorDocument,
  type EditorSelection,
  type EditorSnapshot,
  type Point,
} from '../model'
import type { PostProcessEffect } from '../pixquareTools'
import { applyDocumentEffectStack, hasActiveDocumentEffects } from '../effects/applyEffectStack'
import {
  animatedContainerExtension,
  animatedContainerMime,
  encodeAnimatedMov,
  encodeAnimatedVideoAsync,
  finalizeAnimatedFrames,
  isVideoContainerFormat,
} from '../animatedContainers'
import {
  applyWatermarkRgba,
  buildSpriteSheetMetadataFormatted,
  composeSpriteSheetRgba,
  computeTrimBounds,
  cropRgba,
  downloadBlob,
  encodeImageByFormat,
  encodeIndexedPngBlob,
  encodePng,
  exportFilename,
  orderFramesByDirection,
  pngFilename,
  scaleRgbaNearest,
} from '../export'
import { encodeApngAsync, encodeGifAsync } from '../workers/encodeClient'
import { quantizeRgbaIntoCel } from '../imageDrop'
import { deserializeDocument, serializeDocument } from '../persistence'
import {
  buildProjectExportManifest,
  buildTiledMapJson,
  exportDocumentGameReadyZip,
} from '../projectExport'
import { decodeTimelapse, encodeTimelapse, timelapseStatus, type TimelapseFrame } from '../pxtl'
import { flushTimelapseQueue, loadTimelapseRecord } from '../timelapseStorage'
import { encodeTimelapseVideoAsync } from '../timelapseVideo'
import { translateActive } from '../locale'
import { isThreeDEnabled } from '../config/featureFlags'
import { normalizeProject3DSettings } from '../three/settings'
import { enableVolumetricModeOnDocument } from '../volumetric/faceCanvasBridge'
import type {
  GifExportOptions,
  PngExportOptions,
  SpriteSheetExportOptions,
  TimelapseVideoExportOptions,
} from '../components/ExportModal'

export function buildIsolatedLayerDocument(
  documentModel: ProjectDocument,
  targetLayerId: Id,
): ProjectDocument | null {
  const targetLayer = documentModel.layers[targetLayerId]
  if (targetLayer === undefined) return null
  const keepVisible = new Set<Id>([targetLayerId])
  let cursor = targetLayer
  while (cursor.parentId !== null) {
    keepVisible.add(cursor.parentId)
    const parent = documentModel.layers[cursor.parentId]
    if (parent === undefined) break
    cursor = parent
  }
  const addDescendants = (layerId: Id): void => {
    const node = documentModel.layers[layerId]
    if (node?.kind !== 'group') return
    for (const childId of node.children) {
      keepVisible.add(childId)
      addDescendants(childId)
    }
  }
  addDescendants(targetLayerId)
  const nextLayers: Record<Id, (typeof documentModel.layers)[Id]> = {
    ...documentModel.layers,
  }
  for (const [id, layer] of Object.entries(documentModel.layers)) {
    nextLayers[id] = { ...layer, visible: keepVisible.has(id) }
  }
  return { ...documentModel, layers: nextLayers }
}

export interface UseExportImportControllerParams {
  readonly documentModel: ProjectDocument
  readonly composite: Uint8ClampedArray
  readonly artworkStatsRef?: MutableRefObject<ArtworkStats>
  readonly snapshot: EditorSnapshot
  readonly selection: EditorSelection | null
  readonly postProcessing: readonly PostProcessEffect[]
  readonly animationSpeedMultiplier: number
  readonly width: number
  readonly height: number
  readonly setHistory: Dispatch<SetStateAction<EditorHistory>>
  readonly applyImmediateZoomPan: (nextZoom: number, nextPan: Point, nextRot?: number) => void
  readonly computeFitZoom: (w: number, h: number) => number
  readonly setSelection: Dispatch<SetStateAction<EditorSelection | null>>
  readonly setExportModalOpen: Dispatch<SetStateAction<boolean>>
  readonly notify: (message: string) => void
  readonly setStatus: Dispatch<SetStateAction<string>>
}

export function useExportImportController({
  documentModel,
  composite,
  artworkStatsRef,
  snapshot,
  selection,
  postProcessing,
  animationSpeedMultiplier,
  width,
  height,
  setHistory,
  applyImmediateZoomPan,
  computeFitZoom,
  setSelection,
  setExportModalOpen,
  notify,
  setStatus,
}: UseExportImportControllerParams) {
  async function handleExport(): Promise<void> {
    try {
      const blob = await encodePng(composite, width, height)
      downloadBlob(blob, pngFilename(documentModel.meta.title))
      notify(translateActive('msg.exportedPngDim', { w: width, h: height }))
    } catch (error) {
      setStatus(error instanceof Error ? error.message : translateActive('msg.exportFailed'))
    }
  }

  async function handleExportScaledPng(opts: PngExportOptions): Promise<void> {
    try {
      let raw = compositeDocument(documentModel, documentModel.activeFrameId, { forExport: true })
      if (hasActiveDocumentEffects(documentModel, postProcessing, true)) {
        raw = applyDocumentEffectStack(raw, width, height, documentModel, postProcessing, {
          selectionMask: selection?.mask ?? null,
          quality: 'full',
          forExport: true,
        })
      }
      let outW = width
      let outH = height
      if (opts.selectionOnly && selection !== null) {
        raw = cropRgba(raw, outW, selection.rect)
        outW = selection.rect.width
        outH = selection.rect.height
      }
      if (opts.trim) {
        const bounds = computeTrimBounds(raw, outW, outH)
        if (bounds !== null) {
          raw = cropRgba(raw, outW, bounds)
          outW = bounds.width
          outH = bounds.height
        }
      }
      let scaled = scaleRgbaNearest(raw, outW, outH, opts.scale)
      if (opts.watermark) {
        scaled = applyWatermarkRgba(scaled.pixels, scaled.width, scaled.height)
      }
      const blob =
        opts.indexed && opts.format === 'png'
          ? encodeIndexedPngBlob(
              scaled.pixels,
              scaled.width,
              scaled.height,
              documentModel.palette.colors,
            )
          : await encodeImageByFormat(scaled.pixels, scaled.width, scaled.height, opts.format)
      const ext = opts.format === 'jpeg' ? 'jpg' : opts.format
      const suffix = opts.scale > 1 ? `-${opts.scale}x` : ''
      downloadBlob(blob, exportFilename(`${documentModel.meta.title}${suffix}`, ext))
      notify(
        translateActive('msg.exportedScaled', {
          w: scaled.width,
          h: scaled.height,
          format:
            opts.indexed && opts.format === 'png'
              ? translateActive('msg.indexedPngLabel')
              : opts.format.toUpperCase(),
        }),
      )
    } catch (error) {
      notify(error instanceof Error ? error.message : translateActive('msg.imageExportFailed'))
    }
  }

  async function handleExportActiveLayerPng(): Promise<void> {
    try {
      const targetId = snapshot.activeLayerId
      const targetLayer = documentModel.layers[targetId]
      const isolatedDoc = buildIsolatedLayerDocument(documentModel, targetId)
      if (targetLayer === undefined || isolatedDoc === null) return
      let raw = compositeDocument(isolatedDoc, documentModel.activeFrameId, { forExport: true })
      if (hasActiveDocumentEffects(isolatedDoc, postProcessing, true)) {
        raw = applyDocumentEffectStack(raw, width, height, isolatedDoc, postProcessing, {
          selectionMask: selection?.mask ?? null,
          quality: 'full',
          forExport: true,
        })
      }
      const blob = await encodePng(raw, width, height)
      const safeLayer =
        targetLayer.name.replace(/[^a-z0-9-_]+/gi, '-').replace(/^-+|-+$/g, '') || 'layer'
      downloadBlob(blob, exportFilename(`${documentModel.meta.title}-${safeLayer}`, 'png'))
      notify(translateActive('msg.exportedActiveLayer', { name: targetLayer.name }))
    } catch (error) {
      notify(error instanceof Error ? error.message : translateActive('msg.activeLayerExportFailed'))
    }
  }

  async function handleExportSpriteSheet(opts: SpriteSheetExportOptions): Promise<void> {
    try {
      const ordered = orderFramesByDirection(documentModel.frames, opts.direction)
      const hasFx = hasActiveDocumentEffects(documentModel, postProcessing, true)
      const framesData = ordered.map((frame) => {
        const raw = compositeDocument(documentModel, frame.id, { forExport: true })
        return hasFx
          ? applyDocumentEffectStack(raw, width, height, documentModel, postProcessing, {
              selectionMask: selection?.mask ?? null,
              quality: 'full',
              forExport: true,
            })
          : raw
      })
      const sheet = composeSpriteSheetRgba(
        framesData,
        width,
        height,
        opts.layout,
        opts.columns,
        opts.outerPadding,
        opts.innerPadding,
        ordered.map((f) => f.durationMs),
      )
      const scaled = scaleRgbaNearest(sheet.pixels, sheet.width, sheet.height, opts.scale)
      const blob = await encodePng(scaled.pixels, scaled.width, scaled.height)
      downloadBlob(blob, pngFilename(documentModel.meta.title, '-sheet'))
      if (opts.includeJson) {
        const json = buildSpriteSheetMetadataFormatted(
          opts.metadataFormat ?? 'pxlb',
          documentModel.meta.title,
          sheet.width,
          sheet.height,
          sheet.entries,
          opts.scale,
        )
        downloadBlob(
          new Blob([json], { type: 'application/json' }),
          exportFilename(`${documentModel.meta.title}-sheet`, 'json'),
        )
      }
      notify(translateActive('msg.exportedSheet', { count: framesData.length }))
    } catch (error) {
      notify(error instanceof Error ? error.message : translateActive('msg.sheetExportFailed'))
    }
  }

  async function handleExportGif(opts: GifExportOptions): Promise<void> {
    try {
      const startIdx = Math.max(0, opts.fromFrame - 1)
      const endIdx = Math.max(
        startIdx,
        Math.min(documentModel.frames.length - 1, opts.toFrame - 1),
      )
      const slice = documentModel.frames.slice(startIdx, endIdx + 1)
      const ordered = orderFramesByDirection(slice, opts.direction)
      const hasFx = hasActiveDocumentEffects(documentModel, postProcessing, true)
      const rawFrames = ordered.map((frame) => {
        let pixels = compositeDocument(documentModel, frame.id, { forExport: true })
        if (hasFx) {
          pixels = applyDocumentEffectStack(pixels, width, height, documentModel, postProcessing, {
            selectionMask: selection?.mask ?? null,
            quality: 'full',
            forExport: true,
          })
        }
        return {
          pixels,
          delayMs: Math.max(
            20,
            Math.round(frame.durationMs / Math.max(0.2, animationSpeedMultiplier)),
          ),
        }
      })
      const finalized = finalizeAnimatedFrames(
        rawFrames,
        width,
        height,
        opts.scale,
        opts.watermark ? applyWatermarkRgba : undefined,
      )
      const format = opts.format
      const label = format === 'apng' ? 'APNG' : format.toUpperCase()
      if (format === 'apng') {
        const bytes = await encodeApngAsync(finalized.frames, finalized.width, finalized.height, 1)
        downloadBlob(
          new Blob([new Uint8Array(bytes)], { type: animatedContainerMime(format) }),
          exportFilename(documentModel.meta.title, animatedContainerExtension(format)),
        )
      } else if (format === 'mov') {
        const bytes = encodeAnimatedMov(finalized.frames, finalized.width, finalized.height, 1)
        downloadBlob(
          new Blob([new Uint8Array(bytes)], { type: animatedContainerMime(format) }),
          exportFilename(documentModel.meta.title, animatedContainerExtension(format)),
        )
      } else if (isVideoContainerFormat(format)) {
        const bytes = await encodeAnimatedVideoAsync(
          finalized.frames,
          finalized.width,
          finalized.height,
          format,
          1,
        )
        downloadBlob(
          new Blob([new Uint8Array(bytes)], { type: animatedContainerMime(format) }),
          exportFilename(documentModel.meta.title, animatedContainerExtension(format)),
        )
      } else {
        const bytes = await encodeGifAsync(finalized.frames, finalized.width, finalized.height, 1)
        downloadBlob(
          new Blob([new Uint8Array(bytes)], { type: 'image/gif' }),
          exportFilename(documentModel.meta.title, 'gif'),
        )
      }
      notify(
        translateActive('msg.exportedAnimCommit', {
          label,
          count: ordered.length,
          unit:
            ordered.length === 1
              ? translateActive('msg.frameUnitSingle')
              : translateActive('msg.frameUnitPlural'),
          scale: opts.scale,
        }),
      )
    } catch (error) {
      notify(error instanceof Error ? error.message : translateActive('msg.animExportFailed'))
    }
  }

  function handleImportSpriteSheet(file: File, sliceW: number, sliceH: number): void {
    if (
      !Number.isFinite(sliceW) ||
      !Number.isFinite(sliceH) ||
      sliceW < 8 ||
      sliceH < 8 ||
      sliceW > CANVAS_MAX_EDGE_CEILING ||
      sliceH > CANVAS_MAX_EDGE_CEILING
    ) {
      notify(canvasLimitMessage(CANVAS_MAX_EDGE_CEILING))
      return
    }
    const url = URL.createObjectURL(file)
    const img = new Image()
    img.onload = () => {
      URL.revokeObjectURL(url)
      const cols = Math.max(1, Math.floor(img.naturalWidth / Math.max(1, sliceW)))
      const rows = Math.max(1, Math.floor(img.naturalHeight / Math.max(1, sliceH)))
      const c = document.createElement('canvas')
      c.width = sliceW
      c.height = sliceH
      const ctx = c.getContext('2d')
      if (!ctx) return
      let doc = createEditorDocument(
        sliceW,
        sliceH,
        file.name.replace(/\.[^.]+$/, ''),
      ).document
      const baseLayerId = doc.rootLayerIds[0]!
      const totalFrames = Math.min(64, cols * rows)
      for (let f = 1; f < totalFrames; f += 1) {
        doc = addFrame(doc)
      }
      for (let f = 0; f < totalFrames; f += 1) {
        const gx = f % cols
        const gy = Math.floor(f / cols)
        ctx.clearRect(0, 0, sliceW, sliceH)
        ctx.drawImage(img, gx * sliceW, gy * sliceH, sliceW, sliceH, 0, 0, sliceW, sliceH)
        const rgba = ctx.getImageData(0, 0, doc.canvas.width, doc.canvas.height).data
        const frame = doc.frames[f]!
        doc = quantizeRgbaIntoCel(
          doc,
          baseLayerId,
          rgba,
          doc.canvas.width,
          doc.canvas.height,
          frame.id,
        )
      }
      setHistory(createHistory({ document: doc, activeLayerId: baseLayerId }))
      void clearRecoverySnapshot()
      applyImmediateZoomPan(computeFitZoom(doc.canvas.width, doc.canvas.height), { x: 0, y: 0 })
      setExportModalOpen(false)
      notify(translateActive('msg.importedSheet', { count: totalFrames }))
    }
    img.onerror = () => {
      URL.revokeObjectURL(url)
      notify(translateActive('msg.decodeSheetFailed'))
    }
    img.src = url
  }

  function handleExportProjectJson(): void {
    const targetDoc = artworkStatsRef
      ? withDocumentStats(documentModel, artworkStatsRef.current)
      : documentModel
    const json = serializeDocument(targetDoc)
    const blob = new Blob([json], { type: 'application/json' })
    downloadBlob(blob, exportFilename(targetDoc.meta.title, 'pxlb.json'))
    notify(translateActive('msg.exportedPxlbBackup'))
  }

  async function handleExportPxtl(): Promise<void> {
    await flushTimelapseQueue(documentModel.id)
    const recorded = await loadTimelapseRecord(documentModel.id)
    let bytes: Uint8Array
    let recordedFrames = 1
    if (recorded !== null && recorded.frameCount > 0 && recorded.bytes.byteLength > 0) {
      bytes = recorded.bytes
      recordedFrames = recorded.frameCount
    } else {
      let raw = compositeDocument(documentModel, documentModel.activeFrameId)
      if (hasActiveDocumentEffects(documentModel, postProcessing)) {
        raw = applyDocumentEffectStack(raw, width, height, documentModel, postProcessing, {
          selectionMask: selection?.mask ?? null,
          quality: 'full',
        })
      }
      bytes = encodeTimelapse([
        { width, height, rgba: new Uint8Array(raw.buffer, raw.byteOffset, raw.byteLength) },
      ])
    }
    const body = new ArrayBuffer(bytes.byteLength)
    new Uint8Array(body).set(bytes)
    downloadBlob(new Blob([body]), exportFilename(documentModel.meta.title, 'pxtl'))
    notify(
      recordedFrames > 1
        ? translateActive('msg.exportedPxtlRec', { count: recordedFrames })
        : translateActive('msg.exportedPxtlSnap'),
    )
  }

  async function handleExportTimelapseVideo(opts: TimelapseVideoExportOptions): Promise<void> {
    try {
      await flushTimelapseQueue(documentModel.id)
      const recorded = await loadTimelapseRecord(documentModel.id)
      let sourceFrames: readonly TimelapseFrame[] = []
      if (recorded !== null && recorded.frameCount > 0 && recorded.bytes.byteLength > 0) {
        const decoded = decodeTimelapse(recorded.bytes)
        if (decoded.ok && decoded.frames.length > 0) {
          sourceFrames = decoded.frames
        }
      }
      if (sourceFrames.length === 0) {
        let fallback = compositeDocument(documentModel, documentModel.activeFrameId)
        if (hasActiveDocumentEffects(documentModel, postProcessing)) {
          fallback = applyDocumentEffectStack(
            fallback,
            width,
            height,
            documentModel,
            postProcessing,
            {
              selectionMask: selection?.mask ?? null,
              quality: 'full',
            },
          )
        }
        sourceFrames = [
          {
            width,
            height,
            rgba: new Uint8Array(fallback.buffer, fallback.byteOffset, fallback.byteLength),
          },
        ]
      }
      const encoded = await encodeTimelapseVideoAsync(
        sourceFrames,
        opts,
        opts.watermark ? applyWatermarkRgba : undefined,
      )
      const body = new ArrayBuffer(encoded.bytes.byteLength)
      new Uint8Array(body).set(encoded.bytes)
      downloadBlob(
        new Blob([body], { type: encoded.mime }),
        exportFilename(`${documentModel.meta.title}-timelapse`, encoded.extension),
      )
      const formatLabel = encoded.format === 'apng' ? 'APNG' : encoded.format.toUpperCase()
      notify(
        translateActive('msg.exportedTimelapse', {
          format: formatLabel,
          count: encoded.outputFrameCount,
          unit:
            encoded.outputFrameCount === 1
              ? translateActive('msg.frameUnitSingle')
              : translateActive('msg.frameUnitPlural'),
          fps: encoded.fps,
          speed: encoded.speedMultiplier,
          scale: opts.scale,
        }),
      )
    } catch (error) {
      notify(error instanceof Error ? error.message : translateActive('msg.timelapseVideoFailed'))
    }
  }

  function handleImportPxtlBytes(bytes: Uint8Array): void {
    setStatus(timelapseStatus(decodeTimelapse(bytes)))
  }

  function handleImportProjectJson(jsonText: string): void {
    const imported = deserializeDocument(jsonText)
    if (imported === null) {
      notify(translateActive('msg.invalidPxlbFile'))
      return
    }
    const fallbackLayer =
      imported.rootLayerIds[imported.rootLayerIds.length - 1] ?? imported.rootLayerIds[0]
    if (fallbackLayer === undefined) return
    setHistory(createHistory({ document: imported, activeLayerId: fallbackLayer }))
    void clearRecoverySnapshot()
    applyImmediateZoomPan(computeFitZoom(imported.canvas.width, imported.canvas.height), {
      x: 0,
      y: 0,
    })
    setSelection(null)
    notify(translateActive('msg.importedProject', { title: imported.meta.title }))
  }

  async function handleExportGlb(settingsOverride?: Project3DSettings): Promise<void> {
    if (!isThreeDEnabled()) return
    try {
      const { exportVolumetricDocumentToGlb } = await import('../three/export3d')
      const resolved = normalizeProject3DSettings(settingsOverride ?? documentModel.threeD)
      const targetDoc = documentModel.volumetric
        ? documentModel
        : enableVolumetricModeOnDocument(documentModel)
      const blob = await exportVolumetricDocumentToGlb(targetDoc, {
        roughness: resolved.roughness,
        metalness: resolved.metalness,
      })
      downloadBlob(blob, exportFilename(documentModel.meta.title, 'glb', '-3d'))
      notify(translateActive('msg.exportedGlb'))
    } catch (error) {
      notify(error instanceof Error ? error.message : translateActive('msg.glbExportFailed'))
    }
  }

  function handleExportProjectPackage(): void {
    const manifest = buildProjectExportManifest(documentModel)
    downloadBlob(
      new Blob([JSON.stringify(manifest, null, 2)], { type: 'application/json' }),
      exportFilename(documentModel.meta.title, 'export.json'),
    )
    const tiled = buildTiledMapJson(documentModel)
    if (tiled !== null) {
      downloadBlob(
        new Blob([tiled], { type: 'application/json' }),
        exportFilename(documentModel.meta.title, 'tmj'),
      )
    }
    notify('Exported the project manifest. A Tiled map is included when this project has a tilemap.')
  }

  async function handleExportGameReadyZip(): Promise<void> {
    try {
      const zipBytes = await exportDocumentGameReadyZip(documentModel)
      const body = new ArrayBuffer(zipBytes.byteLength)
      new Uint8Array(body).set(zipBytes)
      downloadBlob(
        new Blob([body], { type: 'application/zip' }),
        exportFilename(`${documentModel.meta.title}-game-assets`, 'zip'),
      )
      notify(translateActive('msg.exportedGameReadyZip'))
    } catch (error) {
      notify(error instanceof Error ? error.message : translateActive('msg.gameReadyZipFailed'))
    }
  }

  return {
    handleExport,
    handleExportScaledPng,
    handleExportActiveLayerPng,
    handleExportSpriteSheet,
    handleExportGif,
    handleExportGlb,
    handleImportSpriteSheet,
    handleExportProjectJson,
    handleExportProjectPackage,
    handleExportGameReadyZip,
    handleExportPxtl,
    handleExportTimelapseVideo,
    handleImportPxtlBytes,
    handleImportProjectJson,
  }
}
