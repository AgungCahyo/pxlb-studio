import { beforeEach, describe, expect, it } from 'vitest'
import { DEFAULT_PREFS, normalizeWorkspacePrefs } from './config/workspaceDefaults'
import { decodeTimelapse } from './pxtl'
import {
  appendCompositeFrameToRecord,
  clearAllTimelapseRecordings,
  deleteTimelapseRecording,
  enqueueTimelapseCapture,
  flushTimelapseQueue,
  formatTimelapseBytes,
  hashRgbaComposite,
  isTimelapseSessionEligible,
  listTimelapseStorageStats,
  loadTimelapseRecord,
  normalizeTimelapseEnabled,
  resetTimelapseMemoryCache,
  scanTimelapseHeaderSummary,
} from './timelapseStorage'

function makeSolidRgba(width: number, height: number, r: number, g: number, b: number, a = 255): Uint8Array {
  const out = new Uint8Array(width * height * 4)
  for (let i = 0; i < out.length; i += 4) {
    out[i] = r
    out[i + 1] = g
    out[i + 2] = b
    out[i + 3] = a
  }
  return out
}

describe('GAL-TLM-003 automatic timelapse recording & storage management', () => {
  beforeEach(() => {
    resetTimelapseMemoryCache()
  })

  it('normalizes timelapseEnabled preference without breaking DEFAULT_PREFS identity', () => {
    expect(normalizeTimelapseEnabled(undefined)).toBe(true)
    expect(normalizeTimelapseEnabled(true)).toBe(true)
    expect(normalizeTimelapseEnabled(false)).toBe(false)
    expect(DEFAULT_PREFS.timelapseEnabled).toBe(true)
    expect(normalizeWorkspacePrefs(DEFAULT_PREFS)).toBe(DEFAULT_PREFS)
    expect(normalizeWorkspacePrefs({ ...DEFAULT_PREFS, timelapseEnabled: false }).timelapseEnabled).toBe(false)
  })

  it('disables automatic timelapse recording for un-converted .aseprite and .psd sessions', () => {
    expect(isTimelapseSessionEligible(true, null)).toBe(true)
    expect(isTimelapseSessionEligible(false, null)).toBe(false)
    expect(isTimelapseSessionEligible(true, 'aseprite')).toBe(false)
    expect(isTimelapseSessionEligible(true, 'psd')).toBe(false)
  })

  it('formats byte sizes cleanly for storage indicators', () => {
    expect(formatTimelapseBytes(0)).toBe('0 B')
    expect(formatTimelapseBytes(512)).toBe('512 B')
    expect(formatTimelapseBytes(1536)).toBe('1.5 KB')
    expect(formatTimelapseBytes(2 * 1024 * 1024)).toBe('2.00 MB')
  })

  it('appends incremental frames, deduplicates unchanged composites, and enforces limits', () => {
    const f1 = { width: 4, height: 4, rgba: makeSolidRgba(4, 4, 255, 0, 0) }
    const f2 = { width: 4, height: 4, rgba: makeSolidRgba(4, 4, 0, 255, 0) }

    const first = appendCompositeFrameToRecord(null, 'proj-1', f1)
    expect(first.recorded).toBe(true)
    expect(first.record?.frameCount).toBe(1)

    // Identical pixel state is deduplicated
    const dup = appendCompositeFrameToRecord(first.record ?? null, 'proj-1', f1)
    expect(dup.recorded).toBe(false)
    expect(dup.skippedReason).toBe('unchanged')

    // Distinct change appends a second frame
    const second = appendCompositeFrameToRecord(first.record ?? null, 'proj-1', f2)
    expect(second.recorded).toBe(true)
    expect(second.record?.frameCount).toBe(2)

    const summary = scanTimelapseHeaderSummary(second.record!.bytes)
    expect(summary).toEqual({ ok: true, frameCount: 2, width: 4, height: 4 })

    const decoded = decodeTimelapse(second.record!.bytes)
    expect(decoded.ok).toBe(true)
    if (decoded.ok) {
      expect(decoded.frames).toHaveLength(2)
      expect(decoded.frames[0]?.rgba.slice(0, 4)).toEqual(new Uint8Array([255, 0, 0, 255]))
      expect(decoded.frames[1]?.rgba.slice(0, 4)).toEqual(new Uint8Array([0, 255, 0, 255]))
    }

    // Caps are respected
    const frameCapped = appendCompositeFrameToRecord(second.record ?? null, 'proj-1', {
      width: 4,
      height: 4,
      rgba: makeSolidRgba(4, 4, 0, 0, 255),
    }, { maxFrames: 2 })
    expect(frameCapped.recorded).toBe(false)
    expect(frameCapped.skippedReason).toBe('frame-limit')

    const byteCapped = appendCompositeFrameToRecord(second.record ?? null, 'proj-1', {
      width: 4,
      height: 4,
      rgba: makeSolidRgba(4, 4, 0, 0, 255),
    }, { maxBytes: second.record!.byteLength })
    expect(byteCapped.recorded).toBe(false)
    expect(byteCapped.skippedReason).toBe('byte-limit')
  })

  it('queues serialized captures, reports stats, and supports per-project and global clear', async () => {
    expect(hashRgbaComposite(2, 2, makeSolidRgba(2, 2, 10, 20, 30))).not.toBe(
      hashRgbaComposite(2, 2, makeSolidRgba(2, 2, 10, 20, 31)),
    )

    void enqueueTimelapseCapture('art-a', { width: 4, height: 4, rgba: makeSolidRgba(4, 4, 255, 0, 0) })
    void enqueueTimelapseCapture('art-a', { width: 4, height: 4, rgba: makeSolidRgba(4, 4, 0, 255, 0) })
    void enqueueTimelapseCapture('art-b', { width: 8, height: 8, rgba: makeSolidRgba(8, 8, 0, 0, 255) })
    await flushTimelapseQueue()

    const recA = await loadTimelapseRecord('art-a')
    expect(recA?.frameCount).toBe(2)

    const stats = await listTimelapseStorageStats()
    expect(stats.projectCount).toBe(2)
    expect(stats.totalFrames).toBe(3)
    expect(stats.totalBytes).toBeGreaterThan(0)
    expect(stats.byProjectId['art-a']?.frameCount).toBe(2)
    expect(stats.byProjectId['art-b']?.frameCount).toBe(1)

    const afterDeleteA = await deleteTimelapseRecording('art-a')
    expect(afterDeleteA.projectCount).toBe(1)
    expect(afterDeleteA.totalFrames).toBe(1)
    expect(await loadTimelapseRecord('art-a')).toBeNull()

    const afterClearAll = await clearAllTimelapseRecordings()
    expect(afterClearAll.projectCount).toBe(0)
    expect(afterClearAll.totalFrames).toBe(0)
    expect(afterClearAll.totalBytes).toBe(0)
  })
})
