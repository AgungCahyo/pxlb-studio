# Binary specs
In this section, we'll learn about the binary specs of .px files so that anyone can decode the file for various purposes.
Disclaimer: There are a lot of backward compatibility details in the files, but for the sake of simplicity, they will be ignored and only the latest specs are available here. 
##  How to decode[](https://docs.pixquare.art/pixquare-file/binary-specs#how-to-decode)
###  Models without header[](https://docs.pixquare.art/pixquare-file/binary-specs#models-without-header)
These are pretty simple, their sizes are pre-determined, so just consume data and decode the values one by one to fill the properties of the models
###  Models with header[](https://docs.pixquare.art/pixquare-file/binary-specs#models-with-header)
All headers contain a field to specify the length of the model. Use that field to determine where the model ends. 
We'll see that there are properties within the models that have default values. If we reach the end of the data for the model, but there are still fields that need values, simply use the default value in this case.
##  Data types[](https://docs.pixquare.art/pixquare-file/binary-specs#data-types)
These are some simple data types. .px files use little-endian byte order.
###  Primitive types[](https://docs.pixquare.art/pixquare-file/binary-specs#primitive-types)
These are notated similarly to Swift data types
  * `UInt` - A n-bit unsigned integer
    * `UInt8` is an 8-bit unsigned integer
  * `Int` - A n-bit signed integer
    * `Int16` is a 16-bit signed integer
  * `Float` - A n-bit float
    * `Float32` is a 32-bit float
  * `Bool` - A boolean value, 1 byte
  * `OptionSet<UInt>` - A set of `true` (1) - `false` (0) flags using each bit of the `UInt` type
    * `OptionSet<UInt8>` has 8 flags. So`0b10010001` has `1 << 0`, `1 << 4`, and `1 << 7` flag set
  * `DumbString` - UTF8 data of a string
  * `String` - A string
    * The first 2 bytes are a `UInt16` to specify the length of the String
    * The remaining is the UTF8 data of the string
    * Don't ask me why there is a `DumpString` in the first place
  * `[Type]` - An array of Type
    * The first 8 bytes are a UInt64 to specify the length of the Array
    * The rest are the elements
  * `Type[n]` - n consecutive value of `Type`
    * `UInt8[3]` - 3 consecutive UInt8


###  Composite types[](https://docs.pixquare.art/pixquare-file/binary-specs#composite-types)
####  Coordinate[](https://docs.pixquare.art/pixquare-file/binary-specs#coordinate)
Copy

```
Int32        x-value
Int32        y-value
```

####  Size[](https://docs.pixquare.art/pixquare-file/binary-specs#size)
Copy

```
UInt32        Width
UInt32        Height
```

####  Rect[](https://docs.pixquare.art/pixquare-file/binary-specs#rect)
Copy

```
Coordinate    Origin
Size          Size
```

####  ARGBColor[](https://docs.pixquare.art/pixquare-file/binary-specs#argbcolor)
RGB channels are alpha pre-multiplied
Copy

```
UInt8    R-value
UInt8    G-value
UInt8    B-value
UInt8    A-value
```

####  BlendMode[](https://docs.pixquare.art/pixquare-file/binary-specs#blendmode)
Copy

```
UInt16
  0  - Normal
  1  - Multiply
  2  - Screen
  3  - Overlay
  4  - Darken
  5  - Lighten
  6  - Color dodge
  7  - Color burn
  8  - Hard light
  9  - Soft light
  10 - Difference
  11 - Exclusion
  12 - Hue
  13 - Saturation
  14 - Color
  15 - Luminosity
```

####  Corners[](https://docs.pixquare.art/pixquare-file/binary-specs#corners)
Copy

```
OptionSet<UInt8> 
  1 << 0 - Top left
  1 << 1 - Top
  1 << 2 - Top right
  1 << 3 - Right
  1 << 4 - Bottom right
  1 << 5 - Bottom
  1 << 6 - Bottom left
  1 << 7 - Left
```

