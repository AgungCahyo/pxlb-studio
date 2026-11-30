# Concepts
There are a few concepts that we need to understand before we learn to apply them in Pixquare. In general, they do not have much difference between pixel art and other forms of digital art.
###  Alpha-lock[](https://docs.pixquare.art/timeline-and-layers/layer-operations/concepts#alpha-lock)
If a layer is alpha-locked, we can only draw on pixels that already have non-transparent values of that layer. This has the same effect as a [selection](https://docs.pixquare.art/tools/selection) of all non-transparent pixels.
###  Blend mode[](https://docs.pixquare.art/timeline-and-layers/layer-operations/concepts#blend-mode)
Layers can have special blend modes that dictate how they blend (combine) their colors with the ones below them.
If you want to learn more about the details of how blend modes work, you can give this [wiki page](https://en.wikipedia.org/wiki/Blend_modes) a visit. 
Currently, Pixquare supports these modes:
  * Normal
  * Darken
  * Multiply
  * Color burn
  * Lighten
  * Screen
  * Color dodge
  * Overlay
  * Soft light
  * Hard light
  * Difference
  * Exclusion
  * Hue
  * Saturation
  * Color
  * Luminosity


###  Masking[](https://docs.pixquare.art/timeline-and-layers/layer-operations/concepts#masking)
![](https://docs.pixquare.art/~gitbook/image?url=https%3A%2F%2F1813203282-files.gitbook.io%2F%7E%2Ffiles%2Fv0%2Fb%2Fgitbook-x-prod.appspot.com%2Fo%2Fspaces%252FOddm4yDredA8gF0g7cDm%252Fuploads%252F5SXzbf27z1kpcOM6hGX0%252FMasking.png%3Falt%3Dmedia%26token%3Dec2c950c-220a-4304-b815-af83eb117195&width=768&dpr=3&quality=100&sign=a253c831f428c774b189fcb4dc51a3bd&sv=3)
There are 2 types of masks: cropping and clipping. 
  * Cropping mask: when a layer becomes a cropping mask of another one, its RGB values will be ignored, only the A channel is used to determine the alpha channel of the cropped layer by multiplying the cropping mask's alpha with the cropped layer's alpha.
  * Clipping mask: when a layer is clipped by another one, its alpha will be multiplied by the other layer's alpha, the RGB values are still used. In other words, the clipped layer's content will only show inside the clipping layer's content.


[ PreviousLayer operations ](https://docs.pixquare.art/timeline-and-layers/layer-operations)[ NextRegular layer's operations ](https://docs.pixquare.art/timeline-and-layers/layer-operations/regular-layers-operations)
