# Tilemap/tileset system
Before we can do anything with the tileset, we need to create a tilemap layer first. See how we do that [here](https://docs.pixquare.art/timeline-and-layers/layer-operations/tilemap-layers-operations#new-tilemap-layer).
Note that we can only operate with the tileset/tilemap system when the tilemap layer is selected.
###  Know the tileset window[](https://docs.pixquare.art/misc/tilemap-tileset-system#know-the-tileset-window)
![](https://docs.pixquare.art/~gitbook/image?url=https%3A%2F%2F1813203282-files.gitbook.io%2F%7E%2Ffiles%2Fv0%2Fb%2Fgitbook-x-prod.appspot.com%2Fo%2Fspaces%252FOddm4yDredA8gF0g7cDm%252Fuploads%252FizVTkpsAUVJdmYWdozaU%252FTileset.png%3Falt%3Dmedia%26token%3D7d562764-7f93-463d-9bee-1ec5d2870ad1&width=768&dpr=3&quality=100&sign=767adfe1628820f9c92e5762ec6f5e38&sv=3)
Artwork by [TransientCode](https://x.com/TransientCode)
  1. Tools (on the left side) - similar to regular drawing tools, but for tiles
    1. Move
    2. Brush
    3. Eraser
    4. Tile bucket
    5. Eyedropper
  2. Actions (Top bar)
    1. Panel resize
    2. New empty tile
    3. Duplicate tile
    4. Remove tiles
  3. Option panel
    1. Top bar
      1. Tileset name
      2. Edit name
      3. Merge tileset
      4. Export tileset
    2. Reorder mode
      1. Move - move the dragged tiles to the new position, shifting all tiles in between
      2. Swap - Swap the position of the source and target tiles, and the in-between tiles remain in the same positions
    3. Multi-tile placement: If multiple tiles are selected, this determines how the brush and bucket will place them onto the tilemap.
      1. Random
      2. In-order
    4. Arrangement
      1. Packed - Tiles are tightly placed from left to right, top to bottom
      2. Anywhere - We can insert gaps between tiles to better align with the custom arrangements
    5. Tiles per row
    6. Auto new tiles - If this options is on, new tiles will be added automatically to the tileset and the tilemap as we draw onto unassigned tiles on the tilemap
    7. Canvas grid customization
    8. Remove duplicates - Remove any duplicate tiles and only keep one; the placements on the tilemaps will update to the only remaining tile as well.
    9. Remove empties - Remove all empty tiles; the placements on the tilemaps will be removed too.


###  Assign tile to the tilemap[](https://docs.pixquare.art/misc/tilemap-tileset-system#assign-tile-to-the-tilemap)
####  Manual placement[](https://docs.pixquare.art/misc/tilemap-tileset-system#manual-placement)
To assign tiles to the grid on the canvas, we need to first select the tile(s). Tap on a tile to select it. To select multiple tiles, tap on the box next to the More (...) button, then tap on each tile to toggle its selection.
The selected tiles will have a border around them. Now select a tile tool (brush or tile bucket) and then draw the tiles onto the canvas.
When multiple tiles are selected, we can choose to a placement strategy: random or in-order.
We can also move the assignment around with the move tool. If there is an active selection, it will move all tiles selected by that selection, if there isn't one, it will only move 1 tile at a time.
Removing an assignment is the same as assigning tiles, but we need to select the eraser button instead of the brush/tile bucket.
We can use the tile eyedropper to select a tile on the canvas, similar to how we pick a color using color eyedropper.
####  Auto new tiles[](https://docs.pixquare.art/misc/tilemap-tileset-system#auto-new-tiles)
When auto new tiles option is enabled, we can just draw on the canvas and new tiles will be added automatically
###  Reorder tiles[](https://docs.pixquare.art/misc/tilemap-tileset-system#reorder-tiles)
To reorder tiles within the tileset, we need to long-press on a tile**and** then drag it to the new position. If the dragged tile is one of the selected tiles, it will move all selected tiles together. The assignment on the tilemap grid will be updated automatically to match the new order.
###  Import/Export[](https://docs.pixquare.art/misc/tilemap-tileset-system#import-export)
There are 2 supported file types for tilesets: 
  * `pxts`: Pixquare's own tileset file format, for effortless transfer within Pixquare 
  * `png`: For better compatibility with other software and game engines


We can also convert regular layers into tilemap layers. To do that active the contextual menu, then tap "New tilemap layer".
####  Tileset exporting[](https://docs.pixquare.art/misc/tilemap-tileset-system#tileset-exporting)
![](https://docs.pixquare.art/~gitbook/image?url=https%3A%2F%2F1813203282-files.gitbook.io%2F%7E%2Ffiles%2Fv0%2Fb%2Fgitbook-x-prod.appspot.com%2Fo%2Fspaces%252FOddm4yDredA8gF0g7cDm%252Fuploads%252FwqXxuF1K9Dcd4dD8gJRf%252FTileset%2520exporting.png%3Falt%3Dmedia%26token%3Db1cc232b-6ae6-4356-a862-8b0709ef1882&width=768&dpr=3&quality=100&sign=091627f328a995913a6ba59badb23b5d&sv=3)
To access this menu, select the "..." button of the tileset panel, then "Export"
These tinkerings are only needed for `png` format. We can select "Individual PNGs" to export the tiles into individual pngs instead of in one sheet.
####  Tileset importing[](https://docs.pixquare.art/misc/tilemap-tileset-system#tileset-importing)
![](https://docs.pixquare.art/~gitbook/image?url=https%3A%2F%2F1813203282-files.gitbook.io%2F%7E%2Ffiles%2Fv0%2Fb%2Fgitbook-x-prod.appspot.com%2Fo%2Fspaces%252FOddm4yDredA8gF0g7cDm%252Fuploads%252FYPr5rnc1k4mZJgKgF4KN%252FTIleset%2520importing.png%3Falt%3Dmedia%26token%3Daaf89745-2572-4043-8787-4549dddd8d4f&width=768&dpr=3&quality=100&sign=bc1e1efa50b514a75171752ffaeeec09&sv=3)
We can import tilesets when we create new tilemap layers. And again, `pxts` file will just work, while png importing will require tinkering like the above image.
####  Tileset merge[](https://docs.pixquare.art/misc/tilemap-tileset-system#tileset-merge)
Tap on the merge icon to start the process. We can only merge tilesets with the same tile size. When merging, the receiving tileset will have the tiles of the merged tileset while the merged tileset remains unchanged.
###  What else?[](https://docs.pixquare.art/misc/tilemap-tileset-system#what-else)
That's it, we can now start drawing and see the magic of the tileset system.
We can animate tilemap layers just like regular layers.
If we hold the tileset button, it will temporarily toggle the canvas grid on/off
[ PreviousColor modes ](https://docs.pixquare.art/misc/color-modes)[ NextClipboard (copy/paste) ](https://docs.pixquare.art/misc/clipboard-copy-paste)
