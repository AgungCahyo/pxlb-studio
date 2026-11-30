# Move
![](https://docs.pixquare.art/~gitbook/image?url=https%3A%2F%2F1813203282-files.gitbook.io%2F%7E%2Ffiles%2Fv0%2Fb%2Fgitbook-x-prod.appspot.com%2Fo%2Fspaces%252FOddm4yDredA8gF0g7cDm%252Fuploads%252FGkyoIMyLp8RJzzezOej8%252FMove.png%3Falt%3Dmedia%26token%3D71af1253-bfe8-4cd4-9855-f715bc186df4&width=768&dpr=3&quality=100&sign=f9ace0883b2a1ed54157c08ddf1c4d28&sv=3)
Artwork by [chili](https://x.com/ryviolie)
With the Move tool, we can move content around, resize, rotate, skew, or perspective transform it.
There are a few things to note:
  * Move tool can work with multiple layers of the same type at once but cannot work with multiple layer types at the same time. Read more about layer types [here](https://docs.pixquare.art/timeline-and-layers/layer-types).
  * Move tool can work with multiple frames at once too.
  * Move tool can work with folder.
  * When the Move tool is selected, if there is an active selection, it will work with that selection, if there is no selection, it will automatically select all the content of the selected layers and work with that content.
  * A few options are only available when the Move tool is active:
    * Clear content
    * Flip vertically
    * Flip horizontally
  * There are 3 transform modes: scaling, skewing, and perspective.


###  Snapping[](https://docs.pixquare.art/tools/move#snapping)
We can enable snapping for the Move tool, if enabled, it will snap the rotation to multiples of 90 degrees (0, 90, 180, 270) and content movement will snap to the content boundary of other layers.
###  Rotsprite[](https://docs.pixquare.art/tools/move#rotsprite)
Rotsprite is a content rotation technique that preserves clean edges. Pixquare has its own implementation of rotsprite which is more performant but does not work as well as the [original rotprite](https://info.sonicretro.org/RotSprite).
###  Precise move[](https://docs.pixquare.art/tools/move#precise-move)
![](https://docs.pixquare.art/~gitbook/image?url=https%3A%2F%2F1813203282-files.gitbook.io%2F%7E%2Ffiles%2Fv0%2Fb%2Fgitbook-x-prod.appspot.com%2Fo%2Fspaces%252FOddm4yDredA8gF0g7cDm%252Fuploads%252FEHozppbxZWFlJVM2UfnJ%252Fimage.png%3Falt%3Dmedia%26token%3Da683ea94-6981-4a55-affd-f2dad678ffe7&width=768&dpr=3&quality=100&sign=d5f0ab45183ecf79373ded1dedac91a9&sv=3)
Sometimes moving content using touch drag is not very precise. On desktop, we usually use arrow keys to move content directionally, so to simulate that, Precise move was implemented.
[ PreviousOverview ](https://docs.pixquare.art/tools/overview)[ NextBrush ](https://docs.pixquare.art/tools/brush)
