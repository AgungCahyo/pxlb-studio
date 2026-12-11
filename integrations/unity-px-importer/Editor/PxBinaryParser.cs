using System;
using System.Collections.Generic;
using System.IO;
using System.IO.Compression;
using System.Text;
using UnityEngine;

namespace Pxlb.PxImporter.Editor
{
    public static class PxBinaryParser
    {
        public const int ArtworkHeaderSize = 64;
        public const int EntryHeaderSize = 16;
        public const int GroupHeaderSize = 32;
        public const int LayerHeaderSize = 32;
        public const int FrameHeaderSize = 32;
        public const int FrameContentHeaderSize = 32;
        public const int ReferenceLayerHeaderSize = 32;
        public const int SymmetryHeaderSize = 16;
        public const int TagHeaderSize = 16;
        public const int TilesetHeaderSize = 32;
        public const int TilemapLayerHeaderSize = 32;
        public const int TilemapContentHeaderSize = 32;

        private sealed class SliceReader
        {
            private readonly byte[] _buf;
            private int _pos;
            private readonly int _limit;

            public SliceReader(byte[] buf, int start = 0, int end = -1)
            {
                _buf = buf;
                _pos = Math.Max(0, Math.Min(start, buf.Length));
                _limit = end < 0 ? buf.Length : Math.Max(_pos, Math.Min(end, buf.Length));
            }

            public int Remaining => Math.Max(0, _limit - _pos);

            public SliceReader SubReader(int length)
            {
                int actual = Math.Min(Remaining, Math.Max(0, length));
                var child = new SliceReader(_buf, _pos, _pos + actual);
                _pos += actual;
                return child;
            }

            public void Skip(int length)
            {
                _pos = Math.Min(_limit, _pos + Math.Max(0, length));
            }

            public byte ReadU8(byte fallback = 0)
            {
                if (Remaining < 1) return fallback;
                return _buf[_pos++];
            }

            public ushort ReadU16(ushort fallback = 0)
            {
                if (Remaining < 2) return fallback;
                ushort v = (ushort)(_buf[_pos] | (_buf[_pos + 1] << 8));
                _pos += 2;
                return v;
            }

            public short ReadI16(short fallback = 0)
            {
                if (Remaining < 2) return fallback;
                short v = (short)(_buf[_pos] | (_buf[_pos + 1] << 8));
                _pos += 2;
                return v;
            }

            public uint ReadU32(uint fallback = 0)
            {
                if (Remaining < 4) return fallback;
                uint v = (uint)(_buf[_pos]
                    | (_buf[_pos + 1] << 8)
                    | (_buf[_pos + 2] << 16)
                    | (_buf[_pos + 3] << 24));
                _pos += 4;
                return v;
            }

            public ulong ReadU64(ulong fallback = 0)
            {
                if (Remaining < 8) return fallback;
                ulong lo = ReadU32();
                ulong hi = ReadU32();
                return (hi << 32) | lo;
            }

            public float ReadF16(float fallback = 0f)
            {
                if (Remaining < 2) return fallback;
                return HalfToFloat(ReadU16());
            }

            public byte[] ReadBytes(int length)
            {
                int actual = Math.Min(Remaining, Math.Max(0, length));
                var outBytes = new byte[actual];
                if (actual > 0)
                {
                    Buffer.BlockCopy(_buf, _pos, outBytes, 0, actual);
                    _pos += actual;
                }
                return outBytes;
            }

            public string ReadUtf8(int length)
            {
                if (length <= 0) return string.Empty;
                int actual = Math.Min(Remaining, length);
                string text = Encoding.UTF8.GetString(_buf, _pos, actual);
                _pos += actual;
                return text;
            }
        }

        public static float HalfToFloat(ushort bits)
        {
            float sign = (bits & 0x8000) != 0 ? -1f : 1f;
            int exp = (bits >> 10) & 0x1F;
            int mant = bits & 0x03FF;
            if (exp == 0)
            {
                return sign * (mant / 1024f) * Mathf.Pow(2f, -14f);
            }
            if (exp == 31)
            {
                return mant != 0 ? 0f : sign * float.PositiveInfinity;
            }
            return sign * (1f + mant / 1024f) * Mathf.Pow(2f, exp - 15);
        }

