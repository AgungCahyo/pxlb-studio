import {
  TIMELAPSE_FRAME_SIGNATURE,
  appendTimelapseFrame,
  encodeTimelapseFrame,
  type TimelapseFrame,
} from './pxtl'
import {
  clearAllTimelapseIdbRecords,
  deleteTimelapseIdbRecord,
  listTimelapseIdbRecords,
  readTimelapseIdbRecord,
  writeTimelapseIdbRecord,
  type RawTimelapseIdbRecord,
} from './storage'

export type { RawTimelapseIdbRecord as StoredTimelapseRecord }

export const MAX_TIMELAPSE_FRAMES_PER_PROJECT = 5000
export const MAX_TIMELAPSE_BYTES_PER_PROJECT = 32 * 1024 * 1024

export interface TimelapseProjectStats {
  readonly projectId: string
  readonly frameCount: number
  readonly byteLength: number
  readonly width: number
  readonly height: number
  readonly updatedAt: string
}

export interface TimelapseStorageStats {
  readonly projectCount: number
  readonly totalFrames: number
  readonly totalBytes: number
  readonly byProjectId: Readonly<Record<string, TimelapseProjectStats>>
}

export const EMPTY_TIMELAPSE_STATS: TimelapseStorageStats = {
  projectCount: 0,
  totalFrames: 0,
  totalBytes: 0,
  byProjectId: {},
}

export interface TimelapseCaptureOptions {
  readonly maxFrames?: number
  readonly maxBytes?: number
  readonly force?: boolean
}

export interface TimelapseCaptureResult {
  readonly recorded: boolean
  readonly skippedReason?: 'unchanged' | 'frame-limit' | 'byte-limit' | 'stale' | 'quota'
  readonly quotaExceeded?: boolean
  readonly record?: RawTimelapseIdbRecord
}

export type ExternalSourceFormat = 'aseprite' | 'psd' | null

export function normalizeTimelapseEnabled(value: unknown): boolean {
  return value !== false
}

export function isTimelapseSessionEligible(
  timelapseEnabled: boolean,
  externalSourceFormat: ExternalSourceFormat,
): boolean {
  return timelapseEnabled && externalSourceFormat === null
}

export function formatTimelapseBytes(bytes: number): string {
  const safe = Number.isFinite(bytes) && bytes > 0 ? bytes : 0
  if (safe < 1024) return `${Math.round(safe)} B`
  if (safe < 1024 * 1024) return `${(safe / 1024).toFixed(1)} KB`
  return `${(safe / (1024 * 1024)).toFixed(2)} MB`
}

export function hashRgbaComposite(width: number, height: number, rgba: Uint8Array): string {
  let h1 = 0x811c9dc5
  let h2 = 0x9e3779b1
  for (let i = 0; i < rgba.length; i += 1) {
    const byte = rgba[i] ?? 0
    h1 ^= byte
    h1 = Math.imul(h1, 0x01000193) >>> 0
    h2 = Math.imul(h2 ^ (byte + (i & 0xff)), 0x85ebca6b) >>> 0
  }
  return `${width}x${height}:${h1.toString(16)}:${h2.toString(16)}`
}

export function scanTimelapseHeaderSummary(bytes: Uint8Array): {
  readonly ok: boolean
  readonly frameCount: number
  readonly width: number
  readonly height: number
} {
  if (bytes.length === 0) {
    return { ok: false, frameCount: 0, width: 0, height: 0 }
  }
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  let offset = 0
  let frameCount = 0
  let firstWidth = 0
  let firstHeight = 0
  while (offset < bytes.length) {
    if (bytes.length - offset < 16) {
      return { ok: false, frameCount, width: firstWidth, height: firstHeight }
    }
    const signature = view.getUint32(offset, true)
    if (signature !== TIMELAPSE_FRAME_SIGNATURE) {
      return { ok: false, frameCount, width: firstWidth, height: firstHeight }
    }
    const width = view.getUint32(offset + 4, true)
    const height = view.getUint32(offset + 8, true)
    const compressedLength = view.getUint32(offset + 12, true)
    if (compressedLength === 0 || offset + 16 + compressedLength > bytes.length) {
      return { ok: false, frameCount, width: firstWidth, height: firstHeight }
    }
    if (frameCount === 0) {
      firstWidth = width
      firstHeight = height
    }
    frameCount += 1
    offset += 16 + compressedLength
  }
  return { ok: frameCount > 0, frameCount, width: firstWidth, height: firstHeight }
}

