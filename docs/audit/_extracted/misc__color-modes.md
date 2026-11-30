# Color modes
![](https://docs.pixquare.art/~gitbook/image?url=https%3A%2F%2F1813203282-files.gitbook.io%2F%7E%2Ffiles%2Fv0%2Fb%2Fgitbook-x-prod.appspot.com%2Fo%2Fspaces%252FOddm4yDredA8gF0g7cDm%252Fuploads%252FeJm75EyGXS7WSodN8zBM%252FColor%2520modes.png%3Falt%3Dmedia%26token%3D477bcd48-f5c6-4246-b6e9-5b2230040466&width=768&dpr=3&quality=100&sign=1b8e16143caa43e95d2dacbc8dd448fe&sv=3)
When creating a new artwork, we'll have the option to choose which color mode to use like. 
###  RGBA[](https://docs.pixquare.art/misc/color-modes#rgba)
In this mode, colors on the canvas are saved as RGBA data. With this, each pixel is independent of each other and the palette.
The color palette in this mode is only a quick way of selecting a color, no more no less.
In this mode, we have more freedom in what we can put on the canvas.
However, because all pixels are independent, we do not have as much control over them. When we want to change something, we must do that on the pixel level.
###  Indexed[](https://docs.pixquare.art/misc/color-modes#indexed)
In this mode, the canvas doesn't contain RGBA colors, instead, it contains indexes that will be mapped to the color with the same index in the palette. For example, if the first color of the palette is red, every pixel on the canvas that has the index 1 will be red, and when we draw, we don't paint FF0000 to the canvas, we paint number 1 on the pixels.
Because of this, we cannot just draw any color onto the canvas, but only those that are in the palette.
This limits our freedom, however, it gives us control of the pixels. Now if we want to replace colors, we simply need to replace the palette and the entire canvas will be updated as well.
The palette in Pixquare has a max color count of 254, so this is also another limitation of the indexed mode.
Blend mode and layer opacity still work in indexed more, so theoretically, we have more than just 254 colors
[ PreviousOverview ](https://docs.pixquare.art/misc/overview)[ NextTilemap/tileset system ](https://docs.pixquare.art/misc/tilemap-tileset-system)
