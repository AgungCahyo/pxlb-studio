import { describe, expect, it } from 'vitest'
import {
  TIMELAPSE_FRAME_SIGNATURE,
  appendTimelapseFrame,
  decodeTimelapse,
  encodeTimelapse,
  encodeTimelapseFrame,
} from './pxtl'

function solid(width: number, height: number, rgba: readonly [number, number, number, number]): Uint8Array {
  const out = new Uint8Array(width * height * 4)
  for (let i = 0; i < out.length; i += 4) {
    out[i] = rgba[0]
    out[i + 1] = rgba[1]
    out[i + 2] = rgba[2]
    out[i + 3] = rgba[3]
  }
  return out
}

describe('Native .pxtl timelapse stream (FIO-FMT-005)', () => {
  it('appends zlib-compressed frames and ignores a legacy signature', () => {
    const red = solid(2, 1, [229, 72, 77, 255])
    red[4] = 0
    red[5] = 0
    red[6] = 0
    red[7] = 0
    const first = { width: 2, height: 1, rgba: red }
    const second = { width: 2, height: 1, rgba: solid(2, 1, [62, 99, 221, 255]) }
    const stream = appendTimelapseFrame(encodeTimelapse([first]), second)
    const decoded = decodeTimelapse(stream)
    expect(decoded.ok).toBe(true)
    if (!decoded.ok) return
    expect(decoded.frames).toHaveLength(2)
    expect(Array.from(decoded.frames[0]!.rgba)).toEqual(Array.from(first.rgba))
    expect(Array.from(decoded.frames[1]!.rgba)).toEqual(Array.from(second.rgba))

    const header = encodeTimelapseFrame(first)
    expect(new DataView(header.buffer).getUint32(0, true)).toBe(TIMELAPSE_FRAME_SIGNATURE)
    expect(new DataView(header.buffer).getUint32(4, true)).toBe(2)
    expect(new DataView(header.buffer).getUint32(8, true)).toBe(1)

    const legacy = new Uint8Array(header)
    new DataView(legacy.buffer).setUint32(0, 0x01020304, true)
    expect(decodeTimelapse(legacy)).toEqual({ ok: false, reason: 'legacy' })
    expect(decodeTimelapse(new Uint8Array())).toEqual({ ok: false, reason: 'empty' })
    expect(decodeTimelapse(header.subarray(0, 10))).toEqual({ ok: false, reason: 'truncated' })
  })
})
