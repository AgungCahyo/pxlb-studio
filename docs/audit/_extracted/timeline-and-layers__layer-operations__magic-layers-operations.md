# Magic layer's operations
Magic layers are very similar to regular layers in terms of what we can do with them statically. Things like opacity, naming, blend mode, masking, fx, etc. are exactly the same as a regular layer.
The thing that makes magic layers special is their ability to hold magics, which then can generate animations automatically.
Because magic layers animate the content of the layer automatically, the cels of magic layers are always linked.
When editing the content, only the first frame shows the original content. When we draw on other frames, the content will appear as if the drawing input is not working properly (distorted or offset to another location)
The magic types of magic layers are:
####  Parallax[](https://docs.pixquare.art/timeline-and-layers/layer-operations/magic-layers-operations#parallax)
![](https://docs.pixquare.art/~gitbook/image?url=https%3A%2F%2F1813203282-files.gitbook.io%2F%7E%2Ffiles%2Fv0%2Fb%2Fgitbook-x-prod.appspot.com%2Fo%2Fspaces%252FOddm4yDredA8gF0g7cDm%252Fuploads%252Fi24fnhkcWbBT3CyFpeDo%252FParallax%2520magic.png%3Falt%3Dmedia%26token%3D634c96db-6fd2-422e-a7de-f8bd06fdf90e&width=768&dpr=3&quality=100&sign=1bada08f4bd515a330ed514a31ac2e55&sv=3)
As the name suggests, parallax magic will create a parallax scrolling effect for the content. Content is looped around the canvas.
We can customize the offset pixels for each animation frame for both axes.
####  Skewing[](https://docs.pixquare.art/timeline-and-layers/layer-operations/magic-layers-operations#skewing)
![](https://docs.pixquare.art/~gitbook/image?url=https%3A%2F%2F1813203282-files.gitbook.io%2F%7E%2Ffiles%2Fv0%2Fb%2Fgitbook-x-prod.appspot.com%2Fo%2Fspaces%252FOddm4yDredA8gF0g7cDm%252Fuploads%252FrUal2XukSGs8bWa5Xscu%252FSkewing%2520magic.png%3Falt%3Dmedia%26token%3D631e0316-0038-4918-8be7-43eca34d3683&width=768&dpr=3&quality=100&sign=dcad73526989eaa9dc52f9e450b8fdd9&sv=3)
This will animate the content in a sine line. 
We can customize the axis, step (how many pixels it will shift each frame), size (the thickness of each column), and frame count. 
The total shifted pixel count equals step x frame count.
For skewing magic, even the content on the first frame is not the original one. If we want to edit the content properly, we need to disable this magic first.
####  Tween[](https://docs.pixquare.art/timeline-and-layers/layer-operations/magic-layers-operations#tween)
![](https://docs.pixquare.art/~gitbook/image?url=https%3A%2F%2F1813203282-files.gitbook.io%2F%7E%2Ffiles%2Fv0%2Fb%2Fgitbook-x-prod.appspot.com%2Fo%2Fspaces%252FOddm4yDredA8gF0g7cDm%252Fuploads%252FzodwZsl3mqLPv3Wh9Ng5%252FTween%2520magic.png%3Falt%3Dmedia%26token%3D4771b489-68d4-401d-8876-f7875af82fe8&width=768&dpr=3&quality=100&sign=6cd66adf716fb63c76081557f201c36c&sv=3)
This magic will interpolate the values of the content and animate those properties.
We can tween with various time curves:
  * Color values
  * Displacement
  * Scale
  * Rotation


####  Wave[](https://docs.pixquare.art/timeline-and-layers/layer-operations/magic-layers-operations#wave)
![](https://docs.pixquare.art/~gitbook/image?url=https%3A%2F%2F1813203282-files.gitbook.io%2F%7E%2Ffiles%2Fv0%2Fb%2Fgitbook-x-prod.appspot.com%2Fo%2Fspaces%252FOddm4yDredA8gF0g7cDm%252Fuploads%252F5W33fkjwfQWa69jmcmEe%252FWave%2520magic.png%3Falt%3Dmedia%26token%3D86e1cc9c-7fdb-4f4d-bb3d-8c535e1a1da5&width=768&dpr=3&quality=100&sign=6832d4008b04b5a21b6660af9f7e1a7f&sv=3)
This magic simulates the water waves (ripples).
[ PreviousTilemap layer's operations ](https://docs.pixquare.art/timeline-and-layers/layer-operations/tilemap-layers-operations)[ NextGroup's operations ](https://docs.pixquare.art/timeline-and-layers/layer-operations/groups-operations)
