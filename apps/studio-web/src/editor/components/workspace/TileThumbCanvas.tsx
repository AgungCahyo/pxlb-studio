import { useEffect, useRef } from 'react'
import type { Id, ProjectDocument, TileRotation } from '@pxlb/document'
import { resolveTileCanvas } from '../../tilemap/tileBitmapCache'

export interface TileThumbCanvasProps {
  readonly doc: ProjectDocument
  readonly tilesetId: Id
  readonly tileId: Id
  readonly flipX?: boolean
  readonly flipY?: boolean
  readonly rotation?: TileRotation
  readonly transpose?: boolean
  readonly alternativeId?: Id
  readonly size?: number
  readonly className?: string
}

export function TileThumbCanvas({
  doc,
  tilesetId,
  tileId,
  flipX = false,
  flipY = false,
  rotation = 0,
  transpose = false,
  alternativeId,
  size = 36,
  className,
}: TileThumbCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null)

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return
    const resolved = resolveTileCanvas(
      doc,
      tilesetId,
      tileId,
      flipX,
      flipY,
      rotation,
      transpose,
      alternativeId,
    )
    const sourceCanvas = resolved?.canvas ?? null
    ctx.clearRect(0, 0, canvas.width, canvas.height)
    if (!sourceCanvas) return
    ctx.imageSmoothingEnabled = false

    const scale = Math.min(canvas.width / Math.max(1, sourceCanvas.width), canvas.height / Math.max(1, sourceCanvas.height))
    const drawW = Math.max(1, Math.round(sourceCanvas.width * scale))
    const drawH = Math.max(1, Math.round(sourceCanvas.height * scale))
    const dx = Math.floor((canvas.width - drawW) / 2)
    const dy = Math.floor((canvas.height - drawH) / 2)
    ctx.drawImage(sourceCanvas, 0, 0, sourceCanvas.width, sourceCanvas.height, dx, dy, drawW, drawH)
  }, [doc, tilesetId, tileId, flipX, flipY, rotation, transpose, alternativeId, size])

  return (
    <canvas
      ref={canvasRef}
      width={size}
      height={size}
      className={className ? `tile-thumb-canvas ${className}` : 'tile-thumb-canvas'}
      aria-hidden="true"
    />
  )
}