##  Models[](https://docs.pixquare.art/pixquare-file/binary-specs#models)
Most models in this section have a header. Pixquare uses ID for everything.
All sizes specified in the headers are in bytes and the size doesn't include the header
###  CustomData[](https://docs.pixquare.art/pixquare-file/binary-specs#customdata)
Store some custom data set by the users
####  Header (16 bytes)[](https://docs.pixquare.art/pixquare-file/binary-specs#header-16-bytes)
Copy

```
UInt64    Total size of this model
UInt8     Data type
            0 - String
```

####  Content[](https://docs.pixquare.art/pixquare-file/binary-specs#content)
Copy

```
Depending on the data type value in the header, the content will be different

String - 0:
String      The string data
```

###  FrameContent[](https://docs.pixquare.art/pixquare-file/binary-specs#framecontent)
The color data of a cel.
####  Header (32 bytes)[](https://docs.pixquare.art/pixquare-file/binary-specs#header-32-bytes)
Copy

```
UInt64            Size of this model
UInt8             ID length
UInt32            Uncompressed color data length
                  Width x height x pixel length (4 for RGBA and 1 for indexed)
UInt32            Color data length
OptionSet<UInt8>  Backward compatibility. Always 0b00000001
```

####  Content[](https://docs.pixquare.art/pixquare-file/binary-specs#content-1)
Copy

```
DumbString        ID, the length is specified in the header
[Byte]            Compressed color data using zlib compression.
                  After decompressing, it will be in the form of [ARGBColor]
```

###  TilemapFrameContent[](https://docs.pixquare.art/pixquare-file/binary-specs#tilemapframecontent)
The alignment of a tilemap cel.
####  Header (32 bytes)[](https://docs.pixquare.art/pixquare-file/binary-specs#header-32-bytes-1)
Copy

```
UInt64            Size of this model
```

####  Content[](https://docs.pixquare.art/pixquare-file/binary-specs#content-2)
Copy

```
String        ID
Size          Tile size
[UInt16]      Alignment of tile on the canvas.
              NOTE: for this array, the UInt64 at the beginning is for size in bytes,
              not element count.
              UInt16.max is for unassigned tiles
```

###  Frame[](https://docs.pixquare.art/pixquare-file/binary-specs#frame)
A frame of the artwork.
####  Header (32 bytes)[](https://docs.pixquare.art/pixquare-file/binary-specs#header-32-bytes-2)
Copy

```
UInt32            Size of this model
UInt8             ID length
UInt8             Content ID length
```

####  Content[](https://docs.pixquare.art/pixquare-file/binary-specs#content-3)
Copy

```
DumbString        ID, the length is specified in the header
                  Frames with the same index have the same ID
UInt32            Duration
                  Frames with the same index have the same duration
Bool              Selected
DumbString        Content ID, the length is specified in the header
                  This is the ID of the `FrameContent` for `Layer`
                  and `TilemapFrameContent` for `TilemapLayer`
Float16           Opacity
                  Value from 0 to 1 is the actual value
                  2 means using the opacity of the Layer
                  Default: 2
Int16             Z-index
                  Default: 0
[CustomData]      Custom datas set by the users
```

###  SymmetryLline[](https://docs.pixquare.art/pixquare-file/binary-specs#symmetrylline)
####  Header (16 bytes)[](https://docs.pixquare.art/pixquare-file/binary-specs#header-16-bytes-1)
Copy

```
UInt32        Size of this model
UInt8         ID length
UInt8         Backward compatibility. Always 0b00000011
```

####  Content[](https://docs.pixquare.art/pixquare-file/binary-specs#content-4)
Copy

```
DumbString        ID, the length is specified in the header
ARGBColor         Color
Bool              Selected
Bool              Enabled
Float32           x-value of the origin
Float32           y-value of the origin
Float32           Rotation angle in radians
UInt8             Segment count
UInt8             Symmetry type
                    0 - Mirror
                    1 - Rotate
```

###  Tag[](https://docs.pixquare.art/pixquare-file/binary-specs#tag)
####  Header (16 bytes)[](https://docs.pixquare.art/pixquare-file/binary-specs#header-16-bytes-2)
Copy

```
UInt32            Size of this model
UInt8             ID length
UInt8             Name length
```

####  Content[](https://docs.pixquare.art/pixquare-file/binary-specs#content-5)
Copy

