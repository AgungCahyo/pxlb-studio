import {
  buildSnapshotsForLayerSpecs,
  collectTransferableBuffersFromResults,
  type BuiltLayerSpec,
  type ThreeGenerationOptions,
} from './snapshotBuilder'

export interface ThreeWorkerBuildRequest {
  readonly requestId: number
  readonly specs: readonly BuiltLayerSpec[]
  readonly width: number
  readonly height: number
  readonly options: ThreeGenerationOptions
}

export interface ThreeWorkerBuildResponse {
  readonly requestId: number
  readonly results?: ReturnType<typeof buildSnapshotsForLayerSpecs>
  readonly error?: string
}

const workerScope = self as unknown as {
  onmessage: ((ev: MessageEvent<ThreeWorkerBuildRequest>) => void) | null
  postMessage: (msg: ThreeWorkerBuildResponse, transfer?: Transferable[]) => void
}

workerScope.onmessage = (event: MessageEvent<ThreeWorkerBuildRequest>) => {
  const { requestId, specs, width, height, options } = event.data
  try {
    const results = buildSnapshotsForLayerSpecs(specs, width, height, options, false)
    const transferables = collectTransferableBuffersFromResults(results)
    workerScope.postMessage({ requestId, results }, transferables)
  } catch (err) {
    workerScope.postMessage({
      requestId,
      error: err instanceof Error ? err.message : 'Three worker build failed',
    })
  }
}
