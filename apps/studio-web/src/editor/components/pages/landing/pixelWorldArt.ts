import * as THREE from 'three'

export type ParallaxLayerId = 'all' | 'background' | 'midground' | 'foreground'
export type WorldMoodId = 'dawn' | 'daylight' | 'dusk'

export interface MoodPalette {
  readonly skyBands: readonly [string, string, string, string, string]
  readonly sunColor: string
  readonly sunCore: string
  readonly isNight: boolean
  readonly cloudHighlight: string
  readonly cloudMid: string
  readonly cloudShadow: string
  readonly cloudOutline: string
  readonly farPeakLight: string
  readonly farPeakShadow: string
  readonly farPeakSnow: string
  readonly distantHillTop: string
  readonly distantHillBody: string
  readonly lakeBase: string
  readonly lakeShimmer: string
  readonly grassHighlight: string
  readonly grassMid: string
  readonly grassShadow: string
  readonly dirtTop: string
  readonly dirtMid: string
  readonly dirtDark: string
  readonly stoneLight: string
  readonly stoneMid: string
  readonly stoneDark: string
  readonly roofLight: string
  readonly roofMid: string
  readonly roofDark: string
  readonly wallLight: string
  readonly wallShadow: string
  readonly timber: string
  readonly windowGlow: string
  readonly windowFrame: string
  readonly treeFoliageLight: string
  readonly treeFoliageMid: string
  readonly treeFoliageDark: string
  readonly blossomLight: string
  readonly blossomMid: string
  readonly blossomDark: string
  readonly fgTreeDark: string
  readonly fgTreeMid: string
  readonly fgGrassLight: string
  readonly fgGrassDark: string
  readonly moteColor: string
}

export const WORLD_MOOD_PALETTES: Record<WorldMoodId, MoodPalette> = {
  dawn: {
    skyBands: ['#2e2d4f', '#58436b', '#a85a6a', '#e88b68', '#ffd08e'],
    sunColor: '#ff9e5e',
    sunCore: '#fff3c4',
    isNight: false,
    cloudHighlight: '#ffe8cc',
    cloudMid: '#f2b8a2',
    cloudShadow: '#a6768a',
    cloudOutline: '#5d4766',
    farPeakLight: '#916d8a',
    farPeakShadow: '#544263',
    farPeakSnow: '#ffd8be',
    distantHillTop: '#645c78',
    distantHillBody: '#43415c',
    lakeBase: '#635b7d',
    lakeShimmer: '#ffbc8a',
    grassHighlight: '#8cc468',
    grassMid: '#58964e',
    grassShadow: '#33613c',
    dirtTop: '#a86b47',
    dirtMid: '#7d4a36',
    dirtDark: '#4f2c26',
    stoneLight: '#b3ada8',
    stoneMid: '#7d7982',
    stoneDark: '#484754',
    roofLight: '#ff6f3c',
    roofMid: '#d9481c',
    roofDark: '#8c2818',
    wallLight: '#f7ebd4',
    wallShadow: '#d1bfa3',
    timber: '#5c382c',
    windowGlow: '#ffcf6b',
    windowFrame: '#3c2622',
    treeFoliageLight: '#96c963',
    treeFoliageMid: '#4f8f4d',
    treeFoliageDark: '#2b593c',
    blossomLight: '#ffb8c6',
    blossomMid: '#e87893',
    blossomDark: '#a64667',
    fgTreeDark: '#1d332d',
    fgTreeMid: '#2d4f3f',
    fgGrassLight: '#4e8048',
    fgGrassDark: '#234230',
    moteColor: '#ffd285',
  },
  daylight: {
    skyBands: ['#3c78b8', '#569cd6', '#7ec2e8', '#b0e0f5', '#e4f6fc'],
    sunColor: '#ffe073',
    sunCore: '#fffdf2',
    isNight: false,
    cloudHighlight: '#ffffff',
    cloudMid: '#dcebf7',
    cloudShadow: '#a8c2dc',
    cloudOutline: '#6c8fb8',
    farPeakLight: '#89a7c7',
    farPeakShadow: '#587499',
    farPeakSnow: '#f5fbff',
    distantHillTop: '#63997d',
    distantHillBody: '#437066',
    lakeBase: '#4c88b8',
    lakeShimmer: '#d4f1ff',
    grassHighlight: '#96d156',
    grassMid: '#59a646',
    grassShadow: '#32703a',
    dirtTop: '#b8764b',
    dirtMid: '#8a5338',
    dirtDark: '#593226',
    stoneLight: '#c7c2ba',
    stoneMid: '#8c8a91',
    stoneDark: '#545561',
    roofLight: '#ff5c1a',
    roofMid: '#d43d0e',
    roofDark: '#8a230c',
    wallLight: '#fff7e6',
    wallShadow: '#ded2bc',
    timber: '#69402e',
    windowGlow: '#aee3ff',
    windowFrame: '#3d2820',
    treeFoliageLight: '#a6db5c',
    treeFoliageMid: '#4e9c46',
    treeFoliageDark: '#286338',
    blossomLight: '#ffc7d4',
    blossomMid: '#f285a0',
    blossomDark: '#b34d6d',
    fgTreeDark: '#1c3b2c',
    fgTreeMid: '#2e5c3b',
    fgGrassLight: '#5ea148',
    fgGrassDark: '#264d30',
    moteColor: '#fff5c2',
  },
  dusk: {
    skyBands: ['#14162b', '#222447', '#3f3466', '#80416b', '#d16456'],
    sunColor: '#e8efff',
    sunCore: '#ffffff',
    isNight: true,
    cloudHighlight: '#b086a8',
    cloudMid: '#6d507d',
    cloudShadow: '#3f3259',
    cloudOutline: '#241e3b',
    farPeakLight: '#4e4873',
    farPeakShadow: '#2a284a',
    farPeakSnow: '#9aa4cf',
    distantHillTop: '#323859',
    distantHillBody: '#202540',
    lakeBase: '#272c4d',
    lakeShimmer: '#ff8a5c',
    grassHighlight: '#558756',
    grassMid: '#376148',
    grassShadow: '#1e3b34',
    dirtTop: '#7a4d3c',
    dirtMid: '#54322c',
    dirtDark: '#361d1d',
    stoneLight: '#858599',
    stoneMid: '#56576b',
    stoneDark: '#313242',
    roofLight: '#e65525',
    roofMid: '#a83319',
    roofDark: '#691b14',
    wallLight: '#cfc2b8',
    wallShadow: '#998b88',
    timber: '#3d2524',
    windowGlow: '#ff9f38',
    windowFrame: '#211417',
    treeFoliageLight: '#598c58',
    treeFoliageMid: '#325e46',
    treeFoliageDark: '#1a3832',
    blossomLight: '#d984a7',
    blossomMid: '#9c4e78',
    blossomDark: '#5e2b4d',
    fgTreeDark: '#0f1c21',
    fgTreeMid: '#192e2e',
    fgGrassLight: '#355945',
    fgGrassDark: '#152924',
    moteColor: '#ffb347',
  },
}