        public static PxParsedArtwork Parse(byte[] bytes)
        {
            if (bytes == null || bytes.Length < 72)
            {
                throw new InvalidDataException("Invalid .px file: header is too small.");
            }

            var r = new SliceReader(bytes);
            var header = r.SubReader(ArtworkHeaderSize);
            header.ReadU64(); // totalSize
            byte docIdLen = header.ReadU8();
            ushort compatVersion = header.ReadU16();

            var doc = new PxParsedArtwork
            {
                docId = r.ReadUtf8(docIdLen),
                compatVersion = compatVersion,
                width = Math.Max(1, (int)r.ReadU32(32)),
                height = Math.Max(1, (int)r.ReadU32(32)),
            };

            // Root entries
            int rootCount = (int)r.ReadU64(0);
            for (int i = 0; i < rootCount && r.Remaining >= EntryHeaderSize; i++)
            {
                doc.rootIds.Add(ReadEntryModel(r));
            }

            // Groups
            int groupCount = (int)r.ReadU64(0);
            for (int i = 0; i < groupCount && r.Remaining >= GroupHeaderSize; i++)
            {
                var gh = r.SubReader(GroupHeaderSize);
                int gSize = (int)gh.ReadU32();
                byte idLen = gh.ReadU8();
                byte nameLen = gh.ReadU8();
                var gc = r.SubReader(gSize);

                var grp = new PxGroupData
                {
                    id = gc.ReadUtf8(idLen),
                    name = gc.ReadUtf8(nameLen),
                };
                int childCount = (int)gc.ReadU64(0);
                for (int c = 0; c < childCount && gc.Remaining >= EntryHeaderSize; c++)
                {
                    grp.children.Add(ReadEntryModel(gc));
                }
                grp.opacity = Mathf.Clamp01(gc.ReadF16(1f));
                grp.visible = gc.ReadU8(1) != 0;
                gc.ReadU8(0); // locked
                gc.ReadU8(0); // selected
                gc.ReadU8(0); // alphaLock
                gc.ReadU8(1); // expanded
                int cropCount = (int)gc.ReadU64(0);
                for (int k = 0; k < cropCount && gc.Remaining >= EntryHeaderSize; k++)
                {
                    grp.cropIds.Add(ReadEntryModel(gc));
                }
                int clipCount = (int)gc.ReadU64(0);
                for (int k = 0; k < clipCount && gc.Remaining >= EntryHeaderSize; k++)
                {
                    grp.clipIds.Add(ReadEntryModel(gc));
                }
                doc.groups[grp.id] = grp;
            }

            // Regular Layers
            int layerCount = (int)r.ReadU64(0);
            int maxFrames = 1;
            for (int i = 0; i < layerCount && r.Remaining >= LayerHeaderSize; i++)
            {
                var lh = r.SubReader(LayerHeaderSize);
                int lSize = (int)lh.ReadU32();
                byte idLen = lh.ReadU8();
                byte nameLen = lh.ReadU8();
                var lc = r.SubReader(lSize);

                var layer = new PxLayerData
                {
                    id = lc.ReadUtf8(idLen),
                    name = lc.ReadUtf8(nameLen),
                };
                int fCount = (int)lc.ReadU64(0);
                for (int f = 0; f < fCount && lc.Remaining >= FrameHeaderSize; f++)
                {
                    var fm = ReadFrameModel(lc, f);
                    layer.frames.Add(fm);
                    if (f >= doc.frameDurationsMs.Count)
                    {
                        doc.frameDurationsMs.Add(fm.durationMs);
                    }
                }
                maxFrames = Math.Max(maxFrames, layer.frames.Count);
                layer.opacity = Mathf.Clamp01(lc.ReadF16(1f));
                layer.visible = lc.ReadU8(1) != 0;
                layer.locked = lc.ReadU8(0) != 0;
                lc.ReadU8(0); // selected
                layer.alphaLock = lc.ReadU8(0) != 0;
                layer.blendMode = (PxBlendMode)lc.ReadU16(0);
                if (lc.Remaining >= 1) lc.ReadU8(0); // linkOnDuplicate
                if (lc.Remaining >= 8)
                {
                    int cropCount = (int)lc.ReadU64(0);
                    for (int k = 0; k < cropCount && lc.Remaining >= EntryHeaderSize; k++)
                    {
                        layer.cropIds.Add(ReadEntryModel(lc));
                    }
                }
                if (lc.Remaining >= 8)
                {
                    int clipCount = (int)lc.ReadU64(0);
                    for (int k = 0; k < clipCount && lc.Remaining >= EntryHeaderSize; k++)
                    {
                        layer.clipIds.Add(ReadEntryModel(lc));
                    }
                }
                doc.layers[layer.id] = layer;
            }
            doc.frameCount = maxFrames;
            if (doc.frameDurationsMs.Count == 0)
            {
                doc.frameDurationsMs.Add(100);
            }

            // FrameContents
            int fcCount = (int)r.ReadU64(0);
            for (int i = 0; i < fcCount && r.Remaining >= FrameContentHeaderSize; i++)
            {
                var fch = r.SubReader(FrameContentHeaderSize);
                int contentSize = (int)fch.ReadU64();
                byte idLen = fch.ReadU8();
                int uncompressedLen = (int)fch.ReadU32();
                int compressedLen = (int)fch.ReadU32();
                var fcc = r.SubReader(contentSize);
                string cid = fcc.ReadUtf8(idLen);
                byte[] compressed;
                if (fcc.Remaining == compressedLen)
                {
                    compressed = fcc.ReadBytes(compressedLen);
                }
                else if (fcc.Remaining >= compressedLen + 8)
                {
                    int arrLen = (int)fcc.ReadU64();
                    compressed = fcc.ReadBytes(arrLen);
                }
                else
                {
                    compressed = fcc.ReadBytes(fcc.Remaining);
                }
                doc.frameContents[cid] = DecompressZlib(compressed, uncompressedLen);
            }

            // Palette
            int palCount = (int)r.ReadU64(0);
            for (int i = 0; i < palCount && r.Remaining >= 4; i++)
            {
                byte pr = r.ReadU8();
                byte pg = r.ReadU8();
                byte pb = r.ReadU8();
                byte pa = r.ReadU8();
                doc.palette.Add(new Color32(pr, pg, pb, pa));
            }

            // Skip ReferenceLayers
            int refCount = r.Remaining >= 8 ? (int)r.ReadU64(0) : 0;
            for (int i = 0; i < refCount && r.Remaining >= ReferenceLayerHeaderSize; i++)
            {
                var rlh = r.SubReader(ReferenceLayerHeaderSize);
                int rSize = (int)rlh.ReadU32();
                r.Skip(rSize);
            }

            // Skip RefPNGs
            int refPngCount = r.Remaining >= 8 ? (int)r.ReadU64(0) : 0;
            for (int i = 0; i < refPngCount && r.Remaining >= 8; i++)
            {
                int pngLen = (int)r.ReadU64();
                r.Skip(pngLen);
            }

            // Skip SymmetryLines
            int symCount = r.Remaining >= 8 ? (int)r.ReadU64(0) : 0;
            for (int i = 0; i < symCount && r.Remaining >= SymmetryHeaderSize; i++)
            {
                var sh = r.SubReader(SymmetryHeaderSize);
                int sSize = (int)sh.ReadU32();
                r.Skip(sSize);
            }

            // Tags
            int tagCount = r.Remaining >= 8 ? (int)r.ReadU64(0) : 0;
            for (int i = 0; i < tagCount && r.Remaining >= TagHeaderSize; i++)
            {
                var th = r.SubReader(TagHeaderSize);
                int tSize = (int)th.ReadU32();
                byte tidLen = th.ReadU8();
                byte tnameLen = th.ReadU8();
                var tc = r.SubReader(tSize);
                tc.ReadUtf8(tidLen);
                string tname = tc.ReadUtf8(tnameLen);
                ushort start = tc.ReadU16(0);
                ushort end = tc.ReadU16(start);
                tc.ReadU8(0); // selected
                byte tr = tc.ReadU8(255);
                byte tg = tc.ReadU8(255);
                byte tb = tc.ReadU8(255);
                byte ta = tc.ReadU8(255);
                byte dir = tc.ReadU8(0);
                ushort loop = tc.ReadU16(0);
                doc.tags.Add(new PxTagInfo
                {
                    name = tname,
                    startFrame = start,
                    endFrame = end,
                    color = new Color32(tr, tg, tb, ta),
                    direction = dir,
                    loopCount = loop,
                });
            }

            // Skip Tilesets, TilemapLayers, TilemapFrameContents
            int tsCount = r.Remaining >= 8 ? (int)r.ReadU64(0) : 0;
            for (int i = 0; i < tsCount && r.Remaining >= TilesetHeaderSize; i++)
            {
                var tsh = r.SubReader(TilesetHeaderSize);
                r.Skip((int)tsh.ReadU32());
            }
            int tmLayerCount = r.Remaining >= 8 ? (int)r.ReadU64(0) : 0;
            for (int i = 0; i < tmLayerCount && r.Remaining >= TilemapLayerHeaderSize; i++)
            {
                var tlh = r.SubReader(TilemapLayerHeaderSize);
                r.Skip((int)tlh.ReadU32());
            }
            int tmContentCount = r.Remaining >= 8 ? (int)r.ReadU64(0) : 0;
            for (int i = 0; i < tmContentCount && r.Remaining >= TilemapContentHeaderSize; i++)
            {
                var tch = r.SubReader(TilemapContentHeaderSize);
                r.Skip((int)tch.ReadU64());
            }

            doc.colorDepth = r.Remaining >= 1
                ? (PxColorDepth)r.ReadU8(0)
                : PxColorDepth.Rgba8;

            return doc;
        }

