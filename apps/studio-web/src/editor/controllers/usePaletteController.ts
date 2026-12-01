import type { EditorSnapshot } from '../model'
import type { PaletteArrangement, ProjectDocument } from '@pxlb/document'
import {
  applyPalettePlacementToDocument,
  reorderPaletteWithRemap,
  replaceDocumentPalette,
  resolveColorIndex,
  sortPaletteColors,
} from '../model'
import { downloadBlob, encodePalettePngBlob, exportFilename } from '../export'
import { decodePxBinary } from '../pxFormat'
import {
  decodeAsepritePalette,
  exportGplPalette,
  exportPalPalette,
  extractPaletteFromRgba,
} from '../formats'
import {
  parsePaletteFileText,
  reduceDocumentPalette,
  removeUnusedPaletteColors,
} from '../pixquareTools'
import { translateActive } from '../locale'

export interface UsePaletteControllerParams {
  readonly documentModel: ProjectDocument
  readonly activeColor: string
  readonly commitDocument: (next: EditorSnapshot | ProjectDocument, label: string) => void
  readonly notify: (message: string) => void
}

export function usePaletteController({
  documentModel,
  activeColor,
  commitDocument,
  notify,
}: UsePaletteControllerParams) {
  function handleAddActiveToPalette(): void {
    const res = resolveColorIndex(documentModel, activeColor)
    if (res === null) {
      notify(translateActive('msg.paletteFullMax'))
      return
    }
    if (res.document !== documentModel) {
      commitDocument(
        res.document,
        translateActive('msg.addedColorToPalette', { hex: activeColor.toUpperCase() }),
      )
    } else {
      notify(translateActive('msg.alreadyInPalette', { hex: activeColor.toUpperCase() }))
    }
  }

  function handleRemovePaletteColor(index: number): void {
    if (index <= 0 || documentModel.palette.colors.length <= 2) return
    const colors = documentModel.palette.colors.filter((_, i) => i !== index)
    commitDocument(
      replaceDocumentPalette(documentModel, colors, { preservePlacement: true }),
      translateActive('msg.removedPaletteColor'),
    )
  }

  function handleSortPalette(mode: 'hue' | 'luminance' | 'chroma'): void {
    const sorted = sortPaletteColors(documentModel.palette.colors, mode)
    let doc = documentModel
    for (let targetIdx = 1; targetIdx < sorted.length; targetIdx += 1) {
      const desiredColor = sorted[targetIdx]!
      const currentIdx = doc.palette.colors.indexOf(desiredColor)
      if (currentIdx > 0 && currentIdx !== targetIdx) {
        doc = reorderPaletteWithRemap(doc, currentIdx, targetIdx)
      }
    }
    commitDocument(doc, translateActive('msg.sortedPaletteBy', { mode }))
  }

  function handleBatchRemoveColors(indices: readonly number[]): void {
    const dropSet = new Set(indices.filter((i) => i > 0))
    if (dropSet.size === 0) return
    const nextColors = documentModel.palette.colors.filter((_, i) => !dropSet.has(i))
    if (nextColors.length === 0) return
    const ensured = nextColors.length === 1 ? [nextColors[0]!, activeColor] : nextColors
    commitDocument(
      replaceDocumentPalette(documentModel, ensured, { preservePlacement: true }),
      translateActive('msg.removedPaletteSwatches', { count: dropSet.size }),
    )
  }

  function handleExportHexPalette(): void {
    const content = documentModel.palette.colors.map((c) => c.replace('#', '')).join('\n')
    const blob = new Blob([content], { type: 'text/plain' })
    downloadBlob(blob, exportFilename(documentModel.meta.title, 'hex'))
    notify(translateActive('msg.exportedHex'))
  }

  async function handleExportPalette(format: 'hex' | 'gpl' | 'pal' | 'png'): Promise<void> {
    if (format === 'hex') {
      handleExportHexPalette()
      return
    }
    if (format === 'gpl') {
      const text = exportGplPalette(documentModel.palette.colors, documentModel.meta.title)
      downloadBlob(
        new Blob([text], { type: 'text/plain' }),
        exportFilename(documentModel.meta.title, 'gpl'),
      )
      notify(translateActive('msg.exportedGpl'))
      return
    }
    if (format === 'pal') {
      const text = exportPalPalette(documentModel.palette.colors)
      downloadBlob(
        new Blob([text], { type: 'text/plain' }),
        exportFilename(documentModel.meta.title, 'pal'),
      )
      notify(translateActive('msg.exportedPal'))
      return
    }
    const blob = await encodePalettePngBlob(documentModel.palette.colors)
    downloadBlob(blob, exportFilename(`${documentModel.meta.title}-palette`, 'png'))
    notify(translateActive('msg.exportedPalettePng'))
  }

  function handleImportPaletteFile(file: File): void {
    const lower = file.name.toLowerCase()
    const baseName = file.name.replace(/\.[^.]+$/, '') || 'Imported'
    if (lower.endsWith('.ase') || lower.endsWith('.aseprite')) {
      void file.arrayBuffer().then((buf) => {
        const cols = decodeAsepritePalette(new Uint8Array(buf))
        if (cols.length === 0) {
          notify(translateActive('msg.noPaletteFound', { name: file.name }))
          return
        }
        commitDocument(
          replaceDocumentPalette(documentModel, cols, { preservePlacement: false }),
          translateActive('msg.importedPaletteName', { name: baseName }),
        )
      })
      return
    }
    if (lower.endsWith('.px') || lower.endsWith('.pxsq')) {
      void file.arrayBuffer().then((buf) => {
        try {
          const decoded = decodePxBinary(new Uint8Array(buf), file.name)
          const importedDoc =
            decoded.palette.arrangement === 'anywhere'
              ? applyPalettePlacementToDocument(
                  replaceDocumentPalette(documentModel, decoded.palette.colors, {
                    preservePlacement: false,
                  }),
                  {
                    arrangement: 'anywhere',
                    columns: decoded.palette.columns,
                    layoutSlots: decoded.palette.layoutSlots,
                  },
                )
              : replaceDocumentPalette(documentModel, decoded.palette.colors, {
                  preservePlacement: false,
                })
          commitDocument(importedDoc, translateActive('msg.importedPaletteName', { name: baseName }))
        } catch {
          notify(translateActive('msg.couldNotReadPalette', { name: file.name }))
        }
      })
      return
    }
    if (
      lower.endsWith('.png') ||
      lower.endsWith('.jpg') ||
      lower.endsWith('.jpeg') ||
      lower.endsWith('.webp')
    ) {
      const url = URL.createObjectURL(file)
      const img = new Image()
      img.onload = () => {
        URL.revokeObjectURL(url)
        const c = document.createElement('canvas')
        c.width = Math.max(1, img.naturalWidth)
        c.height = Math.max(1, img.naturalHeight)
        const ctx = c.getContext('2d')
        if (!ctx) return
        ctx.drawImage(img, 0, 0)
        const rgba = ctx.getImageData(0, 0, c.width, c.height).data
        const extracted = extractPaletteFromRgba(rgba, c.width, c.height, 256)
        if (extracted.length === 0) {
          notify(translateActive('msg.noOpaqueColorsFound', { name: file.name }))
          return
        }
        commitDocument(
          replaceDocumentPalette(documentModel, extracted, { preservePlacement: false }),
          translateActive('msg.extractedColorsCommit', { count: extracted.length }),
        )
      }
      img.onerror = () => {
        URL.revokeObjectURL(url)
        notify(translateActive('msg.decodeImageFailed', { name: file.name }))
      }
      img.src = url
      return
    }
    void file.text().then((txt) => {
      const parsed = parsePaletteFileText(txt, file.name)
      if (parsed.length === 0) {
        notify(translateActive('msg.noColorsFound', { name: file.name }))
        return
      }
      commitDocument(
        replaceDocumentPalette(documentModel, parsed, { preservePlacement: false }),
        translateActive('msg.loadedPaletteCommit', { name: baseName }),
      )
    })
  }

  function handleLoadPalettePreset(presetColors: readonly string[], name: string): void {
    commitDocument(
      replaceDocumentPalette(documentModel, presetColors, { preservePlacement: false }),
      translateActive('msg.loadedPaletteCommit', { name }),
    )
  }

  function handleAppendPaletteColors(extra: readonly string[], label: string): void {
    let doc = documentModel
    for (const hex of extra) {
      const res = resolveColorIndex(doc, hex)
      if (res !== null) doc = res.document
    }
    commitDocument(doc, label)
  }

  function handleReducePaletteColors(target: number): void {
    commitDocument(
      reduceDocumentPalette(documentModel, target),
      translateActive('msg.reducedPaletteCommit', { count: target }),
    )
  }

  function handleRemoveUnusedPaletteColors(): void {
    commitDocument(
      removeUnusedPaletteColors(documentModel),
      translateActive('msg.removedUnusedPalette'),
    )
  }

  function handleClearPalette(): void {
    commitDocument(
      replaceDocumentPalette(documentModel, ['#ffffff', activeColor], {
        preservePlacement: false,
      }),
      translateActive('msg.clearedPaletteSwatches'),
    )
  }

  function handleApplyPalettePlacement(
    next: {
      readonly arrangement: PaletteArrangement
      readonly columns: number
      readonly layoutSlots?: readonly (string | null)[] | undefined
    },
    label?: string,
  ): void {
    const updated = applyPalettePlacementToDocument(documentModel, next)
    commitDocument(
      updated,
      label ??
        (next.arrangement === 'anywhere'
          ? translateActive('msg.palettePlacementAnywhere', { cols: next.columns })
          : translateActive('msg.palettePlacementPacked')),
    )
  }

  return {
    handleAddActiveToPalette,
    handleRemovePaletteColor,
    handleSortPalette,
    handleBatchRemoveColors,
    handleExportHexPalette,
    handleExportPalette,
    handleImportPaletteFile,
    handleLoadPalettePreset,
    handleAppendPaletteColors,
    handleReducePaletteColors,
    handleRemoveUnusedPaletteColors,
    handleClearPalette,
    handleApplyPalettePlacement,
  }
}