const BAYER_4X4 = [
  [0, 8, 2, 10],
  [12, 4, 14, 6],
  [3, 11, 1, 9],
  [15, 7, 13, 5],
] as const

function createPixelCanvas(width: number, height: number): {
  canvas: HTMLCanvasElement
  ctx: CanvasRenderingContext2D
} {
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext('2d')!
  ctx.imageSmoothingEnabled = false
  return { canvas, ctx }
}

export function makeCrispTexture(
  canvas: HTMLCanvasElement,
  repeatX = false,
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas)
  tex.minFilter = THREE.NearestFilter
  tex.magFilter = THREE.NearestFilter
  tex.generateMipmaps = false
  tex.colorSpace = THREE.SRGBColorSpace
  tex.wrapS = repeatX ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping
  tex.wrapT = THREE.ClampToEdgeWrapping
  tex.needsUpdate = true
  return tex
}

function px(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  color: string,
): void {
  ctx.fillStyle = color
  ctx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h))
}

function drawPixelCircle(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  radius: number,
  color: string,
): void {
  ctx.fillStyle = color
  const r2 = radius * radius
  for (let dy = -radius; dy <= radius; dy += 1) {
    for (let dx = -radius; dx <= radius; dx += 1) {
      if (dx * dx + dy * dy <= r2) {
        ctx.fillRect(cx + dx, cy + dy, 1, 1)
      }
    }
  }
}

export function paintSkyTexture(mood: WorldMoodId): THREE.CanvasTexture {
  const w = 360
  const h = 180
  const { canvas, ctx } = createPixelCanvas(w, h)
  const pal = WORLD_MOOD_PALETTES[mood]
  const bands = pal.skyBands

  for (let y = 0; y < h; y += 1) {
    const t = (y / (h - 1)) * (bands.length - 1)
    const idx = Math.min(bands.length - 2, Math.floor(t))
    const frac = t - idx
    const colA = bands[idx]!
    const colB = bands[idx + 1]!

    for (let x = 0; x < w; x += 1) {
      const threshold = (BAYER_4X4[y % 4]![x % 4]! + 0.5) / 16
      ctx.fillStyle = frac > threshold ? colB : colA
      ctx.fillRect(x, y, 1, 1)
    }
  }

  // Pixel stars in upper sky (subtle at dawn, vivid at dusk)
  if (mood === 'dusk' || mood === 'dawn') {
    const starCount = mood === 'dusk' ? 68 : 22
    for (let i = 0; i < starCount; i += 1) {
      const sx = (i * 73 + 19) % w
      const sy = (i * 37 + 7) % (mood === 'dusk' ? 105 : 58)
      const bright = i % 5 === 0
      ctx.fillStyle = bright ? '#fffdf7' : mood === 'dusk' ? '#b8c4eb' : '#d6b6c9'
      ctx.fillRect(sx, sy, 1, 1)
      if (bright && mood === 'dusk') {
        ctx.fillStyle = 'rgba(255,253,247,0.55)'
        ctx.fillRect(sx - 1, sy, 1, 1)
        ctx.fillRect(sx + 1, sy, 1, 1)
        ctx.fillRect(sx, sy - 1, 1, 1)
        ctx.fillRect(sx, sy + 1, 1, 1)
      }
    }
  }

  return makeCrispTexture(canvas)
}

export function paintCelestialTexture(mood: WorldMoodId): THREE.CanvasTexture {
  const size = 64
  const { canvas, ctx } = createPixelCanvas(size, size)
  const pal = WORLD_MOOD_PALETTES[mood]
  const cx = 32
  const cy = 32

  // Stepped pixel dither halo
  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      const dist = Math.hypot(x - cx, y - cy)
      if (dist <= 27 && dist > 14) {
        const ring = (dist - 14) / 13
        const threshold = (BAYER_4X4[y % 4]![x % 4]! + 0.5) / 16
        if (ring < 0.45 && threshold < 0.6) {
          ctx.fillStyle = pal.sunColor
          ctx.globalAlpha = 0.28
          ctx.fillRect(x, y, 1, 1)
        } else if (ring < 0.85 && threshold < 0.25) {
          ctx.fillStyle = pal.sunColor
          ctx.globalAlpha = 0.16
          ctx.fillRect(x, y, 1, 1)
        }
      }
    }
  }
  ctx.globalAlpha = 1

  if (pal.isNight) {
    // Crisp crescent moon
    drawPixelCircle(ctx, cx, cy, 11, pal.sunColor)
    drawPixelCircle(ctx, cx - 1, cy - 1, 9, pal.sunCore)
    ctx.globalCompositeOperation = 'destination-out'
    drawPixelCircle(ctx, cx + 5, cy - 3, 9, '#000000')
    ctx.globalCompositeOperation = 'source-over'
  } else {
    // Crisp layered sun disk
    drawPixelCircle(ctx, cx, cy, 13, pal.sunColor)
    drawPixelCircle(ctx, cx - 1, cy - 1, 9, pal.sunCore)
  }

  return makeCrispTexture(canvas)
}

function drawPixelCloud(
  ctx: CanvasRenderingContext2D,
  ox: number,
  oy: number,
  scale: number,
  pal: MoodPalette,
): void {
  const puffs = [
    { x: 0, y: 8, r: 9 },
    { x: 10, y: 5, r: 12 },
    { x: 22, y: 7, r: 10 },
    { x: 32, y: 10, r: 8 },
  ]

  // Outline silhouette
  for (const p of puffs) {
    drawPixelCircle(ctx, ox + p.x * scale, oy + p.y * scale, p.r * scale + 1, pal.cloudOutline)
  }
  px(ctx, ox - 8 * scale, oy + 11 * scale, 48 * scale, 8 * scale, pal.cloudOutline)

  // Shadow base
  for (const p of puffs) {
    drawPixelCircle(ctx, ox + p.x * scale, oy + p.y * scale, p.r * scale, pal.cloudShadow)
  }
  px(ctx, ox - 7 * scale, oy + 11 * scale, 46 * scale, 7 * scale, pal.cloudShadow)

  // Midtone body
  for (const p of puffs) {
    drawPixelCircle(ctx, ox + p.x * scale, oy + (p.y - 2) * scale, p.r * scale - 1, pal.cloudMid)
  }

  // Sunlit top rim
  for (const p of puffs) {
    drawPixelCircle(
      ctx,
      ox + (p.x - 1) * scale,
      oy + (p.y - 4) * scale,
      Math.max(2, p.r * scale - 3),
      pal.cloudHighlight,
    )
  }
}