export function appendCompositeFrameToRecord(
  existing: RawTimelapseIdbRecord | null,
  projectId: string,
  frame: TimelapseFrame,
  options: TimelapseCaptureOptions = {},
): TimelapseCaptureResult {
  const maxFrames = options.maxFrames ?? MAX_TIMELAPSE_FRAMES_PER_PROJECT
  const maxBytes = options.maxBytes ?? MAX_TIMELAPSE_BYTES_PER_PROJECT
  const frameHash = hashRgbaComposite(frame.width, frame.height, frame.rgba)

  if (options.force !== true && existing !== null && existing.lastHash === frameHash) {
    return { recorded: false, skippedReason: 'unchanged', record: existing }
  }

  if (existing !== null && existing.frameCount >= maxFrames) {
    return { recorded: false, skippedReason: 'frame-limit', record: existing }
  }

  const nextBytes =
    existing !== null && existing.bytes.length > 0
      ? appendTimelapseFrame(existing.bytes, frame)
      : encodeTimelapseFrame(frame)

  if (nextBytes.byteLength > maxBytes) {
    return {
      recorded: false,
      skippedReason: 'byte-limit',
      ...(existing !== null ? { record: existing } : {}),
    }
  }

  const nextRecord: RawTimelapseIdbRecord = {
    projectId,
    bytes: nextBytes,
    frameCount: (existing?.frameCount ?? 0) + 1,
    width: existing !== null && existing.frameCount > 0 ? existing.width : frame.width,
    height: existing !== null && existing.frameCount > 0 ? existing.height : frame.height,
    byteLength: nextBytes.byteLength,
    lastHash: frameHash,
    updatedAt: new Date().toISOString(),
  }

  return { recorded: true, record: nextRecord }
}

// In-memory store serves both as fast fallback when IndexedDB is unavailable (Node/Vitest)
// and as an immediate mirror for single-session reads if IDB writes fail gracefully.
const memoryTimelapseStore = new Map<string, RawTimelapseIdbRecord>()
const projectQueueMap = new Map<string, Promise<unknown>>()
let globalStorageEpoch = 0
const projectEpochMap = new Map<string, number>()

export function resetTimelapseMemoryCache(): void {
  memoryTimelapseStore.clear()
  projectQueueMap.clear()
  projectEpochMap.clear()
  globalStorageEpoch = 0
}

function summarizeRecords(records: readonly RawTimelapseIdbRecord[]): TimelapseStorageStats {
  let totalFrames = 0
  let totalBytes = 0
  const byProjectId: Record<string, TimelapseProjectStats> = {}
  for (const record of records) {
    if (record.frameCount <= 0 || record.byteLength <= 0) continue
    totalFrames += record.frameCount
    totalBytes += record.byteLength
    byProjectId[record.projectId] = {
      projectId: record.projectId,
      frameCount: record.frameCount,
      byteLength: record.byteLength,
      width: record.width,
      height: record.height,
      updatedAt: record.updatedAt,
    }
  }
  return {
    projectCount: Object.keys(byProjectId).length,
    totalFrames,
    totalBytes,
    byProjectId,
  }
}

