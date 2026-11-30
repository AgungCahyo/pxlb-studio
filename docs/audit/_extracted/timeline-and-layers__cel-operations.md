# Cel operations
![](https://docs.pixquare.art/~gitbook/image?url=https%3A%2F%2F1813203282-files.gitbook.io%2F%7E%2Ffiles%2Fv0%2Fb%2Fgitbook-x-prod.appspot.com%2Fo%2Fspaces%252FOddm4yDredA8gF0g7cDm%252Fuploads%252FfTiOjYinn5hpyXnyVdaI%252FCels.png%3Falt%3Dmedia%26token%3De2c06546-3d54-484d-87ea-7f031d378e65&width=768&dpr=3&quality=100&sign=d76e3274fab0f6f3dae6c023cb7591e3&sv=3)
###  What are cels?[](https://docs.pixquare.art/timeline-and-layers/cel-operations#what-are-cels)
In Pixquare's timeline panel, we have layers (y-axis) and frames (x-axis), together they create a grid of cels. So a cels is an intersection of a layer and a frame.
###  Selection[](https://docs.pixquare.art/timeline-and-layers/cel-operations#selection)
To select a cel, simply tap on it :D.
###  Cel opacity[](https://docs.pixquare.art/timeline-and-layers/cel-operations#cel-opacity)
When we set the opacity for a layer, all its cels will inherit that opacity by default. However, we can set each cel's opacity individually.
To do that, tap on a cel twice to show the contextual menu, then select Opacity to adjust. If we want to remove the individual opacity and use the layer's opacity, select the remove button next to the slider.
###  Shifting[](https://docs.pixquare.art/timeline-and-layers/cel-operations#shifting)
Shift the selected cels to the left or right.
Check Swapping if we want the next/previous cel to move to the place of the first/last selected cel. Otherwise, shifting cels will leave empty cels behind.
###  Cell z-index[](https://docs.pixquare.art/timeline-and-layers/cel-operations#cell-z-index)
It's not common, but occasionally, we want the cel to have a different/elevated z-index from its layer.
To adjust a cel's z-index, tap on it twice to show the contextual menu, then select Z-index option. 
Cels with custom z-index will have a z symbol above their dots.
###  Custom Data[](https://docs.pixquare.art/timeline-and-layers/cel-operations#custom-data)
Sometimes it's useful to attach some extra custom data to each cel. 
To attach a string to a cel, tap on it twice to show the contextual menu, then select Custom data option, and enter the string.
Cels with custom data will have a document symbol above their dots.
###  Deleting[](https://docs.pixquare.art/timeline-and-layers/cel-operations#deleting)
This is different from deleting the content of a cel. Deleting cels will also shift the following cels to the left to fill the gap left behind by deleted cels.
###  Linking[](https://docs.pixquare.art/timeline-and-layers/cel-operations#linking)
![](https://docs.pixquare.art/~gitbook/image?url=https%3A%2F%2F1813203282-files.gitbook.io%2F%7E%2Ffiles%2Fv0%2Fb%2Fgitbook-x-prod.appspot.com%2Fo%2Fspaces%252FOddm4yDredA8gF0g7cDm%252Fuploads%252FheQR5bQNBe6xCKJz8Oun%252FLink%2520cels.png%3Falt%3Dmedia%26token%3D154ff751-6e09-4525-9879-bb045dd0884b&width=768&dpr=3&quality=100&sign=89f2a0376f303119499f7903071b7860&sv=3)
Cels of the same layer can be linked together. When linked, they will have the same content, so editing one will affect all of them. This is particularly helpful with static objects/backgrounds of animation clips.
To link cels, select the layers and frames. This effectively selects the cels. If we want, we can enter the multi-selection mode of the layers and frame, then tap the individual cels. The [contextual menu](https://docs.pixquare.art/interface-and-gestures/interface#id-10.-contextual-menu) will show up with a Link button, tap it to link the selected cels.
Note: when linking, the content of the first cel will be chosen to be the content for all linked cels
###  Linking when duplicating frames[](https://docs.pixquare.art/timeline-and-layers/cel-operations#linking-when-duplicating-frames)
![](https://docs.pixquare.art/~gitbook/image?url=https%3A%2F%2F1813203282-files.gitbook.io%2F%7E%2Ffiles%2Fv0%2Fb%2Fgitbook-x-prod.appspot.com%2Fo%2Fspaces%252FOddm4yDredA8gF0g7cDm%252Fuploads%252Fxx9kIpE3PYLWTXia2bSz%252FLink%2520unlink%2520button.png%3Falt%3Dmedia%26token%3Dbb17736a-17af-49e6-b19c-835593858d5a&width=768&dpr=3&quality=100&sign=5f949985ecb5c151397c1bb832262100&sv=3)
If we take a closer look at the layer row, we'll see a button to the left of its name. This button has 2 states:
  * Unlinked (2 dots): When duplicating a frame, the new cel of the layer won't be linked.
  * Linked (a long dot): When duplicating a frame, it will automatically link the new cel of this layer.


###  Unlinking[](https://docs.pixquare.art/timeline-and-layers/cel-operations#unlinking)
To unlink cels, select them and the Unlink from the [contextual menu](https://docs.pixquare.art/timeline-and-layers/frame-operations#contextual-menu).
###  Copy/paste[](https://docs.pixquare.art/timeline-and-layers/cel-operations#copy-paste)
![](https://docs.pixquare.art/~gitbook/image?url=https%3A%2F%2F1813203282-files.gitbook.io%2F%7E%2Ffiles%2Fv0%2Fb%2Fgitbook-x-prod.appspot.com%2Fo%2Fspaces%252FOddm4yDredA8gF0g7cDm%252Fuploads%252FNjyBdEbSMSfzyVvsyWNt%252FClipboard%2520copy%253Acut.png%3Falt%3Dmedia%26token%3D838b1756-978b-492a-b59b-4827795c4236&width=768&dpr=3&quality=100&sign=277dbe7f5c18160084c9c4706664b2ca&sv=3)
Artwork by [FICO](https://x.com/FicoPx)
We can copy/cut and paste one or more cels in Pixquare.
To copy/cut cels, long press and drag the cels, 2 boxes will appear: one for copying and one for cutting.
Drop the dragged cels into the corresponding box to perform the operation.
[ PreviousFrame operations ](https://docs.pixquare.art/timeline-and-layers/frame-operations)[ NextOverview ](https://docs.pixquare.art/palette/overview)