export function paintCloudsTexture(mood: WorldMoodId): THREE.CanvasTexture {
  const w = 512
  const h = 96
  const { canvas, ctx } = createPixelCanvas(w, h)
  const pal = WORLD_MOOD_PALETTES[mood]

  drawPixelCloud(ctx, 32, 26, 1, pal)
  drawPixelCloud(ctx, 148, 18, 1, pal)
  drawPixelCloud(ctx, 272, 34, 1, pal)
  drawPixelCloud(ctx, 392, 16, 1, pal)
  drawPixelCloud(ctx, 476, 30, 1, pal)

  return makeCrispTexture(canvas, true)
}

export function paintMountainsTexture(mood: WorldMoodId): THREE.CanvasTexture {
  const w = 512
  const h = 150
  const { canvas, ctx } = createPixelCanvas(w, h)
  const pal = WORLD_MOOD_PALETTES[mood]

  const peaks = [
    { x: 48, peakY: 36, halfW: 72 },
    { x: 136, peakY: 22, halfW: 84 },
    { x: 238, peakY: 42, halfW: 78 },
    { x: 338, peakY: 18, halfW: 92 },
    { x: 446, peakY: 34, halfW: 80 },
  ]

  for (const pk of peaks) {
    for (let y = pk.peakY; y < h; y += 1) {
      const progress = (y - pk.peakY) / (h - pk.peakY)
      const span = Math.floor(progress * pk.halfW)
      const ridgeOffset = Math.round(Math.sin(y * 0.25 + pk.x) * 3)
      const leftX = pk.x - span
      const rightX = pk.x + span
      const ridgeX = pk.x + ridgeOffset

      // Sunlit left slope
      if (ridgeX > leftX) {
        px(ctx, leftX, y, ridgeX - leftX, 1, pal.farPeakLight)
      }
      // Shaded right slope
      if (rightX >= ridgeX) {
        px(ctx, ridgeX, y, rightX - ridgeX + 1, 1, pal.farPeakShadow)
      }

      // Stepped snow cap / ridge highlight near top
      if (y - pk.peakY < 26) {
        const snowReach = Math.max(0, Math.floor((1 - (y - pk.peakY) / 26) * 18))
        const jag = ((y * 7 + pk.x) % 5) - 2
        px(ctx, Math.max(leftX, pk.x - span + 1), y, Math.min(ridgeX - leftX + 2, span + jag), 1, pal.farPeakSnow)
        if (snowReach > 3) {
          px(ctx, ridgeX, y, Math.min(rightX - ridgeX, Math.floor(snowReach * 0.45)), 1, pal.farPeakLight)
        }
      }
    }
  }

  // Subtle mist dithering along mountain foothills
  for (let y = h - 22; y < h; y += 1) {
    const frac = (y - (h - 22)) / 22
    for (let x = 0; x < w; x += 1) {
      const threshold = (BAYER_4X4[y % 4]![x % 4]! + 0.5) / 16
      if (frac * 0.65 > threshold) {
        ctx.fillStyle = pal.skyBands[4]
        ctx.globalAlpha = 0.26
        ctx.fillRect(x, y, 1, 1)
      }
    }
  }
  ctx.globalAlpha = 1

  return makeCrispTexture(canvas, true)
}

export function paintDistantHillsTexture(mood: WorldMoodId): THREE.CanvasTexture {
  const w = 512
  const h = 110
  const { canvas, ctx } = createPixelCanvas(w, h)
  const pal = WORLD_MOOD_PALETTES[mood]

  // Rolling distant landscape hills
  for (let x = 0; x < w; x += 1) {
    const hillY = Math.round(32 + Math.sin(x * 0.025) * 12 + Math.cos(x * 0.055) * 6)
    px(ctx, x, hillY, 1, 3, pal.distantHillTop)
    px(ctx, x, hillY + 3, 1, h - hillY - 3, pal.distantHillBody)

    // Distant miniature pine silhouettes along ridge
    if (x % 9 === 0) {
      const th = 5 + ((x * 13) % 5)
      for (let ty = 0; ty < th; ty += 1) {
        const tw = Math.max(1, Math.floor((ty / th) * 4))
        px(ctx, x - Math.floor(tw / 2), hillY - th + ty, tw, 1, pal.distantHillBody)
      }
    }
  }

  // Distant reflective lake band near lower horizon
  px(ctx, 0, 74, w, 36, pal.lakeBase)
  for (let i = 0; i < 42; i += 1) {
    const sx = (i * 41 + 9) % (w - 14)
    const sy = 77 + ((i * 11) % 24)
    const sw = 4 + (i % 7)
    px(ctx, sx, sy, sw, 1, pal.lakeShimmer)
  }

  return makeCrispTexture(canvas, true)
}

function drawPixelTree(
  ctx: CanvasRenderingContext2D,
  cx: number,
  groundY: number,
  variant: 'oak' | 'pine' | 'blossom',
  pal: MoodPalette,
): void {
  if (variant === 'pine') {
    // Trunk
    px(ctx, cx - 2, groundY - 12, 4, 12, pal.timber)
    px(ctx, cx - 1, groundY - 12, 1, 12, pal.dirtTop)
    // 3 stepped triangular tiers
    const tiers = [
      { topY: groundY - 48, h: 16, maxW: 10 },
      { topY: groundY - 37, h: 16, maxW: 14 },
      { topY: groundY - 25, h: 16, maxW: 18 },
    ]
    for (const tier of tiers) {
      for (let dy = 0; dy < tier.h; dy += 1) {
        const half = Math.max(1, Math.round(((dy + 1) / tier.h) * tier.maxW))
        px(ctx, cx - half, tier.topY + dy, half * 2, 1, pal.treeFoliageDark)
        px(ctx, cx - half + 1, tier.topY + dy, Math.max(1, half), 1, pal.treeFoliageMid)
        if (dy < tier.h - 3) {
          px(ctx, cx - half + 2, tier.topY + dy, Math.max(1, Math.floor(half * 0.45)), 1, pal.treeFoliageLight)
        }
      }
    }
    return
  }

  const light = variant === 'blossom' ? pal.blossomLight : pal.treeFoliageLight
  const mid = variant === 'blossom' ? pal.blossomMid : pal.treeFoliageMid
  const dark = variant === 'blossom' ? pal.blossomDark : pal.treeFoliageDark

  // Trunk & roots
  px(ctx, cx - 3, groundY - 18, 6, 18, pal.timber)
  px(ctx, cx - 5, groundY - 3, 10, 3, pal.timber)
  px(ctx, cx - 2, groundY - 17, 2, 16, pal.dirtTop)

  // Layered canopy clusters
  const clusters = [
    { x: cx - 10, y: groundY - 24, r: 9 },
    { x: cx + 10, y: groundY - 23, r: 9 },
    { x: cx, y: groundY - 32, r: 12 },
    { x: cx - 6, y: groundY - 28, r: 9 },
    { x: cx + 6, y: groundY - 28, r: 9 },
  ]
  for (const c of clusters) {
    drawPixelCircle(ctx, c.x, c.y, c.r + 1, dark)
  }
  for (const c of clusters) {
    drawPixelCircle(ctx, c.x, c.y - 1, c.r - 1, mid)
  }
  for (const c of clusters) {
    drawPixelCircle(ctx, c.x - 2, c.y - 3, Math.max(3, c.r - 4), light)
  }
}