```
DumbString        ID, the length is specified in the header
DumbString        Name, the length is specified in the header
UInt16            Start frame index
UInt16            End frame index
Bool              Selected
ARGBColor         Color
UInt8             Direction
                    0 - Forward
                    1 - Backward
                    2 - Ping-pong
UInt16            Loop count
```

###  Tileset[](https://docs.pixquare.art/pixquare-file/binary-specs#tileset)
####  Header (32 bytes)[](https://docs.pixquare.art/pixquare-file/binary-specs#header-32-bytes-3)
Copy

```
UInt32        Size of this model
```

####  Content[](https://docs.pixquare.art/pixquare-file/binary-specs#content-6)
Copy

```
String        ID
String        Name
Size          Tile size
[[Byte]]      Compressed color data of each tile using zlib compression
              After decompressing, it will be in the form of [ARGBColor]
UInt16        Tiles per row
              Default: 6
ARGBColor     Grid color
              Default: Black
```

###  Fx[](https://docs.pixquare.art/pixquare-file/binary-specs#fx)
####  Header (16 bytes)[](https://docs.pixquare.art/pixquare-file/binary-specs#header-16-bytes-3)
Copy

```
UInt64    Total size of this model
UInt8     Fx type
            0 - Color overlay
            1 - Outline
            2 - Anti-aliasing
            3 - Pattern overlay
```

####  Content[](https://docs.pixquare.art/pixquare-file/binary-specs#content-7)
Copy

```
Depending on the fx type value in the header, the content will be different

Color overlay - 0:
Bool          Enabled
ARGBColor     Color
BlendMode     Blend mode

Outline - 1:
Bool          Enabled
Corners       Corners
ARGBColor     Color
[ARGBColor]   Ignored colors
Bool          Outside/inside
                true - outside
                false - inside
Bool          Is water color on

Anti-aliasing - 3:
Bool          Enabled
[Corners]     Set of corners
Float32       Intensity

Pattern overlary - 4:
Bool          Enabled
[UInt8]       Uncompressed color data of the pattern. 
              The data is in the form of [ARGBColor]
Size          Pattern size
Float32       Opacity
BlendMode     Blend mode
```

###  Magic[](https://docs.pixquare.art/pixquare-file/binary-specs#magic)
The core model of `MagicLayer`
####  Content[](https://docs.pixquare.art/pixquare-file/binary-specs#content-8)
Copy

```
UInt16    Magic type
    0 - Parallax
    1 - Skewing
    2 - Tween
    3 - Wave
    
Depending on the magic type, the content will be different:

Parallax - 0:
String     ID
Bool       Enabled
Int32      x
Int32      y
Uint8      Always 0 for now

Skewing - 1:
String     ID
Bool       Enabled
UInt8      Axis
    0 - Vertical
    1 - Horizontal
Int32      Step
Uint32     Size
Uint32     Count

Tween - 2:
String     ID
Bool       Enabled
UInt16     Curve
    0 - Linear
    1 - Ease-in
    2 - Ease-out
    3 - Ease-in-out
    4 - Bouncy
    5 - Smooth
    6 - Snappy
[Property] Properties (See the next section for `Property`)
UInt32     Frame count
Bool       Auto-reverse
UInt32     Loop count

Wave - 3:
String     ID
Bool       Enabled
UInt32     Size
UInt32     Step
Float32    Angle in radian
UInt32     Frame count
```

Copy

```
Property

UInt16     Property type
    0 - Color adjustment
    1 - Displacement
    2 - Scaling
    3 - Rotation
    
Depending on the property type, the content will be different:

Color adjustment - 0
Float32    First value (Hue or Red)
Float32    Second value (Saturation or Green)
Float32    Third value (Value, Lightness, or Blue)
Float32    Alpha shift
UInt8      Tone
    0 - Shadow
    1 - Midtone
    2 - Highlight
    4 - All
UInt8      Color space
    0 - HSV
    1 - HSL
    2 - RGB
    
Displacement - 1:
Coordinate    Displacement

Scale - 2:
Int32    Top
Int32    Bottom
Int32    Left
Int32    Right

Rotation 0. :
Float32    Angle in radian

```

