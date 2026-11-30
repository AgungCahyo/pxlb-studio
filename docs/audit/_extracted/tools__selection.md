# Selection
![](https://docs.pixquare.art/~gitbook/image?url=https%3A%2F%2F1813203282-files.gitbook.io%2F%7E%2Ffiles%2Fv0%2Fb%2Fgitbook-x-prod.appspot.com%2Fo%2Fspaces%252FOddm4yDredA8gF0g7cDm%252Fuploads%252F6BKcFLIqWgNJyexuaIW8%252FSelection.png%3Falt%3Dmedia%26token%3D0cd45ced-8ddd-419d-a9f8-3c379f6d9519&width=768&dpr=3&quality=100&sign=2aa6039e70e7125d5daf52aa675c8ef3&sv=3)
###  What is selection?[](https://docs.pixquare.art/tools/selection#what-is-selection)
In a graphical software context, a selection is an area that has been selected. Changes will only be applied to this selected area. This helps prevent any unwanted changes to the remaining of the working space.
In Pixquare, the selected area will be marked with an animated dashed line surrounding the area.
Pixquare has an advanced selection tool with 5 selection types and 5 selection modes.
###  Selection types[](https://docs.pixquare.art/tools/selection#selection-types)
![](https://docs.pixquare.art/~gitbook/image?url=https%3A%2F%2F1813203282-files.gitbook.io%2F%7E%2Ffiles%2Fv0%2Fb%2Fgitbook-x-prod.appspot.com%2Fo%2Fspaces%252FOddm4yDredA8gF0g7cDm%252Fuploads%252F6JU3dy8SLBoH96wNgW8s%252FSelection%2520type.png%3Falt%3Dmedia%26token%3D50de30cc-fb1e-43ff-a0e4-63e1e6d5f17e&width=768&dpr=3&quality=100&sign=8a942d61756f634851b43f732373696c&sv=3)
  * Box - Drag to select a rectangle area
  * Ellipse - Drag to select an ellipse area
  * Lasso - Draw a stroke to select the area encapsulated inside the stroke. This works similarly to the [contour brush](https://docs.pixquare.art/tools/brush#contour), but instead of filling color, it selects the area
  * Polygon - Tap or drag to set the corner of a polygon, it will connect those points and then select the area surrounded by the polygon.
  * Magic wand - Tap to select all the pixels with the same color. It has 3 options: contiguous, tolerance, and sampling mode which work in the same way as the color bucket's options.
    * [Read more about contiguous >](https://docs.pixquare.art/tools/color-bucket#contiguous)
    * [Read more about tolerance >](https://docs.pixquare.art/tools/color-bucket#tolerance)
    * [Read more about sampling modes >](https://docs.pixquare.art/tools/color-bucket#sampling-mode)


###  Selection modes[](https://docs.pixquare.art/tools/selection#selection-modes)
![](https://docs.pixquare.art/~gitbook/image?url=https%3A%2F%2F1813203282-files.gitbook.io%2F%7E%2Ffiles%2Fv0%2Fb%2Fgitbook-x-prod.appspot.com%2Fo%2Fspaces%252FOddm4yDredA8gF0g7cDm%252Fuploads%252FHGIDR9g5xHzBto20nzbD%252FSelection%2520modes.png%3Falt%3Dmedia%26token%3D781d7398-2e8d-45af-94f8-a084659e7d71&width=768&dpr=3&quality=100&sign=87735eca017d4d5ed3c34bd770ef3d1a&sv=3)
  * Replace (individual) - When a new selection is made, it will replace the previous one.
  * Add (Union) - When a new selection is made, it will combine with the previous one.
  * Subtract - When a new selection is made, it doesn't select the new area, instead, it will deselect that area from the previous one.
  * Intersect - When a new selection is made, only the pixels that belong to both the new one and the previous one remain selected.
  * Exclusive - The opposite of Intersect, when a new selection, only pixels that either belong to the new one or the previous one (but not both) are selected.


When there is an active selection, we can simply tap on the canvas to deselect
We can use the "Select all" option to quickly select all the content of the current layer
###  Marching ants opacity[](https://docs.pixquare.art/tools/selection#marching-ants-opacity)
Sometimes the marching ants (the animated line around the selection) can be distracting. 
To mitigate that, we can adjust its opacity with the slider in the Selection tool option panel
[ PreviousShape ](https://docs.pixquare.art/tools/shape)[ NextColor bucket ](https://docs.pixquare.art/tools/color-bucket)