function drawAtelierCottage(
  ctx: CanvasRenderingContext2D,
  ox: number,
  groundY: number,
  pal: MoodPalette,
): void {
  // Stone foundation
  px(ctx, ox + 4, groundY - 6, 76, 6, pal.stoneMid)
  px(ctx, ox + 4, groundY - 6, 76, 2, pal.stoneLight)

  // Main plaster & timber walls
  px(ctx, ox + 6, groundY - 34, 72, 28, pal.wallLight)
  px(ctx, ox + 54, groundY - 34, 24, 28, pal.wallShadow)
  // Timber framing beams
  px(ctx, ox + 6, groundY - 34, 3, 28, pal.timber)
  px(ctx, ox + 52, groundY - 34, 3, 28, pal.timber)
  px(ctx, ox + 75, groundY - 34, 3, 28, pal.timber)
  px(ctx, ox + 6, groundY - 22, 72, 2, pal.timber)

  // Chimney
  px(ctx, ox + 58, groundY - 66, 10, 24, pal.stoneMid)
  px(ctx, ox + 57, groundY - 68, 12, 3, pal.stoneLight)
  px(ctx, ox + 64, groundY - 66, 4, 24, pal.stoneDark)

  // Pitched shingle roof
  for (let dy = 0; dy < 24; dy += 1) {
    const y = groundY - 58 + dy
    const halfW = 12 + Math.floor((dy / 24) * 32)
    const center = ox + 42
    px(ctx, center - halfW, y, halfW * 2, 1, pal.roofDark)
    px(ctx, center - halfW + 1, y, Math.max(1, halfW + 6), 1, dy % 3 === 0 ? pal.roofLight : pal.roofMid)
  }
  // Roof ridge trim
  px(ctx, ox + 30, groundY - 59, 24, 2, pal.roofLight)

  // Arched wooden door
  px(ctx, ox + 16, groundY - 22, 12, 16, pal.timber)
  px(ctx, ox + 18, groundY - 20, 8, 14, pal.dirtDark)
  px(ctx, ox + 24, groundY - 13, 2, 2, pal.windowGlow)

  // Warm glowing studio windows
  const windows = [
    { x: ox + 34, y: groundY - 26, w: 12, h: 10 },
    { x: ox + 59, y: groundY - 26, w: 10, h: 10 },
    { x: ox + 37, y: groundY - 46, w: 10, h: 9 },
  ]
  for (const win of windows) {
    px(ctx, win.x - 1, win.y - 1, win.w + 2, win.h + 2, pal.windowFrame)
    px(ctx, win.x, win.y, win.w, win.h, pal.windowGlow)
    // Window mullion cross
    px(ctx, win.x + Math.floor(win.w / 2), win.y, 1, win.h, pal.windowFrame)
    px(ctx, win.x, win.y + Math.floor(win.h / 2), win.w, 1, pal.windowFrame)
    // Sill & flower box
    px(ctx, win.x - 1, win.y + win.h + 1, win.w + 2, 2, pal.timber)
  }

  // Hanging lantern by door
  px(ctx, ox + 30, groundY - 24, 3, 2, pal.stoneDark)
  px(ctx, ox + 30, groundY - 22, 3, 4, pal.windowGlow)
}

function drawStoneShrine(
  ctx: CanvasRenderingContext2D,
  ox: number,
  groundY: number,
  pal: MoodPalette,
): void {
  // Base pedestal
  px(ctx, ox + 4, groundY - 6, 36, 6, pal.stoneDark)
  px(ctx, ox + 6, groundY - 10, 32, 4, pal.stoneMid)
  // Shrine pillars & lantern chamber
  px(ctx, ox + 10, groundY - 34, 4, 24, pal.stoneMid)
  px(ctx, ox + 30, groundY - 34, 4, 24, pal.stoneDark)
  px(ctx, ox + 15, groundY - 30, 14, 14, pal.windowFrame)
  px(ctx, ox + 17, groundY - 28, 10, 10, pal.windowGlow)
  // Stepped pagoda roof
  px(ctx, ox + 2, groundY - 37, 40, 4, pal.roofDark)
  px(ctx, ox + 6, groundY - 41, 32, 4, pal.roofMid)
  px(ctx, ox + 11, groundY - 45, 22, 4, pal.roofLight)
  px(ctx, ox + 18, groundY - 49, 8, 4, pal.roofMid)
  px(ctx, ox + 21, groundY - 54, 2, 5, pal.stoneLight)
}

function drawWoodenBridge(
  ctx: CanvasRenderingContext2D,
  ox: number,
  groundY: number,
  width: number,
  pal: MoodPalette,
): void {
  for (let dx = 0; dx < width; dx += 1) {
    const t = dx / width
    const arch = Math.round(Math.sin(t * Math.PI) * 6)
    const y = groundY - arch
    px(ctx, ox + dx, y, 1, 4, pal.timber)
    px(ctx, ox + dx, y, 1, 1, pal.dirtTop)
    if (dx % 12 === 2) {
      px(ctx, ox + dx, y - 8, 2, 8, pal.timber)
    }
    if (dx > 2 && dx < width - 2) {
      px(ctx, ox + dx, y - 6, 1, 1, pal.dirtTop)
    }
  }
  // Support pilings
  px(ctx, ox + 10, groundY, 3, 14, pal.dirtDark)
  px(ctx, ox + width - 13, groundY, 3, 14, pal.dirtDark)
}

