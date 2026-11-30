# Post-processing
If one is familiar with post-processing from game engines, he/she will feel right at home with this one.
Post-processing is a non-destructive effect that we can apply to the canvas to enhance it's visual.
Pixquare supports many effects that we can apply simultaneously, and we can add as many effect as we want.
Even though we can apply multiple effects simultaneously, we cannot apply the same effect more than once.
Note that the order in which we apply the effects will yield different final result.
Post-processing will have different results on the working canvas and the exported image. Size multiplier is the deciding factor of how big/small the differences are.
All effects have a toggle for "Pixel-independent". Pixel-independent means the app will use the screen's pixel as the unit, and inversely, pixel-dependent means it will use the canvas pixel as the unit when doing calculation.
###  CRT[](https://docs.pixquare.art/tools/additional-tools/post-processing#crt)
![](https://docs.pixquare.art/~gitbook/image?url=https%3A%2F%2F1813203282-files.gitbook.io%2F%7E%2Ffiles%2Fv0%2Fb%2Fgitbook-x-prod.appspot.com%2Fo%2Fspaces%252FOddm4yDredA8gF0g7cDm%252Fuploads%252FOmNaYxs3un9x9NNuqOKz%252FCRT.png%3Falt%3Dmedia%26token%3D2e06bd14-50f8-4603-8a53-c2d3bbbec1ec&width=768&dpr=3&quality=100&sign=ae5efd6d35b005c45555bc883102e6e0&sv=3)
Artwork by Thuy An
This effect simulates the effect of the retro CRT display. The options for this effect are quite self-explanatory, so we won't go into their details.
###  Vignette[](https://docs.pixquare.art/tools/additional-tools/post-processing#vignette)
![](https://docs.pixquare.art/~gitbook/image?url=https%3A%2F%2F1813203282-files.gitbook.io%2F%7E%2Ffiles%2Fv0%2Fb%2Fgitbook-x-prod.appspot.com%2Fo%2Fspaces%252FOddm4yDredA8gF0g7cDm%252Fuploads%252FCPSKo39dKsFHO45vnUlQ%252FVignette.png%3Falt%3Dmedia%26token%3D96e03972-01e0-4096-81f6-51706c0e33d8&width=768&dpr=3&quality=100&sign=35fc691d6e36c74b62c46440451c9318&sv=3)
Artwork by [Tonio](https://x.com/TonioPxl)
This effect darkens the edges of the canvas
###  Bloom[](https://docs.pixquare.art/tools/additional-tools/post-processing#bloom)
![](https://docs.pixquare.art/~gitbook/image?url=https%3A%2F%2F1813203282-files.gitbook.io%2F%7E%2Ffiles%2Fv0%2Fb%2Fgitbook-x-prod.appspot.com%2Fo%2Fspaces%252FOddm4yDredA8gF0g7cDm%252Fuploads%252FRPJZwqsmUXjP7jSwJ6rF%252FBloom.png%3Falt%3Dmedia%26token%3D2fa39ec9-aff5-4942-8c63-65392940ccff&width=768&dpr=3&quality=100&sign=be1a99473a5604598853577db3bfa031&sv=3)
Artwork by [08games](https://x.com/the08games)
Add some glow around the bright areas of the canvas.
  * Threshold: This will determine which color is categorized as bright. Color with the lightness (in HSL space) above the threshold will be bright. Only bright pixels can contribute the the bloom color.
  * Radius: The bloom blending radius. In other words, how far a bright pixel can have an impact on other pixels.


###  Round pixel[](https://docs.pixquare.art/tools/additional-tools/post-processing#round-pixel)
![](https://docs.pixquare.art/~gitbook/image?url=https%3A%2F%2F1813203282-files.gitbook.io%2F%7E%2Ffiles%2Fv0%2Fb%2Fgitbook-x-prod.appspot.com%2Fo%2Fspaces%252FOddm4yDredA8gF0g7cDm%252Fuploads%252FEb96uPIcLdaJD8l4cAUu%252FRound%2520pixel.png%3Falt%3Dmedia%26token%3D52e7ec38-4aae-42b5-be96-b44d64a99253&width=768&dpr=3&quality=100&sign=81f3ded9a0ccc60baa2edefbe981590e&sv=3)
Turn square pixels into round ones.
  * Contiguous: if this option is on, contiguous pixels with the same color will be connected and their adjacent edges won't be rounded
  * Background color: fill color for the gaps
  * Intensity: corner radius for the rounded pixels


[ PreviousAnti-aliasing (AA) ](https://docs.pixquare.art/tools/additional-tools/anti-aliasing-aa)[ NextColor remap ](https://docs.pixquare.art/tools/additional-tools/color-remap)
