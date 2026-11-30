# Color bucket
![](https://docs.pixquare.art/~gitbook/image?url=https%3A%2F%2F1813203282-files.gitbook.io%2F%7E%2Ffiles%2Fv0%2Fb%2Fgitbook-x-prod.appspot.com%2Fo%2Fspaces%252FOddm4yDredA8gF0g7cDm%252Fuploads%252FZ93f6UCtRbLqXdXpLFju%252FColor%2520bucket.png%3Falt%3Dmedia%26token%3Dc7ee1679-0937-402b-bd38-941f24072848&width=768&dpr=3&quality=100&sign=b097cfabbb39e72b608f4252a116eca8&sv=3)
Use the color bucket if we want to quickly fill an area with a color or a gradient.
This tool has the watercolor option. [Read more about watercolor >](https://docs.pixquare.art/tools/brush#watercolor)
###  Options[](https://docs.pixquare.art/tools/color-bucket#options)
The color bucket comes with a few customizable options.
####  Contiguous[](https://docs.pixquare.art/tools/color-bucket#contiguous)
If the Contiguous option is on, only pixels that are contiguous (connected) to the original pixel will be affected, if it's off, it will affect all pixels on the entire canvas regardless of whether they are connected.
When Contiguous is enabled, we have the option to select which corners are counted as connected.
####  Tolerance[](https://docs.pixquare.art/tools/color-bucket#tolerance)
Adjust the **Tolerance** to allow "wiggling room", meaning that if the 2 colors are within the tolerance range, they will be counted as an identical color.
Tolerance will behave differently in different [color modes](https://docs.pixquare.art/misc/color-modes):
  * RGB: It will compare the RGB channel values
  * Indexed: It will compare the indices in the palette


###  Fill modes[](https://docs.pixquare.art/tools/color-bucket#fill-modes)
![](https://docs.pixquare.art/~gitbook/image?url=https%3A%2F%2F1813203282-files.gitbook.io%2F%7E%2Ffiles%2Fv0%2Fb%2Fgitbook-x-prod.appspot.com%2Fo%2Fspaces%252FOddm4yDredA8gF0g7cDm%252Fuploads%252FouLZWbtoYGIFKcSzM31g%252FFill%2520mode.png%3Falt%3Dmedia%26token%3Dcea3857e-dcb5-4ddf-896e-890904efa666&width=768&dpr=3&quality=100&sign=de75caecc642559e5a8f59e018de192c&sv=3)
####  Solid color[](https://docs.pixquare.art/tools/color-bucket#solid-color)
This mode will simply use the current color to fill, nothing special.
####  Linear gradient[](https://docs.pixquare.art/tools/color-bucket#linear-gradient)
This will fill the area with a linear gradient. After adding the anchor colors, drag the pencil from the start point to the endpoint of the gradient.
We can also select to use dithering instead of a smooth interpolation. For the gradient fill specifically, we have 2 more dithering modes: Noise and Stripe. [Read more about dithering >](https://docs.pixquare.art/tools/brush#dithering)
For the no-dithering option, the colors between the selected colors are different in different [color modes](https://docs.pixquare.art/misc/color-modes):
  * RGB: RGB values will be interpolated.
  * Indexed: The palette indices will be interpolated.


Linear gradient also has the "Perfect angle" option which will snap the angle to increments of 45 degrees
####  Radial gradient[](https://docs.pixquare.art/tools/color-bucket#radial-gradient)
The same as the [linear gradient](https://docs.pixquare.art/tools/color-bucket#linear-gradient), except that it's radial instead of linear. The center of the gradient will be the start coordinate.
###  Sampling mode[](https://docs.pixquare.art/tools/color-bucket#sampling-mode)
There are 3 modes for sampling.
####  Selected layer[](https://docs.pixquare.art/tools/color-bucket#selected-layer)
This is the default mode for the color bucket tool. In this mode, it simply uses the content of the selected layer to fill.
####  Sampling layer[](https://docs.pixquare.art/tools/color-bucket#sampling-layer)
This is also called the referencing layer in some other software. 
When turned on, a box will appear, we can long-press drag a layer (from the layer panel) to this box to make it the active sampling layer. Once set, the color bucket tool will use the active sampling layer to determine fill boundaries instead of the selected color in the layer panel.
This is particularly useful when we want to separate the outline and the color layers.
####  Visible layers[](https://docs.pixquare.art/tools/color-bucket#visible-layers)
In this mode, anything that is visible on the canvas will be used at the sampling content.
[ PreviousSelection ](https://docs.pixquare.art/tools/selection)[ NextEye dropper ](https://docs.pixquare.art/tools/eye-dropper)