export async function loadTimelapseRecord(
  projectId: string,
): Promise<RawTimelapseIdbRecord | null> {
  const { available, record } = await readTimelapseIdbRecord(projectId)
  if (available) {
    if (record !== null) {
      memoryTimelapseStore.set(projectId, record)
      return record
    }
    memoryTimelapseStore.delete(projectId)
    return null
  }
  return memoryTimelapseStore.get(projectId) ?? null
}

export async function listTimelapseStorageStats(): Promise<TimelapseStorageStats> {
  const { available, records } = await listTimelapseIdbRecords()
  if (available) {
    memoryTimelapseStore.clear()
    for (const r of records) {
      memoryTimelapseStore.set(r.projectId, r)
    }
    return summarizeRecords(records)
  }
  return summarizeRecords(Array.from(memoryTimelapseStore.values()))
}

export async function flushTimelapseQueue(projectId?: string): Promise<void> {
  if (projectId !== undefined) {
    const pending = projectQueueMap.get(projectId)
    if (pending !== undefined) {
      await pending.catch(() => undefined)
    }
    return
  }
  const allPending = Array.from(projectQueueMap.values())
  if (allPending.length > 0) {
    await Promise.all(allPending.map((p) => p.catch(() => undefined)))
  }
}

export function enqueueTimelapseCapture(
  projectId: string,
  frame: TimelapseFrame,
  options: TimelapseCaptureOptions = {},
): Promise<TimelapseCaptureResult> {
  const capturedGlobalEpoch = globalStorageEpoch
  const capturedProjectEpoch = projectEpochMap.get(projectId) ?? 0
  const rgbaCopy = new Uint8Array(frame.rgba)
  const snapshotFrame: TimelapseFrame = {
    width: frame.width,
    height: frame.height,
    rgba: rgbaCopy,
  }

  const prev = projectQueueMap.get(projectId) ?? Promise.resolve()
  const task = prev
    .catch(() => undefined)
    .then(async (): Promise<TimelapseCaptureResult> => {
      if (
        capturedGlobalEpoch !== globalStorageEpoch ||
        capturedProjectEpoch !== (projectEpochMap.get(projectId) ?? 0)
      ) {
        return { recorded: false, skippedReason: 'stale' }
      }

      const existing = await loadTimelapseRecord(projectId)
      const outcome = appendCompositeFrameToRecord(existing, projectId, snapshotFrame, options)
      if (!outcome.recorded || outcome.record === undefined) {
        return outcome
      }

      if (
        capturedGlobalEpoch !== globalStorageEpoch ||
        capturedProjectEpoch !== (projectEpochMap.get(projectId) ?? 0)
      ) {
        return { recorded: false, skippedReason: 'stale' }
      }

      const write = await writeTimelapseIdbRecord(outcome.record)
      if (write.available) {
        if (!write.result.ok) {
          return {
            recorded: false,
            skippedReason: 'quota',
            quotaExceeded: write.result.quotaExceeded,
            ...(existing !== null ? { record: existing } : {}),
          }
        }
      }
      memoryTimelapseStore.set(projectId, outcome.record)
      return outcome
    })

  const tracked = task.finally(() => {
    if (projectQueueMap.get(projectId) === tracked) {
      projectQueueMap.delete(projectId)
    }
  })
  projectQueueMap.set(projectId, tracked)
  return tracked
}

export async function deleteTimelapseRecording(projectId: string): Promise<TimelapseStorageStats> {
  projectEpochMap.set(projectId, (projectEpochMap.get(projectId) ?? 0) + 1)
  await flushTimelapseQueue(projectId)
  await deleteTimelapseIdbRecord(projectId)
  memoryTimelapseStore.delete(projectId)
  return listTimelapseStorageStats()
}

export async function clearAllTimelapseRecordings(): Promise<TimelapseStorageStats> {
  globalStorageEpoch += 1
  await flushTimelapseQueue()
  await clearAllTimelapseIdbRecords()
  memoryTimelapseStore.clear()
  return listTimelapseStorageStats()
}