###  Entry[](https://docs.pixquare.art/pixquare-file/binary-specs#entry)
Represents an entry in the artwork (layer, group, etc.), but doesn't have any actual data of the entry.
####  Header (16 bytes)[](https://docs.pixquare.art/pixquare-file/binary-specs#header-16-bytes-4)
Copy

```
UInt32        Total size of this model
UInt8         Entry type
                0 - Regular layer
                1 - Group
                2 - Reference layer
                3 - Tilemap layer
                4 - Magic layer
```

####  Content[](https://docs.pixquare.art/pixquare-file/binary-specs#content-9)
Copy

```
UInt8        ID length
DumbString   ID
             This ID is the same as the ID of `Layer`, `ReferenceLayer`, `Group`,
             and `TilemapLayer`
```

###  Layer[](https://docs.pixquare.art/pixquare-file/binary-specs#layer)
A layer with all data.
####  Header (32 bytes)[](https://docs.pixquare.art/pixquare-file/binary-specs#header-32-bytes-4)
Copy

```
UInt32                Size of this model
UInt8                 ID length
UInt8                 Name length
OptionSet<UInt8>      Backward compatibility, always 0b00001111
```

####  Content[](https://docs.pixquare.art/pixquare-file/binary-specs#content-10)
Copy

```
DumbString        ID, the length is specified in the header
                  This is the same ID as the one in `Entry`
DumbString        Name, the length is specified in the header
[Frame]           Frames of this layer
Float16           Opacity
Bool              Visible
Bool              Locked
Bool              Selected
Bool              Alpha-locked
BlendMode         Blend mode
                  Default: Normal
Bool              Linked
                  Default: false
[Entry]           Cropping masks, sorted in the actual order
                  A higher index means being above
                  Default: []
[Entry]           Clipping masks, sorted in the actual order
                  A higher index means being above
                  Default: []
ARGBColor         Color
                  Default: (0, 0, 0, 0)
[Fx]              Fxs
                  Default: []
```

###  Group[](https://docs.pixquare.art/pixquare-file/binary-specs#group)
A group with all data.
####  Header (32 bytes)[](https://docs.pixquare.art/pixquare-file/binary-specs#header-32-bytes-5)
Copy

```
UInt32                Size of this model
UInt8                 ID length
UInt8                 Name length
OptionSet<UInt8>      Backward compatibility, always 0b00001111
```

####  Content[](https://docs.pixquare.art/pixquare-file/binary-specs#content-11)
Copy

```
DumbString        ID, the length is specified in the header
                  This is the same ID as the one in `Entry`
DumbString        Name, the length is specified in the header
[Entry]           Child entries, sorted in the actual order
                  A higher index means being above
Float16           Opacity
Bool              Visible
Bool              Content locked
Bool              Selected
Bool              Alpha locked
Bool              Expanded
                  Default: true
[Entry]           Cropping masks, sorted in the actual order
                  A higher index means being above
                  Default: []
[Entry]           Clipping masks, sorted in the actual order
                  A higher index means being above
                  Default: []
ARGBColor         Color
                  Default: (0, 0, 0, 0)
```

###  ReferenceLayer[](https://docs.pixquare.art/pixquare-file/binary-specs#referencelayer)
A reference layer with all data
####  Header (32 bytes)[](https://docs.pixquare.art/pixquare-file/binary-specs#header-32-bytes-6)
Copy

```
UInt32        Size of this model
UInt64        Data Length
UInt8         ID length
UInt8         Name length
```

####  Content[](https://docs.pixquare.art/pixquare-file/binary-specs#content-12)
Copy

```
DumbString            ID, the length is specified in the header
                      This is the same ID as the one in `Entry`
[Byte]                PNG data of the reference image
                      Length is specified in the header
DumbString            Name, the length is specified in the header
Float16               Opacity
Bool                  Visible
Bool                  Selected
Rect                  Bounds
Float32               Rotation angle in radians
                      Default: 0
ARGBColor             Color
                      Default: (0, 0, 0, 0)
OptionSet<UInt8>      Flip axes
                        1 << 0 - Set if flipped horizontally
                        1 << 1 - Set if flipped vertically
                      Default: 0
```

