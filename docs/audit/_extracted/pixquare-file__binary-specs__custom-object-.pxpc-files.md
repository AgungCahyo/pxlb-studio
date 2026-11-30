# Custom object (.pxpc files)
If you're not familiar with the basic models or how .px* file encoding works, please revisit [Binary specs](https://docs.pixquare.art/pixquare-file/binary-specs).
###  Custom object[](https://docs.pixquare.art/pixquare-file/binary-specs/custom-object-.pxpc-files#custom-object)
Contains the data for custom objects
####  Header (16 bytes)[](https://docs.pixquare.art/pixquare-file/binary-specs/custom-object-.pxpc-files#header-16-bytes)
Copy

```
UInt32    Total size of this model
UInt16    Backward compatibility, ignore this
```

####  Content[](https://docs.pixquare.art/pixquare-file/binary-specs/custom-object-.pxpc-files#content)
Copy

```
UInt8        Color depth
    0 - RGBA
    1 - Indexed
Size         Content size
[UInt8]      Depending on the color depth, this will contain different data.
    RGBA - in the form of [ARGBColor]
    Indexed - [Index]
    NOTE: There is no length prefix to this array. The size is known using the 
    Content size and Color depth field, so no need for it
[ARGBColor]  The palette
```

[ PreviousTimelapse specs (.pxtl file) ](https://docs.pixquare.art/pixquare-file/binary-specs/timelapse-specs-.pxtl-file)[ NextIntegration ](https://docs.pixquare.art/pixquare-file/integration)
