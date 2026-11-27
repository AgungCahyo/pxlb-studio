import type { ReferenceFrameData } from '@pxlb/document'
import { encodeRgbaToBase64 } from './model'

function drawFitToCanvas(
  source: CanvasImageSource,
  srcW: number,
  srcH: number,
  targetW: number,
  targetH: number,
): ReferenceFrameData | null {
  const canvas = document.createElement('canvas')
  canvas.width = targetW
  canvas.height = targetH
  const ctx = canvas.getContext('2d')
  if (ctx === null) return null
  ctx.imageSmoothingEnabled = false
  ctx.clearRect(0, 0, targetW, targetH)

  const scale = Math.min(targetW / Math.max(1, srcW), targetH / Math.max(1, srcH))
  const drawW = Math.max(1, Math.round(srcW * scale))
  const drawH = Math.max(1, Math.round(srcH * scale))
  const dx = Math.floor((targetW - drawW) / 2)
  const dy = Math.floor((targetH - drawH) / 2)
  ctx.drawImage(source, dx, dy, drawW, drawH)

  const imageData = ctx.getImageData(0, 0, targetW, targetH)
  return {
    width: targetW,
    height: targetH,
    dataUrl: canvas.toDataURL('image/png'),
    rgbaBase64: encodeRgbaToBase64(imageData.data),
  }
}

interface BrowserImageDecoder {
  readonly tracks: { readonly selectedTrack?: { readonly frameCount: number } }
  decode(options: { readonly frameIndex: number }): Promise<{ readonly image: CanvasImageSource & { readonly displayWidth?: number; readonly displayHeight?: number; close(): void } }>
  close(): void
}

type ImageDecoderCtor = new (init: { readonly data: ArrayBuffer; readonly type: string }) => BrowserImageDecoder

export async function decodeImageFileToReferenceFrames(
  file: File,
  canvasWidth: number,
  canvasHeight: number,
): Promise<ReferenceFrameData[]> {
  const isGif = file.type === 'image/gif' || file.name.toLowerCase().endsWith('.gif')
  const MaybeImageDecoder = (globalThis as { ImageDecoder?: ImageDecoderCtor }).ImageDecoder

  if (isGif && typeof MaybeImageDecoder === 'function') {
    try {
      const buffer = await file.arrayBuffer()
      const decoder = new MaybeImageDecoder({ data: buffer, type: 'image/gif' })
      const frameCount = Math.min(64, Math.max(1, decoder.tracks.selectedTrack?.frameCount ?? 1))
      const frames: ReferenceFrameData[] = []
      for (let i = 0; i < frameCount; i += 1) {
        const res = await decoder.decode({ frameIndex: i })
        const img = res.image
        const w = img.displayWidth ?? canvasWidth
        const h = img.displayHeight ?? canvasHeight
        const fitted = drawFitToCanvas(img, w, h, canvasWidth, canvasHeight)
        img.close()
        if (fitted !== null) frames.push(fitted)
      }
      decoder.close()
      if (frames.length > 0) return frames
    } catch {
      // Fall through to standard Image decoding
    }
  }

  return new Promise<ReferenceFrameData[]>((resolve) => {
    const url = URL.createObjectURL(file)
    const img = new Image()
    img.onload = () => {
      const frame = drawFitToCanvas(
        img,
        img.naturalWidth || canvasWidth,
        img.naturalHeight || canvasHeight,
        canvasWidth,
        canvasHeight,
      )
      URL.revokeObjectURL(url)
      resolve(frame !== null ? [frame] : [])
    }
    img.onerror = () => {
      URL.revokeObjectURL(url)
      resolve([])
    }
    img.src = url
  })
}