        public static byte[] CompositeFrameRgba8(
            PxParsedArtwork doc,
            int frameIdx,
            bool baseIndex0Transparent = true)
        {
            int pixelCount = doc.width * doc.height;
            var dst = new byte[pixelCount * 4];
            string baseLayerId = doc.rootIds.Count > 0 ? doc.rootIds[0] : string.Empty;
            CompositeSiblingList(doc, doc.rootIds, frameIdx, dst, baseLayerId, baseIndex0Transparent);
            return dst;
        }

        private static void CompositeSiblingList(
            PxParsedArtwork doc,
            List<string> siblingIds,
            int frameIdx,
            byte[] dst,
            string baseLayerId,
            bool baseIndex0Transparent)
        {
            int pixelCount = doc.width * doc.height;
            foreach (string id in siblingIds)
            {
                if (doc.groups.TryGetValue(id, out var grp))
                {
                    if (!grp.visible || grp.opacity <= 0f) continue;
                    var grpBuf = new byte[pixelCount * 4];
                    CompositeSiblingList(doc, grp.children, frameIdx, grpBuf, baseLayerId, baseIndex0Transparent);
                    ApplyCroppingMasks(doc, grp.cropIds, frameIdx, grpBuf, baseLayerId, baseIndex0Transparent);
                    BlendRgbaInto(grpBuf, dst, pixelCount, grp.opacity, PxBlendMode.Normal, null);
                }
                else if (doc.layers.TryGetValue(id, out var layer))
                {
                    if (!layer.visible || layer.opacity <= 0f) continue;
                    var layerBuf = RenderLayerRgba8(doc, layer, frameIdx, baseLayerId, baseIndex0Transparent);
                    if (layerBuf == null) continue;
                    ApplyCroppingMasks(doc, layer.cropIds, frameIdx, layerBuf, baseLayerId, baseIndex0Transparent);
                    var ownMask = BlendRgbaInto(layerBuf, dst, pixelCount, layer.opacity, layer.blendMode, null);
                    foreach (string clipId in layer.clipIds)
                    {
                        if (!doc.layers.TryGetValue(clipId, out var clipLayer)) continue;
                        if (!clipLayer.visible || clipLayer.opacity <= 0f) continue;
                        var clipBuf = RenderLayerRgba8(doc, clipLayer, frameIdx, baseLayerId, baseIndex0Transparent);
                        if (clipBuf != null)
                        {
                            BlendRgbaInto(clipBuf, dst, pixelCount, clipLayer.opacity, clipLayer.blendMode, ownMask);
                        }
                    }
                }
            }
        }

