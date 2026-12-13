import { encodeAnimatedApng, encodeConstantFpsApng } from '../animatedContainers'
import { encodeAnimatedGif, type GifFrameInput } from '../export'
import { encodeZipArchive, type ZipArchiveEntry } from '../formats'
import type { EncodeWorkerRequest, EncodeWorkerResponse } from './encodeWorker'

interface PendingTask {
  readonly resolve: (bytes: Uint8Array) => void
  readonly reject: (err: Error) => void
}

let sharedWorker: Worker | null = null
let workerFailed = false
let nextRequestId = 1
const pendingTasks = new Map<number, PendingTask>()

function getEncodeWorker(): Worker | null {
  if (workerFailed || typeof Worker === 'undefined') return null
  if (sharedWorker !== null) return sharedWorker
  try {
    const worker = new Worker(new URL('./encodeWorker.ts', import.meta.url), {
      type: 'module',
    })
    worker.onmessage = (event: MessageEvent<EncodeWorkerResponse>) => {
      const res = event.data
      const pending = pendingTasks.get(res.id)
      if (!pending) return
      pendingTasks.delete(res.id)
      if (res.ok) {
        pending.resolve(new Uint8Array(res.buffer))
      } else {
        pending.reject(new Error(res.error))
      }
    }
    worker.onerror = () => {
      workerFailed = true
      sharedWorker = null
      for (const [id, pending] of pendingTasks.entries()) {
        pendingTasks.delete(id)
        pending.reject(new Error('Worker encoding interrupted'))
      }
      worker.terminate()
    }
    sharedWorker = worker
    return worker
  } catch {
    workerFailed = true
    return null
  }
}

function copyToTransferBuffer(bytes: Uint8Array | Uint8ClampedArray): ArrayBuffer {
  const copy = new Uint8Array(bytes.byteLength)
  copy.set(new Uint8Array(bytes.buffer, bytes.byteOffset, bytes.byteLength))
  return copy.buffer
}

function runWorkerRequest(
  request: EncodeWorkerRequest,
  transfers: Transferable[],
  fallback: () => Uint8Array,
): Promise<Uint8Array> {
  const worker = getEncodeWorker()
  if (worker === null) {
    return Promise.resolve().then(fallback)
  }
  return new Promise<Uint8Array>((resolve, reject) => {
    pendingTasks.set(request.id, { resolve, reject })
    try {
      worker.postMessage(request, transfers)
    } catch {
      pendingTasks.delete(request.id)
      resolve(fallback())
    }
  }).catch(() => fallback())
}

export function encodeGifAsync(
  frames: readonly GifFrameInput[],
  width: number,
  height: number,
  scale = 1,
): Promise<Uint8Array> {
  const id = nextRequestId++
  const cloned = frames.map((f) => ({
    pixels: copyToTransferBuffer(f.pixels),
    delayMs: f.delayMs,
  }))
  const req: EncodeWorkerRequest = {
    id,
    kind: 'gif',
    payload: { frames: cloned, width, height, scale },
  }
  return runWorkerRequest(
    req,
    cloned.map((c) => c.pixels),
    () => encodeAnimatedGif(frames, width, height, scale),
  )
}

export function encodeApngAsync(
  frames: readonly GifFrameInput[],
  width: number,
  height: number,
  scale = 1,
): Promise<Uint8Array> {
  const id = nextRequestId++
  const cloned = frames.map((f) => ({
    pixels: copyToTransferBuffer(f.pixels),
    delayMs: f.delayMs,
  }))
  const req: EncodeWorkerRequest = {
    id,
    kind: 'apng',
    payload: { frames: cloned, width, height, scale },
  }
  return runWorkerRequest(
    req,
    cloned.map((c) => c.pixels),
    () => encodeAnimatedApng(frames, width, height, scale),
  )
}

export function encodeConstantFpsApngAsync(
  frames: readonly Uint8ClampedArray[],
  width: number,
  height: number,
  fps: number,
  scale = 1,
): Promise<Uint8Array> {
  const id = nextRequestId++
  const cloned = frames.map((f) => copyToTransferBuffer(f))
  const req: EncodeWorkerRequest = {
    id,
    kind: 'constantApng',
    payload: { frames: cloned, width, height, fps, scale },
  }
  return runWorkerRequest(req, cloned, () =>
    encodeConstantFpsApng(frames, width, height, fps, scale),
  )
}

export function encodeZipAsync(entries: readonly ZipArchiveEntry[]): Promise<Uint8Array> {
  const id = nextRequestId++
  const cloned = entries.map((entry) => ({
    name: entry.name,
    data: copyToTransferBuffer(entry.data),
  }))
  const req: EncodeWorkerRequest = {
    id,
    kind: 'zip',
    payload: { entries: cloned },
  }
  return runWorkerRequest(
    req,
    cloned.map((c) => c.data),
    () => encodeZipArchive(entries),
  )
}