export function paintMidgroundSceneryTexture(mood: WorldMoodId): THREE.CanvasTexture {
  const w = 640
  const h = 180
  const { canvas, ctx } = createPixelCanvas(w, h)
  const pal = WORLD_MOOD_PALETTES[mood]

  // Background grove behind village (grounded to terrain)
  drawPixelTree(ctx, 54, 128, 'pine', pal)
  drawPixelTree(ctx, 108, 126, 'oak', pal)
  drawPixelTree(ctx, 186, 124, 'pine', pal)
  drawPixelTree(ctx, 296, 122, 'blossom', pal)
  drawPixelTree(ctx, 434, 122, 'pine', pal)
  drawPixelTree(ctx, 514, 118, 'blossom', pal)
  drawPixelTree(ctx, 592, 122, 'oak', pal)

  // Terraced grassy cliff plateau + valley stream depression
  for (let x = 0; x < w; x += 1) {
    let surfaceY = 124
    if (x < 192) {
      surfaceY = 122 + Math.round(Math.sin(x * 0.04) * 2)
    } else if (x >= 192 && x < 268) {
      // River valley dip
      const t = (x - 192) / 76
      surfaceY = 122 + Math.round(Math.sin(t * Math.PI) * 16)
    } else if (x >= 268 && x < 436) {
      surfaceY = 120 + Math.round(Math.cos(x * 0.03) * 2)
    } else {
      // Elevated shrine bluff on right
      const t = Math.min(1, (x - 436) / 36)
      surfaceY = Math.round(120 - t * 12 + Math.sin(x * 0.05) * 1.5)
    }

    // Grass crust
    px(ctx, x, surfaceY, 1, 2, pal.grassHighlight)
    px(ctx, x, surfaceY + 2, 1, 4, pal.grassMid)
    px(ctx, x, surfaceY + 6, 1, 3, pal.grassShadow)

    // Stratified earth & rock cliff face
    px(ctx, x, surfaceY + 9, 1, 14, pal.dirtTop)
    px(ctx, x, surfaceY + 23, 1, 18, pal.dirtMid)
    px(ctx, x, surfaceY + 41, 1, h - (surfaceY + 41), pal.dirtDark)

    // Cobblestone path across village terrace
    if (x > 268 && x < 442 && x % 4 !== 0) {
      px(ctx, x, surfaceY + 1, 3, 2, x % 8 < 4 ? pal.stoneLight : pal.stoneMid)
    }
  }

  // Pixel rock strata accents on cliff face
  for (let i = 0; i < 36; i += 1) {
    const rx = (i * 53 + 12) % (w - 16)
    const ry = 142 + ((i * 17) % 24)
    px(ctx, rx, ry, 8 + (i % 6), 3, i % 2 === 0 ? pal.stoneMid : pal.stoneDark)
  }

  // Midground shimmering river under bridge
  px(ctx, 200, 134, 60, 14, pal.lakeBase)
  for (let i = 0; i < 14; i += 1) {
    px(ctx, 204 + ((i * 13) % 44), 136 + (i % 5) * 2, 6, 1, pal.lakeShimmer)
  }

  // Village buildings & landmarks balanced across central panoramic frame
  drawAtelierCottage(ctx, 108, 123, pal)
  drawWoodenBridge(ctx, 194, 125, 72, pal)
  drawAtelierCottage(ctx, 306, 121, pal)
  drawStoneShrine(ctx, 456, 110, pal)

  // Environmental details: street lanterns, wooden signpost
  const lanternXs = [184, 276, 396, 446]
  for (const lx of lanternXs) {
    const ly = lx > 440 ? 112 : 121
    px(ctx, lx, ly - 15, 2, 15, pal.stoneDark)
    px(ctx, lx - 2, ly - 18, 6, 2, pal.stoneMid)
    px(ctx, lx - 1, ly - 16, 4, 4, pal.windowGlow)
  }
  // Wooden signpost near bridge
  px(ctx, 286, 108, 2, 13, pal.timber)
  px(ctx, 282, 109, 10, 4, pal.dirtTop)

  // Framing midground oak & blossom trees
  drawPixelTree(ctx, 36, 124, 'oak', pal)
  drawPixelTree(ctx, 412, 122, 'blossom', pal)
  drawPixelTree(ctx, 548, 112, 'pine', pal)

  return makeCrispTexture(canvas)
}

function drawHarborPierAndBoats(
  ctx: CanvasRenderingContext2D,
  w: number,
  groundEdgeY: number,
  pal: MoodPalette,
): void {
  // Mossy stone archway ruins on left hill
  px(ctx, 32, groundEdgeY - 34, 8, 34, pal.stoneMid)
  px(ctx, 64, groundEdgeY - 34, 8, 34, pal.stoneMid)
  px(ctx, 28, groundEdgeY - 40, 48, 7, pal.stoneLight)
  px(ctx, 30, groundEdgeY - 36, 44, 3, pal.stoneDark)
  px(ctx, 36, groundEdgeY - 39, 10, 4, pal.grassMid)
  px(ctx, 56, groundEdgeY - 37, 8, 3, pal.grassHighlight)

  // Stone quay steps down to harbor water
  px(ctx, 130, groundEdgeY, 72, 58, pal.stoneMid)
  px(ctx, 130, groundEdgeY, 72, 4, pal.stoneLight)
  px(ctx, 188, groundEdgeY + 8, 22, 50, pal.stoneDark)

  // Harbor water basin on right side
  px(ctx, 202, groundEdgeY + 12, w - 202, 46, pal.lakeBase)
  for (let i = 0; i < 48; i += 1) {
    const sx = 208 + ((i * 37) % (w - 224))
    const sy = groundEdgeY + 15 + ((i * 7) % 34)
    px(ctx, sx, sy, 6 + (i % 8), 1, pal.lakeShimmer)
  }

  // Harbor lighthouse / beacon tower on stone quay
  px(ctx, 148, groundEdgeY - 56, 22, 56, pal.wallLight)
  px(ctx, 162, groundEdgeY - 56, 8, 56, pal.wallShadow)
  px(ctx, 146, groundEdgeY - 42, 26, 4, pal.roofMid)
  px(ctx, 149, groundEdgeY - 68, 20, 12, pal.windowFrame)
  px(ctx, 152, groundEdgeY - 66, 14, 8, pal.windowGlow)
  px(ctx, 145, groundEdgeY - 73, 28, 5, pal.roofDark)
  px(ctx, 150, groundEdgeY - 78, 18, 5, pal.roofLight)

  // Wooden harbor dock extending over water
  px(ctx, 200, groundEdgeY + 8, 180, 5, pal.timber)
  px(ctx, 200, groundEdgeY + 8, 180, 2, pal.dirtTop)
  for (let pxX = 216; pxX <= 368; pxX += 38) {
    px(ctx, pxX, groundEdgeY - 4, 5, 36, pal.dirtDark)
    px(ctx, pxX + 1, groundEdgeY - 4, 2, 12, pal.dirtTop)
    // Glowing pier lantern on alternating pilings
    if ((pxX - 216) % 76 === 0) {
      px(ctx, pxX, groundEdgeY - 12, 5, 6, pal.windowFrame)
      px(ctx, pxX + 1, groundEdgeY - 11, 3, 4, pal.windowGlow)
    }
  }

  // Pixel Sailboat 1 moored at dock
  const b1x = 258
  const b1y = groundEdgeY + 16
  px(ctx, b1x, b1y, 44, 7, pal.timber)
  px(ctx, b1x + 4, b1y + 7, 36, 4, pal.dirtDark)
  px(ctx, b1x + 6, b1y - 1, 32, 2, pal.roofLight)
  px(ctx, b1x + 21, b1y - 36, 2, 36, pal.stoneLight)
  for (let dy = 0; dy < 28; dy += 1) {
    const sw = 2 + Math.floor((dy / 28) * 18)
    px(ctx, b1x + 23, b1y - 34 + dy, sw, 1, dy % 7 === 0 ? pal.roofMid : pal.wallLight)
  }

  // Smaller distant sailboat on far right
  const b2x = 414
  const b2y = groundEdgeY + 13
  px(ctx, b2x, b2y, 32, 5, pal.dirtTop)
  px(ctx, b2x + 3, b2y + 5, 26, 3, pal.dirtDark)
  px(ctx, b2x + 15, b2y - 26, 2, 26, pal.stoneMid)
  for (let dy = 0; dy < 20; dy += 1) {
    const sw = 2 + Math.floor((dy / 20) * 13)
    px(ctx, b2x + 17, b2y - 24 + dy, sw, 1, pal.wallShadow)
  }

  // Market crate stalls on stone quay
  px(ctx, 88, groundEdgeY - 18, 34, 18, pal.timber)
  px(ctx, 84, groundEdgeY - 24, 42, 6, pal.roofMid)
  px(ctx, 86, groundEdgeY - 24, 38, 2, pal.roofLight)
  px(ctx, 92, groundEdgeY - 10, 9, 10, pal.dirtTop)
  px(ctx, 105, groundEdgeY - 12, 10, 12, pal.windowGlow)
}