        private static void ApplyCroppingMasks(
            PxParsedArtwork doc,
            List<string> cropIds,
            int frameIdx,
            byte[] targetBuf,
            string baseLayerId,
            bool baseIndex0Transparent)
        {
            int pixelCount = doc.width * doc.height;
            foreach (string cid in cropIds)
            {
                if (!doc.layers.TryGetValue(cid, out var maskLayer) || !maskLayer.visible) continue;
                var maskBuf = RenderLayerRgba8(doc, maskLayer, frameIdx, baseLayerId, baseIndex0Transparent);
                if (maskBuf == null) continue;
                for (int p = 0; p < pixelCount; p++)
                {
                    int off = p * 4;
                    byte a = targetBuf[off + 3];
                    if (a == 0) continue;
                    targetBuf[off + 3] = (byte)Mathf.RoundToInt(a * maskBuf[off + 3] / 255f);
                }
            }
        }

        private static byte[] RenderLayerRgba8(
            PxParsedArtwork doc,
            PxLayerData layer,
            int frameIdx,
            string baseLayerId,
            bool baseIndex0Transparent)
        {
            if (layer.frames.Count == 0) return null;
            var fm = layer.frames[Math.Min(frameIdx, layer.frames.Count - 1)];
            if (!doc.frameContents.TryGetValue(fm.contentId, out var raw)) return null;

            int pixelCount = doc.width * doc.height;
            var outBuf = new byte[pixelCount * 4];
            if (doc.colorDepth == PxColorDepth.Indexed8)
            {
                bool isBaseOpaque = layer.id == baseLayerId && !baseIndex0Transparent;
                int limit = Math.Min(pixelCount, raw.Length);
                for (int p = 0; p < limit; p++)
                {
                    byte idx = raw[p];
                    if (idx == 0 && !isBaseOpaque) continue;
                    if (idx >= doc.palette.Count) continue;
                    var c = doc.palette[idx];
                    byte a = (byte)Mathf.RoundToInt(c.a * fm.celOpacity);
                    if (a == 0) continue;
                    int off = p * 4;
                    outBuf[off] = c.r;
                    outBuf[off + 1] = c.g;
                    outBuf[off + 2] = c.b;
                    outBuf[off + 3] = a;
                }
            }
            else
            {
                int limit = Math.Min(pixelCount, raw.Length / 4);
                for (int p = 0; p < limit; p++)
                {
                    int off = p * 4;
                    byte pa = raw[off + 3];
                    if (pa == 0) continue;
                    byte a = (byte)Mathf.RoundToInt(pa * fm.celOpacity);
                    if (a == 0) continue;
                    if (pa == 255)
                    {
                        outBuf[off] = raw[off];
                        outBuf[off + 1] = raw[off + 1];
                        outBuf[off + 2] = raw[off + 2];
                    }
                    else
                    {
                        outBuf[off] = (byte)Math.Min(255, Mathf.RoundToInt(raw[off] * 255f / pa));
                        outBuf[off + 1] = (byte)Math.Min(255, Mathf.RoundToInt(raw[off + 1] * 255f / pa));
                        outBuf[off + 2] = (byte)Math.Min(255, Mathf.RoundToInt(raw[off + 2] * 255f / pa));
                    }
                    outBuf[off + 3] = a;
                }
            }
            return outBuf;
        }

