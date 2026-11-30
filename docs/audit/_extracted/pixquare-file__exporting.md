# Exporting
There are 2 entry points for us to export a .px files:
  * [In the General tab of settings](https://docs.pixquare.art/settings/general#id-8.-export-artwork)
  * [In file actions](https://docs.pixquare.art/gallery/file-operations)


![](https://docs.pixquare.art/~gitbook/image?url=https%3A%2F%2F1813203282-files.gitbook.io%2F%7E%2Ffiles%2Fv0%2Fb%2Fgitbook-x-prod.appspot.com%2Fo%2Fspaces%252FOddm4yDredA8gF0g7cDm%252Fuploads%252FEmLHBqRBhUItDcOzneOP%252FFile%2520PNG%2520export.png%3Falt%3Dmedia%26token%3D2550d5da-9d03-41da-8193-48c9dbd92164&width=768&dpr=3&quality=100&sign=5d5fd4f1fc785da3ed1d0bfdb4bc313e&sv=3)
###  File extension[](https://docs.pixquare.art/pixquare-file/exporting#file-extension)
We can export to these formats:
  * PNG
  * BMP
  * JPEG
  * GIF
  * MOV
  * APNG (exported files will have .png extension)
  * Sprite-sheet
  * ASEPRITE
  * PSD
  * Timelapse


When selecting a particular format, it will give us a different set of parameters that we can adjust to fit our purpose.
When PNG is selected for an [indexed](https://docs.pixquare.art/misc/color-modes#indexed) file, we also have the option to export it as an indexed PNG.
####  Timelapse exporting[](https://docs.pixquare.art/pixquare-file/exporting#timelapse-exporting)
When we draw in Pixquare, the app will automatically record the changes so that we can export the timelapse of the progress any time we want. 
The data for the timelapse video are stored in `timelapse_videos` folder. We can clear this in the [gallery settings](https://docs.pixquare.art/gallery/misc#clear-timelapse-recording).
###  File name[](https://docs.pixquare.art/pixquare-file/exporting#file-name)
The name of the exported file
###  Layers[](https://docs.pixquare.art/pixquare-file/exporting#layers)
Pixquare supports exporting with dynamic layer sets. We can select to export only visible layers, all layers, or only selected ones. We can also select layers individually if the previous two are not what we want.
When exporting PNG, we can also select `Individual PNGs` to export each layer into a separate PNG file.
###  Frames[](https://docs.pixquare.art/pixquare-file/exporting#frames)
Same as layers, we can also select precisely which frame to export. We can either select all frames or pick out the frames that we like.
PNG is a static image, for that reason, when exporting to PNG, we can select only 1 frame.
If we select more than 1 frame, each frame will be a PNG file.
###  Size multiplier[](https://docs.pixquare.art/pixquare-file/exporting#size-multiplier)
Pixel art canvas sizes are usually much smaller than other art styles, that's why if we export images with the same canvas sizes, the results will be blurry and not suitable for sharing on social media. 
This is where the size multiplier becomes a lifesaver. Use this option to scale up our work.
For example, if we work on a canvas size of 32x32, this is tiny. If we want to share this on Twitter, we probably want the images to be close to or above 1000 x 1000. For this reason, we should put in 40 for the multiplier. With that, the result will be 1280 x 1280, and that's perfect for a Facebook or Twitter post.
###  Animation direction[](https://docs.pixquare.art/pixquare-file/exporting#animation-direction)
For animated formats (GIF and MOV), we also have the option to choose the direction of the animation for the [selected frames](https://docs.pixquare.art/pixquare-file/exporting#frames).
We can choose forward, backward, or ping-pong (forward then backward)
###  Sheet layout[](https://docs.pixquare.art/pixquare-file/exporting#sheet-layout)
For the sprite-sheet export type, we can select 1 of the 3 options for the layout:
  * Rows - frames are aligned in a row, side-by-side
  * Columns - frames are aligned on top of each other in a column
  * Packed - frames are placed inside a "n x n" grid. The size "n x n" will be determined based on the number of frames we have
  * Custom - we can set how many columns the sheet should have, then the number of rows will be determined based on that.


###  JSON type[](https://docs.pixquare.art/pixquare-file/exporting#json-type)
For the sprite-sheet export type, we can select the associated JSON file layout. Select "None" if we don't want the JSON to be generated.
For more info on which type is appropriate for a specific game engine, we should read the documentation of that engine.
###  Paddings[](https://docs.pixquare.art/pixquare-file/exporting#paddings)
For the sprite-sheet export type, we can add padding to the output:
  * Border padding: add padding to the sheet border
  * Inner padding: add padding in between the frames
  * Individual frame padding: add padding surrounding each frame


###  Speed multiplier[](https://docs.pixquare.art/pixquare-file/exporting#speed-multiplier)
For the time-lapse format, we can select how fast final video will be. 
Pixquare FPS for time-lapse videos is 24 and this will stay constant, so depending on the multiplier, Pixquare will repeat or skip frames.
###  Additional options[](https://docs.pixquare.art/pixquare-file/exporting#additional-options)
####  Only selected area[](https://docs.pixquare.art/pixquare-file/exporting#only-selected-area)
When we export a file in the settings panel, if there is a selection on the canvas, we can check this box so that it will export only the selected content instead of the entire canvas.
####  Triming[](https://docs.pixquare.art/pixquare-file/exporting#triming)
Check this box to automatically trim the transparent pixels from all edges.
####  Pixquare footer[](https://docs.pixquare.art/pixquare-file/exporting#pixquare-footer)
![](https://docs.pixquare.art/~gitbook/image?url=https%3A%2F%2F1813203282-files.gitbook.io%2F%7E%2Ffiles%2Fv0%2Fb%2Fgitbook-x-prod.appspot.com%2Fo%2Fspaces%252FOddm4yDredA8gF0g7cDm%252Fuploads%252F3NX3kVQfhbesZxa0GB52%252FPixquare%2520footer.png%3Falt%3Dmedia%26token%3Daef6c7f5-7ef9-44ad-8b43-7698049a1128&width=768&dpr=3&quality=100&sign=13de73d67ae36eb536da04b0dda5bd2d&sv=3)
If this option is checked, the exported images will have a footer to show some info about the artwork as well as the "Made with Pixquare" mark.
###  Share screen[](https://docs.pixquare.art/pixquare-file/exporting#share-screen)
![](https://docs.pixquare.art/~gitbook/image?url=https%3A%2F%2F1813203282-files.gitbook.io%2F%7E%2Ffiles%2Fv0%2Fb%2Fgitbook-x-prod.appspot.com%2Fo%2Fspaces%252FOddm4yDredA8gF0g7cDm%252Fuploads%252FMNMpjbdIgW7LephgDvld%252FShare%2520exported%2520file.png%3Falt%3Dmedia%26token%3D6d96a243-41e5-4335-ae5a-0a511de05d6f&width=768&dpr=3&quality=100&sign=b6fa26ce8b217a5c7d77e33e18781e61&sv=3)
Artwork by [@ryviolie](https://x.com/ryviolie)
After exporting, we'll be redirected to the Share screen, here we can decide what to do with the exported file, whether to save it to Photos, send an email, or post to Twitter, whatever we want.
[ PreviousLimitations ](https://docs.pixquare.art/pixquare-file/limitations)[ NextBinary specs ](https://docs.pixquare.art/pixquare-file/binary-specs)