export function paintMidgroundSegmentTexture(
  segmentIndex: 0 | 1 | 2 | 3,
  mood: WorldMoodId,
): THREE.CanvasTexture {
  const w = 512
  const h = 180
  const { canvas, ctx } = createPixelCanvas(w, h)
  const pal = WORLD_MOOD_PALETTES[mood]
  const groundEdgeY = 122

  const surfaceAt = (x: number): number => {
    const edgeBlend = Math.min(1, Math.min(x, w - 1 - x) / 34)
    let raw = groundEdgeY
    if (segmentIndex === 0) {
      raw = groundEdgeY + Math.round(Math.sin((x / w) * Math.PI * 2) * 3)
    } else if (segmentIndex === 1) {
      if (x >= 132 && x < 204) {
        const t = (x - 132) / 72
        raw = groundEdgeY + Math.round(Math.sin(t * Math.PI) * 15)
      } else {
        raw = groundEdgeY + Math.round(Math.cos(x * 0.03) * 2)
      }
    } else if (segmentIndex === 2) {
      if (x >= 180 && x < 350) {
        const t = Math.sin(((x - 180) / 170) * Math.PI)
        raw = Math.round(groundEdgeY - t * 14)
      } else {
        raw = groundEdgeY + Math.round(Math.sin(x * 0.03) * 2)
      }
    } else {
      if (x > 202) {
        raw = groundEdgeY + 26
      } else {
        raw = groundEdgeY + Math.round(Math.sin(x * 0.035) * 2)
      }
    }
    if (segmentIndex === 3 && x > w - 34) {
      // Smooth rise back to groundEdgeY at right edge if wrapping or continuing
      const tail = (x - (w - 34)) / 34
      return Math.round(raw * (1 - tail) + groundEdgeY * tail)
    }
    return Math.round(groundEdgeY * (1 - edgeBlend) + raw * edgeBlend)
  }

  // Background tree silhouettes grounded to segment terrain
  if (segmentIndex === 0) {
    drawPixelTree(ctx, 56, groundEdgeY + 2, 'oak', pal)
    drawPixelTree(ctx, 134, groundEdgeY, 'pine', pal)
    drawPixelTree(ctx, 318, groundEdgeY, 'pine', pal)
    drawPixelTree(ctx, 418, groundEdgeY + 1, 'blossom', pal)
  } else if (segmentIndex === 1) {
    drawPixelTree(ctx, 42, groundEdgeY + 2, 'pine', pal)
    drawPixelTree(ctx, 224, groundEdgeY, 'blossom', pal)
    drawPixelTree(ctx, 392, groundEdgeY, 'pine', pal)
    drawPixelTree(ctx, 464, groundEdgeY + 1, 'oak', pal)
  } else if (segmentIndex === 2) {
    drawPixelTree(ctx, 58, groundEdgeY + 1, 'blossom', pal)
    drawPixelTree(ctx, 152, groundEdgeY - 2, 'pine', pal)
    drawPixelTree(ctx, 366, groundEdgeY - 2, 'blossom', pal)
    drawPixelTree(ctx, 444, groundEdgeY + 1, 'oak', pal)
  } else {
    drawPixelTree(ctx, 22, groundEdgeY + 1, 'pine', pal)
    drawPixelTree(ctx, 122, groundEdgeY, 'oak', pal)
  }

  // Continuous terrain earth & grass crust
  for (let x = 0; x < w; x += 1) {
    const sy = surfaceAt(x)
    const isWaterHarbor = segmentIndex === 3 && x >= 202 && x <= w - 18
    if (!isWaterHarbor) {
      px(ctx, x, sy, 1, 2, pal.grassHighlight)
      px(ctx, x, sy + 2, 1, 4, pal.grassMid)
      px(ctx, x, sy + 6, 1, 3, pal.grassShadow)
      px(ctx, x, sy + 9, 1, 14, pal.dirtTop)
      px(ctx, x, sy + 23, 1, 18, pal.dirtMid)
      px(ctx, x, sy + 41, 1, h - (sy + 41), pal.dirtDark)

      // Cobblestone path along trail
      if (x % 5 !== 0 && !(segmentIndex === 1 && x >= 132 && x < 204)) {
        px(ctx, x, sy + 1, 3, 2, x % 10 < 5 ? pal.stoneLight : pal.stoneMid)
      }
    } else {
      px(ctx, x, groundEdgeY + 42, 1, h - (groundEdgeY + 42), pal.dirtDark)
    }
  }

  // Stratified stones on cliff faces
  for (let i = 0; i < 28; i += 1) {
    const rx = (i * 53 + segmentIndex * 29) % (w - 18)
    const ry = groundEdgeY + 24 + ((i * 13) % 24)
    px(ctx, rx, ry, 7 + (i % 6), 3, i % 2 === 0 ? pal.stoneMid : pal.stoneDark)
  }

  if (segmentIndex === 0) {
    // Trailhead wooden lookout gate & wayfinder kiosk
    px(ctx, 198, groundEdgeY - 34, 5, 34, pal.timber)
    px(ctx, 250, groundEdgeY - 34, 5, 34, pal.timber)
    px(ctx, 192, groundEdgeY - 38, 68, 6, pal.roofMid)
    px(ctx, 195, groundEdgeY - 41, 62, 3, pal.roofLight)
    px(ctx, 222, groundEdgeY - 32, 8, 6, pal.windowGlow)
    // Wooden fence railing along trailhead overlook
    for (let fx = 88; fx <= 180; fx += 18) {
      px(ctx, fx, groundEdgeY - 12, 3, 12, pal.timber)
    }
    px(ctx, 88, groundEdgeY - 9, 95, 2, pal.dirtTop)
    // Trailhead signpost & stone lantern
    px(ctx, 276, groundEdgeY - 16, 2, 16, pal.stoneDark)
    px(ctx, 274, groundEdgeY - 19, 6, 4, pal.windowGlow)
    drawAtelierCottage(ctx, 336, groundEdgeY + 1, pal)
  } else if (segmentIndex === 1) {
    // River under bridge + cottages
    px(ctx, 138, groundEdgeY + 12, 60, 16, pal.lakeBase)
    for (let i = 0; i < 14; i += 1) {
      px(ctx, 142 + ((i * 11) % 44), groundEdgeY + 14 + (i % 5) * 2, 6, 1, pal.lakeShimmer)
    }
    drawAtelierCottage(ctx, 48, groundEdgeY + 1, pal)
    drawWoodenBridge(ctx, 134, groundEdgeY + 3, 70, pal)
    drawAtelierCottage(ctx, 268, groundEdgeY - 1, pal)
    // Street lanterns
    for (const lx of [126, 214, 360, 424]) {
      px(ctx, lx, groundEdgeY - 15, 2, 15, pal.stoneDark)
      px(ctx, lx - 2, groundEdgeY - 18, 6, 2, pal.stoneMid)
      px(ctx, lx - 1, groundEdgeY - 16, 4, 4, pal.windowGlow)
    }
  } else if (segmentIndex === 2) {
    // Elevated shrine terrace, serene pond & twin blossom trees
    const shrineY = surfaceAt(258)
    // Stone staircase ascending to shrine
    for (let s = 0; s < 5; s += 1) {
      px(ctx, 184 + s * 8, groundEdgeY - s * 3, 14, 4, pal.stoneMid)
      px(ctx, 184 + s * 8, groundEdgeY - s * 3, 14, 1, pal.stoneLight)
    }
    drawStoneShrine(ctx, 240, shrineY + 1, pal)
    // Torii-style wooden shrine archway on left of terrace
    px(ctx, 108, groundEdgeY - 38, 4, 38, pal.roofMid)
    px(ctx, 144, groundEdgeY - 38, 4, 38, pal.roofMid)
    px(ctx, 100, groundEdgeY - 40, 56, 4, pal.roofLight)
    px(ctx, 105, groundEdgeY - 31, 46, 3, pal.roofDark)
    // Reflection pond on right side
    px(ctx, 356, groundEdgeY + 4, 72, 9, pal.lakeBase)
    px(ctx, 368, groundEdgeY + 7, 18, 1, pal.lakeShimmer)
    px(ctx, 398, groundEdgeY + 9, 14, 1, pal.lakeShimmer)
    for (const lx of [92, 166, 316, 344]) {
      const ly = surfaceAt(lx)
      px(ctx, lx, ly - 15, 2, 15, pal.stoneDark)
      px(ctx, lx - 1, ly - 17, 4, 4, pal.windowGlow)
    }
  } else {
    drawHarborPierAndBoats(ctx, w, groundEdgeY, pal)
  }

  return makeCrispTexture(canvas)
}

