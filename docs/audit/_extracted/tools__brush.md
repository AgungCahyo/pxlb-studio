# Brush
![](https://docs.pixquare.art/~gitbook/image?url=https%3A%2F%2F1813203282-files.gitbook.io%2F%7E%2Ffiles%2Fv0%2Fb%2Fgitbook-x-prod.appspot.com%2Fo%2Fspaces%252FOddm4yDredA8gF0g7cDm%252Fuploads%252FfG0QDSdoY9XcxVE01YXa%252FBrush.png%3Falt%3Dmedia%26token%3D8c696bf1-1127-4c0e-aa3a-7b25486436ef&width=768&dpr=3&quality=100&sign=8d66fae145a893b2d4718c85c887107c&sv=3)
This tool is simple, wherever we put or drag on the screen, it draws pixels there, but it does come with the most customization of all tools.
###  Brush types[](https://docs.pixquare.art/tools/brush#brush-types)
![](https://docs.pixquare.art/~gitbook/image?url=https%3A%2F%2F1813203282-files.gitbook.io%2F%7E%2Ffiles%2Fv0%2Fb%2Fgitbook-x-prod.appspot.com%2Fo%2Fspaces%252FOddm4yDredA8gF0g7cDm%252Fuploads%252FHHPDgXESMHdX4Z50ih7m%252FSimulator%2520Screenshot%2520-%2520iPad%2520Pro%2520%2811-inch%29%2520%284th%2520generation%29%2520-%25202024-01-31%2520at%252011.57.16.png%3Falt%3Dmedia%26token%3D1dc7cc4d-0352-40f3-86b9-181076fbf104&width=768&dpr=3&quality=100&sign=d5c99ec0a56fb8985f6fdad87fdc2210&sv=3)
We have 3 brush types with different utilities.
####  Regular brush[](https://docs.pixquare.art/tools/brush#regular-brush)
This is the simplest one, it draws solid strokes onto the canvas, using the properties of [stroke types](https://docs.pixquare.art/tools/brush#stroke-types).
####  Spray[](https://docs.pixquare.art/tools/brush#spray)
Instead of applying a continuous line like the regular brush, this brush type "sprays" random spots on the canvas using the current [stroke type](https://docs.pixquare.art/tools/brush#stroke-types).
This brush type is pressure-sensitive. We can adjust the intensity and the spray size of this brush type.
####  Spray with opacity[](https://docs.pixquare.art/tools/brush#spray-with-opacity)
Same as the [spray](https://docs.pixquare.art/tools/brush#spray) type, only that it will also randomize the opacity of each stamp.
###  Pixel-perfect[](https://docs.pixquare.art/tools/brush#pixel-perfect)
![](https://docs.pixquare.art/~gitbook/image?url=https%3A%2F%2F1813203282-files.gitbook.io%2F%7E%2Ffiles%2Fv0%2Fb%2Fgitbook-x-prod.appspot.com%2Fo%2Fspaces%252FOddm4yDredA8gF0g7cDm%252Fuploads%252FeBw8uHbEMQkgr1solAVo%252FPixel%2520perfect.png%3Falt%3Dmedia%26token%3D78b589f7-f52e-4023-a429-1fe2c82810b4&width=768&dpr=3&quality=100&sign=6d2d4182419e4e2e34013efc56b27727&sv=3)
Pixel-perfect off vs pixel-perfect on
Everyone wants smooth and sharp lines, this option is to assist with that. When pixel-perfect is on, Pixquare will make sure that the drawn stroke won't have "jittery" pixels.
###  Stabilizer[](https://docs.pixquare.art/tools/brush#stabilizer)
If our hands are shaking (from hunger probably :D), we can turn up the stabilizer to reduce the jaggedness of the strokes.
0 means no stabilizing
###  Watercolor[](https://docs.pixquare.art/tools/brush#watercolor)
![](https://docs.pixquare.art/~gitbook/image?url=https%3A%2F%2F1813203282-files.gitbook.io%2F%7E%2Ffiles%2Fv0%2Fb%2Fgitbook-x-prod.appspot.com%2Fo%2Fspaces%252FOddm4yDredA8gF0g7cDm%252Fuploads%252FUE8gS32BDQ5DZ35f1lsN%252FWatercolor.png%3Falt%3Dmedia%26token%3D0a8aa7b6-1de9-4131-8508-91238435183e&width=768&dpr=3&quality=100&sign=bd17f3a3e00cb2ab164cd30301c366b9&sv=3)
Watercolor off vs Water color on
This option is on by default, and when it's on, **translucent colors** (opacity < 100%) will blend with the existing colors. If this option is off, the new color will replace the existing ones on the canvas completely.
Watercolor is not available in [indexed color mode](https://docs.pixquare.art/misc/color-modes#indexed).
###  Pressure sensitivity[](https://docs.pixquare.art/tools/brush#pressure-sensitivity)
Apple pencil supports pressure sensitivity so Pixquare takes advantage of that to add the functionality to its toolset. With this option on, the size of the stroke will be dynamic based on how hard you're pressing on the screen.
A few things to note:
  * When this is on, a sub-menu will appear so that you can adjust the pressure curve range
  * The pressure curve range manifests based on the current size of the brush
  * If the touch is not from a pencil, it won't register the pressure.


###  Contour[](https://docs.pixquare.art/tools/brush#contour)
The contour brush will auto-connect the last and the first point of a stroke, then fill the area encapsulated by the stroke.
###  Dithering[](https://docs.pixquare.art/tools/brush#dithering)
Dithering is the pixel art term for painting intertwining patterns between 2 colors. In Pixquare, the dithering brush uses the current color as 1 color and transparent as the other color.
It relies on pressure to determine the pattern. Pressure 0 means all transparent, and 1 means it's all the current color. 
If we want the pattern to stay constant, we can drag both the lower bound and upper bound of the dithering intensity to the same value.
There are also presets of all possible dithering patterns that we can select as well.
When Contour is on, dithering will be disabled.
###  Stroke types[](https://docs.pixquare.art/tools/brush#stroke-types)
![](https://docs.pixquare.art/~gitbook/image?url=https%3A%2F%2F1813203282-files.gitbook.io%2F%7E%2Ffiles%2Fv0%2Fb%2Fgitbook-x-prod.appspot.com%2Fo%2Fspaces%252FOddm4yDredA8gF0g7cDm%252Fuploads%252FRfSzDfe7u12seN9369TR%252FStroke%2520types.png%3Falt%3Dmedia%26token%3Da744a800-cba2-4b88-9870-49d1b677cefa&width=768&dpr=3&quality=100&sign=5454ea3a223edbde99a598a2978d98fc&sv=3)
####  Round and square[](https://docs.pixquare.art/tools/brush#round-and-square)
These are just the shapes of the brush tip, circle or square
####  Spray and spray with opacity[](https://docs.pixquare.art/tools/brush#spray-and-spray-with-opacity)
These will put random pixels within the radius of the brush. The only difference between them is that spray with opacity will also randomize the opacity of the new pixels. 
We can also adjust the intensity of these 2 stroke types.
####  Jumble[](https://docs.pixquare.art/tools/brush#jumble)
This stroke type will jumble and mix the existing pixels inside its radius. If we want to randomly reorder some pixels in an area, this is perfect for that.
####  Blur[](https://docs.pixquare.art/tools/brush#blur)
Blur brush applies a simple radial blur (3x3 size) to the pixels.
####  Custom[](https://docs.pixquare.art/tools/brush#custom)
Create and use custom shapes of the brush yourself or import it from other sources.
[Read more >](https://docs.pixquare.art/tools/brush/custom-brush)
Jumble and Blur stroke types are not available in spray brush type.
[ PreviousMove ](https://docs.pixquare.art/tools/move)[ NextCustom brush ](https://docs.pixquare.art/tools/brush/custom-brush)
