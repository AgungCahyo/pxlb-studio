# Layer types
![](https://docs.pixquare.art/~gitbook/image?url=https%3A%2F%2F1813203282-files.gitbook.io%2F%7E%2Ffiles%2Fv0%2Fb%2Fgitbook-x-prod.appspot.com%2Fo%2Fspaces%252FOddm4yDredA8gF0g7cDm%252Fuploads%252FQroMvmQzUIQvk5IVheLH%252FLayer%2520types.png%3Falt%3Dmedia%26token%3D584b364a-25ac-4edd-9741-1a70f13ada0d&width=768&dpr=3&quality=100&sign=f1f8006ba651da8d23c1c12fc5ef1623&sv=3)
###  What is a layer?[](https://docs.pixquare.art/timeline-and-layers/layer-types#what-is-a-layer)
For those who are familiar with graphical software, this section might be skipped. 
Imagine we're holding a stack of clear plastic films and a bunch of markers. We take them out of the stack one by one and start drawing on each film separately, then at the end, we stack them up again. Now we look at that stack and see only one drawing resulting from all of our separate doodles, one on top of another, the one above will cover a bit (if not entirely) the one below.
That's the real-life representation of layers. Each layer is a plastic film, and in Pixquare, we're doing the same thing, stacking layers on top of each other to create a final image.
Pixquare provides several layer types: regular layer, reference layer, and tilemap layer.
###  Regular layer[](https://docs.pixquare.art/timeline-and-layers/layer-types#regular-layer)
This is probably the most used layer type. With this layer, we can draw on them with [tools](https://docs.pixquare.art/tools/overview). There is not much more to it :D.
###  Reference layer[](https://docs.pixquare.art/timeline-and-layers/layer-types#reference-layer)
Sometimes it's useful to have a reference image while sketching. And it's even better if that image can be right on the canvas so it's easier to see or even trace along if needed. The reference layer is here to help with that.
We can import images from our device into Pixquare as a displayable reference layer right into the canvas and manage them in the layer stack.
As this is only for referencing purposes, we cannot draw on this layer. However, we can [rasterize](https://docs.pixquare.art/timeline-and-layers/layer-operations/reference-layers-operations#rasterize) it to make it a regular layer and start doodling on it.
When importing a GIF, its frames will line up with the artwork's frame
###  Tilemap layer[](https://docs.pixquare.art/timeline-and-layers/layer-types#tilemap-layer)
When developing a game, a common task is to create a tileset to build the in-game world. To make the tiles connect seamlessly, we need some special assistants. The tilemap layer is designed to support this as it has some special properties that make creating repeated patterns easier.
There is a complicated system that comes with the tilemap layer, we can read more about the tilemap/tileset system [here](https://docs.pixquare.art/misc/tilemap-tileset-system).
###  Magic layer[](https://docs.pixquare.art/timeline-and-layers/layer-types#magic-layer)
Pixquare uses the frame-by-frame animation approach, which means we need to draw each frame separately. However, with magic layers, we only need to draw 1 frame and let Pixquare handle the animation.
###  Group[](https://docs.pixquare.art/timeline-and-layers/layer-types#group)
This is not a layer per se, but it is a super useful element to help organize the layer stack. Similar to a file system folder, a group is just a container of other layers and groups. Using groups, we can build clean and intricate hierarchies of layers which makes navigating complex artwork a piece of cake.
[ PreviousOverview ](https://docs.pixquare.art/timeline-and-layers/overview)[ NextLayer operations ](https://docs.pixquare.art/timeline-and-layers/layer-operations)
