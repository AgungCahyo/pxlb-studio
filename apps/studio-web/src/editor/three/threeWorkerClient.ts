import * as THREE from 'three'
import type { ProjectDocument } from '@pxlb/document'
import {
  assembleGroupFromSnapshotResults,
  buildSnapshotsForLayerSpecs,
  prepareDocumentLayerSpecs,
  type ThreeGenerationOptions,
} from './geometryBuilder'
import type { ThreeWorkerBuildRequest, ThreeWorkerBuildResponse } from './threeWorker'

export interface AsyncModelBuildResult {
  readonly group: THREE.Group
  readonly compositePixels: Uint8ClampedArray
}

interface PendingJob {
  readonly resolve: (res: ThreeWorkerBuildResponse['results'] | null) => void
  readonly reject: (err: Error) => void
}

let sharedWorker: Worker | null = null
let workerFailed = false
let nextRequestId = 1
const pendingJobs = new Map<number, PendingJob>()

function getWorker(): Worker | null {
  if (workerFailed || typeof Worker === 'undefined') return null
  if (sharedWorker !== null) return sharedWorker
  try {
    const w = new Worker(new URL('./threeWorker.ts', import.meta.url), { type: 'module' })
    w.onmessage = (event: MessageEvent<ThreeWorkerBuildResponse>) => {
      const { requestId, results, error } = event.data
      const job = pendingJobs.get(requestId)
      if (!job) return
      pendingJobs.delete(requestId)
      if (error) {
        job.reject(new Error(error))
      } else {
        job.resolve(results ?? null)
      }
    }
    w.onerror = () => {
      workerFailed = true
      for (const [, job] of pendingJobs) {
        job.resolve(null)
      }
      pendingJobs.clear()
      sharedWorker?.terminate()
      sharedWorker = null
    }
    sharedWorker = w
    return w
  } catch {
    workerFailed = true
    return null
  }
}

export async function buildDocument3DModelAsync(
  documentModel: ProjectDocument,
  frameId: string,
  options: ThreeGenerationOptions,
  compositeOverride: Uint8ClampedArray | undefined,
  signal?: { readonly cancelled: boolean },
): Promise<AsyncModelBuildResult | null> {
  const { width, height } = documentModel.canvas
  const { specs, compositePixels } = prepareDocumentLayerSpecs(
    documentModel,
    frameId,
    options,
    compositeOverride,
  )
  if (signal?.cancelled) return null

  const worker = getWorker()
  if (worker) {
    const requestId = nextRequestId++
    try {
      const results = await new Promise<ThreeWorkerBuildResponse['results'] | null>((resolve, reject) => {
        pendingJobs.set(requestId, { resolve, reject })
        const payload: ThreeWorkerBuildRequest = {
          requestId,
          specs,
          width,
          height,
          options,
        }
        worker.postMessage(payload)
      })
      if (signal?.cancelled) return null
      if (results) {
        const group = assembleGroupFromSnapshotResults(results, specs, width, height, options)
        return { group, compositePixels }
      }
    } catch {
      if (signal?.cancelled) return null
    }
  }

  if (signal?.cancelled) return null
  const fallbackResults = buildSnapshotsForLayerSpecs(specs, width, height, options, true)
  const group = assembleGroupFromSnapshotResults(fallbackResults, specs, width, height, options)
  return { group, compositePixels }
}