        private static byte[] BlendRgbaInto(
            byte[] src,
            byte[] dst,
            int pixelCount,
            float layerOpacity,
            PxBlendMode blendMode,
            byte[] clipMask)
        {
            var ownMask = new byte[pixelCount];
            bool hasClip = clipMask != null && clipMask.Length == pixelCount;
            for (int p = 0; p < pixelCount; p++)
            {
                int off = p * 4;
                int saByte = Mathf.RoundToInt(src[off + 3] * layerOpacity);
                ownMask[p] = (byte)Mathf.Clamp(saByte, 0, 255);
                if (hasClip)
                {
                    saByte = Mathf.RoundToInt(saByte * (clipMask[p] / 255f));
                }
                if (saByte <= 0) continue;

                float sa = saByte / 255f;
                float da = dst[off + 3] / 255f;
                float sr = src[off] / 255f;
                float sg = src[off + 1] / 255f;
                float sb = src[off + 2] / 255f;
                float dr = dst[off] / 255f;
                float dg = dst[off + 1] / 255f;
                float db = dst[off + 2] / 255f;

                float br = BlendChannel(sr, dr, blendMode);
                float bg = BlendChannel(sg, dg, blendMode);
                float bb = BlendChannel(sb, db, blendMode);

                float outA = sa + da * (1f - sa);
                if (outA <= 0f) continue;

                float outR = ((1f - sa) * da * dr + (1f - da) * sa * sr + sa * da * br) / outA;
                float outG = ((1f - sa) * da * dg + (1f - da) * sa * sg + sa * da * bg) / outA;
                float outB = ((1f - sa) * da * db + (1f - da) * sa * sb + sa * da * bb) / outA;

                dst[off] = (byte)Mathf.Clamp(Mathf.RoundToInt(outR * 255f), 0, 255);
                dst[off + 1] = (byte)Mathf.Clamp(Mathf.RoundToInt(outG * 255f), 0, 255);
                dst[off + 2] = (byte)Mathf.Clamp(Mathf.RoundToInt(outB * 255f), 0, 255);
                dst[off + 3] = (byte)Mathf.Clamp(Mathf.RoundToInt(outA * 255f), 0, 255);
            }
            return ownMask;
        }