###  TilemapLayer[](https://docs.pixquare.art/pixquare-file/binary-specs#tilemaplayer)
A tilemap layer with all data
####  Header (32 bytes)[](https://docs.pixquare.art/pixquare-file/binary-specs#header-32-bytes-7)
Copy

```
UInt32    Size of this model
```

####  Content[](https://docs.pixquare.art/pixquare-file/binary-specs#content-13)
Copy

```
String        ID, this is the same ID as the one in `Entry`
String        Tileset ID
String        Name
[Frame]       Frames of this tilemap layer
Float16       Opacity
Bool          Visible
Bool          Locked
Bool          Selected
Bool          Alpha-locked
BlendMode     Blend mode
              Default: Normal
Bool          Linked
              Default: false
ARGBColor     Color
              Default: (0, 0, 0, 0)
```

###  Magic layer[](https://docs.pixquare.art/pixquare-file/binary-specs#magic-layer)
A magic layer with all data.
####  Header (32 bytes)[](https://docs.pixquare.art/pixquare-file/binary-specs#header-32-bytes-8)
Copy

```
UInt32    Size of this model
```

####  Content[](https://docs.pixquare.art/pixquare-file/binary-specs#content-14)
Copy

```
String        ID, this is the same ID as the one in `Entry`
String        Name
[Frame]       Frames of this magic layer
Float16       Opacity
Bool          Visible
Bool          Locked
Bool          Selected
Bool          Alpha-locked
BlendMode     Blend mode
              Default: Normal
[Entry]       Cropping masks, sorted in the actual order
              A higher index means being above
              Default: []
[Entry]       Clipping masks, sorted in the actual order
              A higher index means being above
              Default: []
ARGBColor     Color
              Default: (0, 0, 0, 0)
[Fx]          Fxs
              Default: []
[Magic]       Magics
              Default: []
```

###  Stats[](https://docs.pixquare.art/pixquare-file/binary-specs#stats)
Contains data like time spent on this file, stroke count, etc.
####  Header (16 bytes)[](https://docs.pixquare.art/pixquare-file/binary-specs#header-16-bytes-5)
Copy

```
UInt16    Total size of this model
```

####  Content[](https://docs.pixquare.art/pixquare-file/binary-specs#content-15)
Copy

```
UInt32    Time spent in seconds
UInt32    Stroke count
UInt32    Number of undos
          Default: 0
UInt32    Number of redos
          Default: 0
```

###  CanvasGrid[](https://docs.pixquare.art/pixquare-file/binary-specs#canvasgrid)
Copy

```
Size         Grid size
ARGBColor    First color
ARGBColor    Second color
```

###  GuideLine[](https://docs.pixquare.art/pixquare-file/binary-specs#guideline)
####  Header (14 bytes)[](https://docs.pixquare.art/pixquare-file/binary-specs#header-14-bytes)
Copy

```
UInt32        Backward compatibility, always 0
UInt16        Total size of this model
UInt8         Guide line type
                0 - Grid
                1 - Isometric
                2 - Perspective
```

####  Content[](https://docs.pixquare.art/pixquare-file/binary-specs#content-16)
Copy

```
Depending on the value of guide line type in the header, the content will be different.

Grid - 0 and Isometric - 1:
Size         Size
ARGBColor    Color
Bool         Visible
Bool         Show in preview

Perspective - 2:
[Float32]        An array of x-values of perspective point coordinates
[Float32]        An array of y-values of perspective point coordinates
[UInt32]         An array of line counts for each point
[ARGBColor]      Colors of each point
Bool             Visible
Bool             Show in preview
```

###  Post-processor[](https://docs.pixquare.art/pixquare-file/binary-specs#post-processor)
####  Header (16 bytes)[](https://docs.pixquare.art/pixquare-file/binary-specs#header-16-bytes-6)
Copy

```
UInt16        Total size of this model
UInt8         Processor
                0 - CRT
                1 - Vignette
                2 - Bloom
                3 - Round pixel
```

####  Content[](https://docs.pixquare.art/pixquare-file/binary-specs#content-17)
Copy

