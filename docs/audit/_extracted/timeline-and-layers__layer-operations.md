# Layer operations
There are a lot of maneuvers built around the layer system. This page will provide us with guidance on the operations we can perform on all layer types. For specific actions on each layer type, please see the sub-pages.
[Regular layer's operations >](https://docs.pixquare.art/timeline-and-layers/layer-operations/regular-layers-operations)
[Reference layer's operations >](https://docs.pixquare.art/timeline-and-layers/layer-operations/reference-layers-operations)
[Tilemap layer's operations >](https://docs.pixquare.art/timeline-and-layers/layer-operations/tilemap-layers-operations)
[Group's operations >](https://docs.pixquare.art/timeline-and-layers/layer-operations/groups-operations)
###  Selection[](https://docs.pixquare.art/timeline-and-layers/layer-operations#selection)
Most operations will only affect the selected layers, so before going into the fun stuff, let's learn how to select the layers. 
There are 2 selection modes: individual and multi-selection.
The default mode is individual in which when we tap on a layer, it will select only that layer.
Multi-selection mode, as the name suggests, will allow us to select multiple layers at once. 
![](https://docs.pixquare.art/~gitbook/image?url=https%3A%2F%2F1813203282-files.gitbook.io%2F%7E%2Ffiles%2Fv0%2Fb%2Fgitbook-x-prod.appspot.com%2Fo%2Fspaces%252FOddm4yDredA8gF0g7cDm%252Fuploads%252FQACdkXUyMRa07ElcC7qH%252FLayer%2520select%2520button.png%3Falt%3Dmedia%26token%3Dfddeda59-cafd-487a-8a82-8207ac8533d9&width=768&dpr=3&quality=100&sign=d1671aa1d860af4446a19a53f50b88ef&sv=3)
To enable multi-selection mode, tap on the "Select" button on the top row, next to the lock button. In this mode, when we tap on a layer, it will toggle the selection status of only that layer, it won't un-select the other ones. There is also a check box on the left to toggle all layers at once. 
![](https://docs.pixquare.art/~gitbook/image?url=https%3A%2F%2F1813203282-files.gitbook.io%2F%7E%2Ffiles%2Fv0%2Fb%2Fgitbook-x-prod.appspot.com%2Fo%2Fspaces%252FOddm4yDredA8gF0g7cDm%252Fuploads%252Fn8zhCrV46GDSljJE1udq%252FLayer%2520select%2520done%2520button.png%3Falt%3Dmedia%26token%3D3d5a2abc-1b13-40a5-9e48-5c8092435f04&width=768&dpr=3&quality=100&sign=75525397e8ea343cea5cea0c4044c107&sv=3)
To exit multi-selection mode, tap the "Done" button.
###  Contextual menu[](https://docs.pixquare.art/timeline-and-layers/layer-operations#contextual-menu)
Artwork by [Mossy](https://x.com/MossyPixe)
To bring out the [contextual menu](https://docs.pixquare.art/interface-and-gestures/interface#id-10.-contextual-menu) for layers, you can:
  * Tap on the selected layer one more time
  * The contextual menu will auto-show if more than 1 layers are selected


###  Re-arrangement[](https://docs.pixquare.art/timeline-and-layers/layer-operations#re-arrangement)
To rearrange layers, select them, then long press on one of the selected layers (or just the layer if we select only one) and drag to the desired position. An indicator will appear to let us know where the new location is.
If we select multiple non-consecutive layers, they will be placed right on top of each other at the new place with the relative order among them preserved.
###  Removal[](https://docs.pixquare.art/timeline-and-layers/layer-operations#removal)
![](https://docs.pixquare.art/~gitbook/image?url=https%3A%2F%2F1813203282-files.gitbook.io%2F%7E%2Ffiles%2Fv0%2Fb%2Fgitbook-x-prod.appspot.com%2Fo%2Fspaces%252FOddm4yDredA8gF0g7cDm%252Fuploads%252FodViPWckynsYqPzor4ZX%252FLayer%2520remove%2520button.png%3Falt%3Dmedia%26token%3Df009af46-1fee-4a9b-8f5f-99ad8c44501b&width=768&dpr=3&quality=100&sign=ada638e688345262d93d2139f74a1ed2&sv=3)
To remove layers, select them, then tap on the remove layers button. A confirmation alert will show up, confirm it and they're gone.
###  Visibility[](https://docs.pixquare.art/timeline-and-layers/layer-operations#visibility)
Artwork by [UEVOXEL](https://twitter.com/UeVoxel)
Visibility determines whether or not a layer will be rendered on the canvas.
  * To toggle the visibility of a layer, tap on the eye icon of that layer.
  * To toggle the visibility of all selected layers, tap on the eye icon of one of the selected layers.
  * To toggle the visibility of all layers, tap on the eye icon of the top row.


###  Lock status[](https://docs.pixquare.art/timeline-and-layers/layer-operations#lock-status)
When a lock is locked, we cannot change the content of that layer anymore. This is to prevent accidental changes.
The way we toggle lock status is the same as [visibility](https://docs.pixquare.art/timeline-and-layers/layer-operations#visibility), except that we're using the lock icon instead of the eye icon.
When a group is locked, all of its children will be locked as well, regardless of their individual status.
###  Renaming/Opacity/Color/Blend mode[](https://docs.pixquare.art/timeline-and-layers/layer-operations#renaming-opacity-color-blend-mode)
![](https://docs.pixquare.art/~gitbook/image?url=https%3A%2F%2F1813203282-files.gitbook.io%2F%7E%2Ffiles%2Fv0%2Fb%2Fgitbook-x-prod.appspot.com%2Fo%2Fspaces%252FOddm4yDredA8gF0g7cDm%252Fuploads%252Fpzy5Q8A7xbbr4OtCX93S%252FLayer%2520properties.png%3Falt%3Dmedia%26token%3D3588e637-d801-4c3b-a8eb-f0cb2332ba29&width=768&dpr=3&quality=100&sign=16127c4d4c13a01b454b041e274657c0&sv=3)
Artwork by [Mossy](https://x.com/MossyPixe)
To perform any of these actions, [activate the contextual menu](https://docs.pixquare.art/timeline-and-layers/layer-operations#contextual-menu), then select Properties.
  * To rename, tap on the edit icon next to the layer name
  * All layers' opacity can be adjusted, including groups. Adjust the opacity using the slider.
  * To better visually differentiate layers in the layer panel, we can set the color for individual layers. 
    * To remove that color, set it to transparent color.
    * The color only affects the layer row in the panel, it won't have any effect on the content.


###  Copy/paste[](https://docs.pixquare.art/timeline-and-layers/layer-operations#copy-paste)
![](https://docs.pixquare.art/~gitbook/image?url=https%3A%2F%2F1813203282-files.gitbook.io%2F%7E%2Ffiles%2Fv0%2Fb%2Fgitbook-x-prod.appspot.com%2Fo%2Fspaces%252FOddm4yDredA8gF0g7cDm%252Fuploads%252FNjyBdEbSMSfzyVvsyWNt%252FClipboard%2520copy%253Acut.png%3Falt%3Dmedia%26token%3D838b1756-978b-492a-b59b-4827795c4236&width=768&dpr=3&quality=100&sign=277dbe7f5c18160084c9c4706664b2ca&sv=3)
Artwork by [FICO](https://x.com/FicoPx)
We can copy/cut and paste one or more layers/groups in Pixquare.
To copy/cut layers, long-press and drag the layer name, 2 boxes will appear: one for copying and one for cutting.
Drop the dragged layers into the corresponding box to perform the operation.
If we drag a selected layer, it will perform the operation for all selected layers, whereas if an unselected layer is dragged, it will operate on that layer only.
[ PreviousLayer types ](https://docs.pixquare.art/timeline-and-layers/layer-types)[ NextConcepts ](https://docs.pixquare.art/timeline-and-layers/layer-operations/concepts)
