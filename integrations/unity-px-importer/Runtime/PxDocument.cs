using System;
using System.Collections.Generic;
using UnityEngine;

namespace Pxlb.PxImporter
{
    public enum PxColorDepth : byte
    {
        Rgba8 = 0,
        Indexed8 = 1,
    }

    public enum PxBlendMode : ushort
    {
        Normal = 0,
        Multiply = 1,
        Screen = 2,
        Overlay = 3,
        Darken = 4,
        Lighten = 5,
        ColorDodge = 6,
        ColorBurn = 7,
        HardLight = 8,
        SoftLight = 9,
        Difference = 10,
        Exclusion = 11,
        Hue = 12,
        Saturation = 13,
        Color = 14,
        Luminosity = 15,
    }

    [Serializable]
    public sealed class PxTagInfo
    {
        public string name = string.Empty;
        public int startFrame;
        public int endFrame;
        public Color32 color = new Color32(255, 255, 255, 255);
        public byte direction;
        public int loopCount;
    }

    [Serializable]
    public sealed class PxFrameEntry
    {
        public string id = string.Empty;
        public int durationMs = 100;
        public string contentId = string.Empty;
        public float celOpacity = 1f;
        public short zIndexOverride;
    }

    [Serializable]
    public sealed class PxLayerData
    {
        public string id = string.Empty;
        public string name = string.Empty;
        public float opacity = 1f;
        public bool visible = true;
        public bool locked;
        public bool alphaLock;
        public PxBlendMode blendMode = PxBlendMode.Normal;
        public List<PxFrameEntry> frames = new List<PxFrameEntry>();
        public List<string> cropIds = new List<string>();
        public List<string> clipIds = new List<string>();
    }

    [Serializable]
    public sealed class PxGroupData
    {
        public string id = string.Empty;
        public string name = string.Empty;
        public float opacity = 1f;
        public bool visible = true;
        public List<string> children = new List<string>();
        public List<string> cropIds = new List<string>();
        public List<string> clipIds = new List<string>();
    }

    public sealed class PxParsedArtwork
    {
        public string docId = string.Empty;
        public ushort compatVersion;
        public int width;
        public int height;
        public PxColorDepth colorDepth = PxColorDepth.Rgba8;
        public int frameCount = 1;
        public List<int> frameDurationsMs = new List<int>();
        public List<string> rootIds = new List<string>();
        public Dictionary<string, PxGroupData> groups = new Dictionary<string, PxGroupData>();
        public Dictionary<string, PxLayerData> layers = new Dictionary<string, PxLayerData>();
        public Dictionary<string, byte[]> frameContents = new Dictionary<string, byte[]>();
        public List<Color32> palette = new List<Color32>();
        public List<PxTagInfo> tags = new List<PxTagInfo>();
    }
}