```
Depending on the processor value in the header, the content will be different

CRT - 0:
String        ID
Bool          Pixel-independent
Float64       Scan line intensity (0-1)
Float64       Glow intensity (0-1)
Bool          Enabled

Vignette - 1:
String        ID
Bool          Pixel-independent
ARGBColor     Color
Float64       Intensity (0-1)
Bool          Enabled

Bloom - 2:
String        ID
Bool          Pixel-independent
Float64       Threshold (0-1)
Float64       Intensity (0-1)
Float64       Radius (0-1)
Bool          Enabled

Round pixel - 3:
String        ID
Bool          Contiguous
ARGBColor     Background color
Float64       Intensity (0-1)
Bool          Enabled
```

###  Modifiers[](https://docs.pixquare.art/pixquare-file/binary-specs#modifiers)
####  Header (16 bytes)[](https://docs.pixquare.art/pixquare-file/binary-specs#header-16-bytes-7)
Copy

```
UInt64        Total size of this model
UInt8         Modifier
                0 - Animation speed multiplier
```

####  Content[](https://docs.pixquare.art/pixquare-file/binary-specs#content-18)
Copy

```
Depending on the modifier value in the header, the content will be different

Animation speed multiplier - 0:
String        ID
Bool          Enabled
Float32       The multiplier (2 means twice as fast, 0.5 means 2 times slower)
```

###  PaletteOrganization[](https://docs.pixquare.art/pixquare-file/binary-specs#paletteorganization)
####  Header (16 bytes)[](https://docs.pixquare.art/pixquare-file/binary-specs#header-16-bytes-8)
Copy

```
UInt16     Total size of this model
UInt8      Organization type
             0 - Packed
             1 - Anywhere
```

####  Content[](https://docs.pixquare.art/pixquare-file/binary-specs#content-19)
Copy

```
Depending on the organization type in the header, the content will have different data

Packed - 0:
Empty content

Anywhere - 1:
Size        The width and height of the board
[Bool]      The arrangement that fits into the size above. 
              true - empty space
              false - color space
```

###  Artwork[](https://docs.pixquare.art/pixquare-file/binary-specs#artwork)
This is the data of .px files.
####  Header (64 bytes)[](https://docs.pixquare.art/pixquare-file/binary-specs#header-64-bytes)
Copy

```
UInt64        Total size of the file
UInt8         Length of `id`
UInt16        Backward compatibility. Always 2

The rest of this header is unused
```

####  Content[](https://docs.pixquare.art/pixquare-file/binary-specs#content-20)
Copy

```
DumbString                ID, the length is specified in the header
Size                      Canvas size
[Entry]                   Entries at the root level of the artwork
                          Sorted in the actual order
                          A higher index means being above.
[Group]                   Groups
[Layer]                   Layers
[FrameContent]            Frame contents
[ARGBColor]               Palette
[ReferenceLayer]          Reference layers
                          Default: []
[[Byte]]                  PNG data for reference images
                          Default: []
[SymmetryLine]            Symmetry lines
                          Default: []
[Tag]                     Tags
                          Default: []
[Tileset]                 Tilesets
                          Default: []
[TilemapLayer]            Tilemap layers
                          Default: []
[TilemapFrameContent]     Tilemap frame contents
                          Default: []
UInt8                     Color depth
                            0 - RGB
                            1 - Indexed
                          Default: RGB
Stats                     Some stats of this file
                          Default: Empty stat, everything is 0
UInt8                     Ignore this byte
CanvasGrid                Canvas grid config
                          Default: 16 x 16, 2 gray colors
GuideLine                 Guide line config
                          Default: 16 x 16 Grid with blue color
[Post-processor]          Post-processors
                          Default: []
PaletteOrganization       The palette organization
                          Default: Packed
Bool                      Should record timelapse
Corners                   Tiled corners
                          Default: 0
[Modifier]                The modifier
                          Default: []
Size                      Pixel size
                          Default: (1, 1)
[MagicLayer]              Magic layers
                          Default: []
```

[ PreviousExporting ](https://docs.pixquare.art/pixquare-file/exporting)[ NextTimelapse specs (.pxtl file) ](https://docs.pixquare.art/pixquare-file/binary-specs/timelapse-specs-.pxtl-file)