        private static float BlendChannel(float s, float d, PxBlendMode mode)
        {
            switch (mode)
            {
                case PxBlendMode.Multiply: return s * d;
                case PxBlendMode.Screen: return 1f - (1f - s) * (1f - d);
                case PxBlendMode.Overlay: return d < 0.5f ? 2f * s * d : 1f - 2f * (1f - s) * (1f - d);
                case PxBlendMode.Darken: return Mathf.Min(s, d);
                case PxBlendMode.Lighten: return Mathf.Max(s, d);
                case PxBlendMode.HardLight: return s < 0.5f ? 2f * s * d : 1f - 2f * (1f - s) * (1f - d);
                case PxBlendMode.Difference: return Mathf.Abs(d - s);
                case PxBlendMode.Exclusion: return s + d - 2f * s * d;
                default: return s;
            }
        }

        private static byte[] DecompressZlib(byte[] zlibBytes, int expectedLen)
        {
            if (zlibBytes == null || zlibBytes.Length < 6)
            {
                return new byte[Math.Max(0, expectedLen)];
            }
            // RFC 1950 zlib stream starts with 2-byte header (CMF, FLG) and ends with 4-byte Adler-32 trailer.
            // Handle optional FDICT flag (bit 5 of FLG) by advancing 4 more bytes if set.
            int headerLen = (zlibBytes[1] & 0x20) != 0 ? 6 : 2;
            int payloadLen = Math.Max(0, zlibBytes.Length - headerLen - 4);
            using (var input = new MemoryStream(zlibBytes, headerLen, payloadLen))
            using (var deflate = new DeflateStream(input, CompressionMode.Decompress))
            using (var output = new MemoryStream(Math.Max(0, expectedLen)))
            {
                deflate.CopyTo(output);
                byte[] decoded = output.ToArray();
                if (expectedLen > 0 && decoded.Length < expectedLen)
                {
                    Array.Resize(ref decoded, expectedLen);
                }
                return decoded;
            }
        }

        private static string ReadEntryModel(SliceReader r)
        {
            var h = r.SubReader(EntryHeaderSize);
            int size = (int)h.ReadU32();
            h.ReadU8(); // entryType
            var content = r.SubReader(size);
            byte idLen = content.ReadU8();
            return content.ReadUtf8(idLen);
        }

        private static PxFrameEntry ReadFrameModel(SliceReader r, int fallbackIdx)
        {
            var h = r.SubReader(FrameHeaderSize);
            int size = (int)h.ReadU32();
            byte idLen = h.ReadU8();
            byte contentIdLen = h.ReadU8();
            var content = r.SubReader(size);
            string id = content.ReadUtf8(idLen);
            if (string.IsNullOrEmpty(id)) id = "frame_" + fallbackIdx;
            int durationMs = Math.Max(20, (int)content.ReadU32(100));
            content.ReadU8(0); // selected
            string contentId = content.ReadUtf8(contentIdLen);
            float rawOpacity = content.Remaining >= 2 ? content.ReadF16(2f) : 2f;
            float celOpacity = rawOpacity > 1.5f ? 1f : Mathf.Clamp01(rawOpacity);
            short zOverride = content.Remaining >= 2 ? content.ReadI16(0) : (short)0;
            if (content.Remaining >= 8)
            {
                int customCount = (int)content.ReadU64(0);
                for (int i = 0; i < customCount && content.Remaining >= 16; i++)
                {
                    var ch = content.SubReader(16);
                    int cSize = (int)ch.ReadU64(0);
                    ch.ReadU8(0);
                    content.Skip(cSize);
                }
            }
            return new PxFrameEntry
            {
                id = id,
                durationMs = durationMs,
                contentId = contentId,
                celOpacity = celOpacity,
                zIndexOverride = zOverride,
            };
        }
    }
}