export function paintAnimatedArtistSpriteSheet(mood: WorldMoodId): THREE.CanvasTexture {
  // 4-frame horizontal sprite sheet: 48x32 per frame -> 192x32 total
  const frameW = 48
  const frameH = 32
  const frames = 4
  const { canvas, ctx } = createPixelCanvas(frameW * frames, frameH)
  const pal = WORLD_MOOD_PALETTES[mood]

  for (let f = 0; f < frames; f += 1) {
    const ox = f * frameW
    const bob = f === 1 || f === 3 ? -1 : 0
    const slimeSquish = f === 1 ? 1 : f === 2 ? -1 : 0

    // Wooden painting easel on right
    px(ctx, ox + 30, 14, 2, 18, pal.timber)
    px(ctx, ox + 36, 14, 2, 18, pal.timber)
    px(ctx, ox + 33, 12, 2, 18, pal.dirtDark)
    // Canvas board on easel
    px(ctx, ox + 28, 11, 11, 10, '#fffdf7')
    px(ctx, ox + 29, 12, 9, 8, pal.skyBands[2])
    px(ctx, ox + 29, 17, 9, 3, pal.grassMid)
    px(ctx, ox + 34, 13, 2, 2, '#ff4f00')

    // Pixel artist character (standing left of easel)
    const cx = ox + 17
    const cy = 12 + bob
    px(ctx, cx, cy, 8, 5, '#ff4f00')
    px(ctx, cx + 1, cy - 1, 6, 2, '#ff7733')
    px(ctx, cx + 2, cy + 3, 5, 4, '#fccb9c')
    px(ctx, cx + 5, cy + 4, 1, 2, '#282b35')
    px(ctx, cx - 1, cy + 7, 10, 7, '#d9481c')
    px(ctx, cx + 1, cy + 8, 6, 6, '#3b6df6')
    const brushY = f === 1 || f === 2 ? cy + 7 : cy + 9
    px(ctx, cx + 7, brushY, 4, 2, '#fccb9c')
    px(ctx, cx + 10, brushY - 1, 2, 2, '#ffd08e')
    px(ctx, cx + 1, 28, 3, 4, '#282b35')
    px(ctx, cx + 5, 28, 3, 4, '#282b35')

    // Friendly emerald slime companion on left
    const sx = ox + 4
    const sy = 25 + slimeSquish
    px(ctx, sx + 1, sy, 6, 7 - slimeSquish, '#14c97e')
    px(ctx, sx, sy + 2, 8, 5 - slimeSquish, '#0e9f63')
    px(ctx, sx + 2, sy + 1, 4, 2, '#6ee7b7')
    px(ctx, sx + 5, sy + 3, 1, 1, '#fffdf7')
  }

  const tex = makeCrispTexture(canvas)
  tex.repeat.set(1 / frames, 1)
  return tex
}

