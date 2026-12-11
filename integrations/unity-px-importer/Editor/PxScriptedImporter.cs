using System.Collections.Generic;
using System.IO;
using UnityEditor;
using UnityEditor.AssetImporters;
using UnityEngine;

namespace Pxlb.PxImporter.Editor
{
    public enum PxImportMode
    {
        SpritesheetAndSprites = 0,
        FirstFrameOnly = 1,
    }

    [ScriptedImporter(1, "px")]
    public sealed class PxScriptedImporter : ScriptedImporter
    {
        [SerializeField] private PxImportMode importMode = PxImportMode.SpritesheetAndSprites;
        [SerializeField] private float pixelsPerUnit = 16f;
        [SerializeField] private FilterMode filterMode = FilterMode.Point;
        [SerializeField] private bool baseIndex0Transparent = true;
        [SerializeField] private bool createAnimationClips = true;

        public override void OnImportAsset(AssetImportContext ctx)
        {
            byte[] bytes = File.ReadAllBytes(ctx.assetPath);
            var parsed = PxBinaryParser.Parse(bytes);

            string baseName = Path.GetFileNameWithoutExtension(ctx.assetPath);
            int w = parsed.width;
            int h = parsed.height;
            int frameCount = importMode == PxImportMode.FirstFrameOnly ? 1 : Mathf.Max(1, parsed.frameCount);

            var texture = new Texture2D(w * frameCount, h, TextureFormat.RGBA32, false)
            {
                name = baseName + "_Texture",
                filterMode = filterMode,
                wrapMode = TextureWrapMode.Clamp,
                alphaIsTransparency = true,
            };

            var pixels = new Color32[w * frameCount * h];
            for (int f = 0; f < frameCount; f++)
            {
                byte[] rgba = PxBinaryParser.CompositeFrameRgba8(parsed, f, baseIndex0Transparent);
                // Convert top-left .px coordinates into bottom-left Unity Texture2D coordinates
                for (int y = 0; y < h; y++)
                {
                    int unityY = h - 1 - y;
                    for (int x = 0; x < w; x++)
                    {
                        int srcOff = (y * w + x) * 4;
                        int dstOff = unityY * (w * frameCount) + f * w + x;
                        pixels[dstOff] = new Color32(
                            rgba[srcOff],
                            rgba[srcOff + 1],
                            rgba[srcOff + 2],
                            rgba[srcOff + 3]);
                    }
                }
            }

            texture.SetPixels32(pixels);
            texture.Apply(false, false);

            ctx.AddObjectToAsset("texture", texture);
            ctx.SetMainObject(texture);

            var frameSprites = new List<Sprite>(frameCount);
            float ppu = Mathf.Max(1f, pixelsPerUnit);
            for (int f = 0; f < frameCount; f++)
            {
                var rect = new Rect(f * w, 0, w, h);
                var sprite = Sprite.Create(texture, rect, new Vector2(0.5f, 0.5f), ppu);
                sprite.name = frameCount == 1 ? baseName : $"{baseName}_{f}";
                ctx.AddObjectToAsset($"sprite_{f}", sprite);
                frameSprites.Add(sprite);
            }

            if (createAnimationClips && importMode == PxImportMode.SpritesheetAndSprites && frameCount > 1)
            {
                if (parsed.tags.Count > 0)
                {
                    foreach (var tag in parsed.tags)
                    {
                        string clipName = string.IsNullOrWhiteSpace(tag.name) ? "Tag" : tag.name.Trim();
                        var clip = BuildSpriteAnimationClip(
                            $"{baseName}_{clipName}",
                            frameSprites,
                            parsed.frameDurationsMs,
                            Mathf.Clamp(tag.startFrame, 0, frameCount - 1),
                            Mathf.Clamp(tag.endFrame, 0, frameCount - 1),
                            tag.loopCount == 0);
                        ctx.AddObjectToAsset($"clip_{clipName}", clip);
                    }
                }
                else
                {
                    var clip = BuildSpriteAnimationClip(
                        $"{baseName}_Default",
                        frameSprites,
                        parsed.frameDurationsMs,
                        0,
                        frameCount - 1,
                        true);
                    ctx.AddObjectToAsset("clip_Default", clip);
                }
            }
        }

        private static AnimationClip BuildSpriteAnimationClip(
            string clipName,
            List<Sprite> sprites,
            List<int> durationsMs,
            int startFrame,
            int endFrame,
            bool loop)
        {
            var clip = new AnimationClip
            {
                name = clipName,
                frameRate = 60f,
            };

            var binding = EditorCurveBinding.PPtrCurve(string.Empty, typeof(SpriteRenderer), "m_Sprite");
            var keyframes = new List<ObjectReferenceKeyframe>();
            float timeSec = 0f;
            for (int f = startFrame; f <= endFrame; f++)
            {
                keyframes.Add(new ObjectReferenceKeyframe
                {
                    time = timeSec,
                    value = sprites[f],
                });
                int ms = f < durationsMs.Count ? Mathf.Max(20, durationsMs[f]) : 100;
                timeSec += ms / 1000f;
            }
            // Hold last frame for its duration
            keyframes.Add(new ObjectReferenceKeyframe
            {
                time = timeSec,
                value = sprites[endFrame],
            });

            AnimationUtility.SetObjectReferenceCurve(clip, binding, keyframes.ToArray());

            var settings = AnimationUtility.GetAnimationClipSettings(clip);
            settings.loopTime = loop;
            AnimationUtility.SetAnimationClipSettings(clip, settings);
            return clip;
        }
    }
}
