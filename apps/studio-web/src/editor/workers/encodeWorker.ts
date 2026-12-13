import { encodeAnimatedApng, encodeConstantFpsApng } from '../animatedContainers'
import { encodeAnimatedGif, type GifFrameInput } from '../export'
import { encodeZipArchive, type ZipArchiveEntry } from '../formats'

export type EncodeWorkerRequest =
  | {
      readonly id: number
      readonly kind: 'gif'
      readonly payload: {
        readonly frames: readonly { readonly pixels: ArrayBuffer; readonly delayMs: number }[]
        readonly width: number
        readonly height: number
        readonly scale: number
      }
    }
  | {
      readonly id: number
      readonly kind: 'apng'
      readonly payload: {
        readonly frames: readonly { readonly pixels: ArrayBuffer; readonly delayMs: number }[]
        readonly width: number
        readonly height: number
        readonly scale: number
      }
    }
  | {
      readonly id: number
      readonly kind: 'constantApng'
      readonly payload: {
        readonly frames: readonly ArrayBuffer[]
        readonly width: number
        readonly height: number
        readonly fps: number
        readonly scale: number
      }
    }
  | {
      readonly id: number
      readonly kind: 'zip'
      readonly payload: {
        readonly entries: readonly { readonly name: string; readonly data: ArrayBuffer }[]
      }
    }

export type EncodeWorkerResponse =
  | {
      readonly id: number
      readonly ok: true
      readonly buffer: ArrayBuffer
    }
  | {
      readonly id: number
      readonly ok: false
      readonly error: string
    }

function handleWorkerRequest(req: EncodeWorkerRequest): Uint8Array {
  if (req.kind === 'gif') {
    const frames: GifFrameInput[] = req.payload.frames.map((f) => ({
      pixels: new Uint8ClampedArray(f.pixels),
      delayMs: f.delayMs,
    }))
    return encodeAnimatedGif(frames, req.payload.width, req.payload.height, req.payload.scale)
  }
  if (req.kind === 'apng') {
    const frames: GifFrameInput[] = req.payload.frames.map((f) => ({
      pixels: new Uint8ClampedArray(f.pixels),
      delayMs: f.delayMs,
    }))
    return encodeAnimatedApng(frames, req.payload.width, req.payload.height, req.payload.scale)
  }
  if (req.kind === 'constantApng') {
    const frames = req.payload.frames.map((buf) => new Uint8ClampedArray(buf))
    return encodeConstantFpsApng(
      frames,
      req.payload.width,
      req.payload.height,
      req.payload.fps,
      req.payload.scale,
    )
  }
  const entries: ZipArchiveEntry[] = req.payload.entries.map((entry) => ({
    name: entry.name,
    data: new Uint8Array(entry.data),
  }))
  return encodeZipArchive(entries)
}

const workerScope = globalThis as unknown as {
  onmessage: ((event: MessageEvent<EncodeWorkerRequest>) => void) | null
  postMessage: (message: EncodeWorkerResponse, transfer?: Transferable[]) => void
}

workerScope.onmessage = (event: MessageEvent<EncodeWorkerRequest>) => {
  const req = event.data
  try {
    const bytes = handleWorkerRequest(req)
    const buffer =
      bytes.byteOffset === 0 && bytes.byteLength === bytes.buffer.byteLength
        ? (bytes.buffer as ArrayBuffer)
        : bytes.slice().buffer
    workerScope.postMessage({ id: req.id, ok: true, buffer }, [buffer])
  } catch (err) {
    workerScope.postMessage({
      id: req.id,
      ok: false,
      error: err instanceof Error ? err.message : 'Worker encoding failed',
    })
  }
}