export function paintForegroundTreeTexture(
  side: 'left' | 'right',
  mood: WorldMoodId,
): THREE.CanvasTexture {
  const w = 112
  const h = 160
  const { canvas, ctx } = createPixelCanvas(w, h)
  const pal = WORLD_MOOD_PALETTES[mood]

  if (side === 'left') {
    px(ctx, 0, 12, 22, h - 12, pal.fgTreeDark)
    px(ctx, 16, 20, 7, h - 20, pal.fgTreeMid)
    px(ctx, 22, 46, 14, 7, pal.fgTreeDark)
    const leaves = [
      { x: 16, y: 20, r: 22 },
      { x: 42, y: 15, r: 18 },
      { x: 66, y: 11, r: 13 },
      { x: 28, y: 38, r: 15 },
    ]
    for (const lf of leaves) {
      drawPixelCircle(ctx, lf.x, lf.y, lf.r, pal.fgTreeDark)
      drawPixelCircle(ctx, lf.x - 2, lf.y - 3, Math.max(4, lf.r - 5), pal.fgTreeMid)
    }
  } else {
    px(ctx, w - 22, 12, 22, h - 12, pal.fgTreeDark)
    px(ctx, w - 23, 20, 7, h - 20, pal.fgTreeMid)
    px(ctx, w - 36, 46, 14, 7, pal.fgTreeDark)
    const leaves = [
      { x: w - 16, y: 20, r: 22 },
      { x: w - 42, y: 15, r: 18 },
      { x: w - 66, y: 11, r: 13 },
      { x: w - 28, y: 38, r: 15 },
    ]
    for (const lf of leaves) {
      drawPixelCircle(ctx, lf.x, lf.y, lf.r, pal.fgTreeDark)
      drawPixelCircle(ctx, lf.x + 2, lf.y - 3, Math.max(4, lf.r - 5), pal.fgTreeMid)
    }
  }

  return makeCrispTexture(canvas)
}

export function paintForegroundPropTexture(
  kind: 'lantern-pillar' | 'blossom-bough' | 'harbor-piling',
  mood: WorldMoodId,
): THREE.CanvasTexture {
  const w = 96
  const h = 160
  const { canvas, ctx } = createPixelCanvas(w, h)
  const pal = WORLD_MOOD_PALETTES[mood]

  if (kind === 'lantern-pillar') {
    // Tall near-camera carved stone lantern silhouette passing foreground
    px(ctx, 36, 56, 22, 104, pal.fgTreeDark)
    px(ctx, 40, 56, 6, 104, pal.fgTreeMid)
    px(ctx, 26, 48, 44, 8, pal.fgTreeDark)
    px(ctx, 32, 26, 32, 22, pal.fgTreeDark)
    px(ctx, 38, 30, 20, 14, pal.windowGlow)
    px(ctx, 20, 18, 56, 8, pal.fgTreeDark)
    px(ctx, 28, 12, 40, 6, pal.fgTreeMid)
    px(ctx, 44, 6, 8, 6, pal.fgTreeDark)
  } else if (kind === 'blossom-bough') {
    // Dark foreground trunk + vivid blossom clusters sweeping top-center
    px(ctx, 38, 28, 16, 132, pal.fgTreeDark)
    px(ctx, 42, 32, 5, 128, pal.fgTreeMid)
    const clusters = [
      { x: 28, y: 34, r: 20 },
      { x: 54, y: 26, r: 22 },
      { x: 72, y: 42, r: 15 },
      { x: 18, y: 52, r: 14 },
    ]
    for (const c of clusters) {
      drawPixelCircle(ctx, c.x, c.y, c.r, pal.blossomDark)
      drawPixelCircle(ctx, c.x - 2, c.y - 3, Math.max(4, c.r - 5), pal.blossomMid)
      drawPixelCircle(ctx, c.x - 3, c.y - 5, Math.max(2, c.r - 9), pal.blossomLight)
    }
  } else {
    // Near-camera weathered harbor rope piling with warm lantern
    px(ctx, 34, 48, 20, 112, pal.fgTreeDark)
    px(ctx, 38, 48, 6, 112, pal.fgTreeMid)
    px(ctx, 32, 74, 24, 6, pal.dirtTop)
    px(ctx, 32, 84, 24, 6, pal.dirtMid)
    // Hanging rope arc & glowing lantern
    px(ctx, 54, 62, 18, 3, pal.fgTreeDark)
    px(ctx, 64, 65, 10, 14, pal.windowFrame)
    px(ctx, 66, 67, 6, 10, pal.windowGlow)
  }

  return makeCrispTexture(canvas)
}

export function paintForegroundGrassTexture(mood: WorldMoodId): THREE.CanvasTexture {
  const w = 512
  const h = 52
  const { canvas, ctx } = createPixelCanvas(w, h)
  const pal = WORLD_MOOD_PALETTES[mood]

  px(ctx, 0, h - 14, w, 14, pal.fgGrassDark)
  px(ctx, 0, h - 16, w, 3, pal.fgGrassLight)

  const flowerColors = ['#ff4f00', '#ffd08e', '#7ec2e8', '#ffb8c6']
  for (let x = 0; x < w; x += 3) {
    const bladeH = 7 + ((x * 19) % 15)
    const lean = ((x * 7) % 3) - 1
    for (let dy = 0; dy < bladeH; dy += 1) {
      const col = dy > bladeH - 4 ? pal.fgGrassLight : pal.fgGrassDark
      px(ctx, x + (dy > bladeH * 0.6 ? lean : 0), h - 14 - dy, 2, 1, col)
    }

    if (x % 24 === 0) {
      const fCol = flowerColors[(x / 24) % flowerColors.length]!
      const fy = h - 16 - bladeH
      px(ctx, x, fy + 2, 1, 6, pal.fgGrassLight)
      px(ctx, x - 1, fy, 3, 3, fCol)
      px(ctx, x, fy + 1, 1, 1, '#fffdf7')
    }
  }

  return makeCrispTexture(canvas, true)
}

export function paintMotesTexture(mood: WorldMoodId): THREE.CanvasTexture {
  const w = 320
  const h = 140
  const { canvas, ctx } = createPixelCanvas(w, h)
  const pal = WORLD_MOOD_PALETTES[mood]

  for (let i = 0; i < 28; i += 1) {
    const mx = (i * 47 + 13) % (w - 4)
    const my = (i * 31 + 11) % (h - 24)
    const size = i % 4 === 0 ? 2 : 1
    ctx.fillStyle = i % 3 === 0 ? pal.blossomLight : pal.moteColor
    ctx.fillRect(mx, my, size, size)
  }

  return makeCrispTexture(canvas, true)
}

export function paintSmokePuffTexture(): THREE.CanvasTexture {
  const { canvas, ctx } = createPixelCanvas(24, 24)
  ctx.fillStyle = 'rgba(255, 253, 247, 0.72)'
  drawPixelCircle(ctx, 12, 14, 5, 'rgba(255, 253, 247, 0.65)')
  drawPixelCircle(ctx, 10, 10, 4, 'rgba(255, 253, 247, 0.8)')
  drawPixelCircle(ctx, 14, 11, 3, 'rgba(220, 224, 236, 0.75)')
  return makeCrispTexture(canvas)
}
