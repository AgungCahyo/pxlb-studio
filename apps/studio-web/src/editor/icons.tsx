import type { ReactElement } from 'react'

export type IconName =
  | 'move'
  | 'brush'
  | 'eraser'
  | 'eyedropper'
  | 'hand'
  | 'undo'
  | 'redo'
  | 'export'
  | 'save'
  | 'plus'
  | 'minus'
  | 'trash'
  | 'duplicate'
  | 'merge'
  | 'eye'
  | 'eye-off'
  | 'lock'
  | 'unlock'
  | 'alpha-lock'
  | 'up'
  | 'down'
  | 'left'
  | 'right'
  | 'new'
  | 'fill'
  | 'line'
  | 'rect'
  | 'ellipse'
  | 'polygon'
  | 'selection'
  | 'more'
  | 'back'
  | 'gear'
  | 'image'
  | 'mirror'
  | 'preview'
  | 'chevron'
  | 'play'
  | 'pause'
  | 'onion'
  | 'grip'
  | 'resize'
  | 'info'
  | 'flip-h'
  | 'flip-v'
  | 'rotate-cw'
  | 'outline'
  | 'palette-load'
  | 'grid'
  | 'tiles'
  | 'sync'
  | 'check'
  | 'link'
  | 'unlink'
  | 'film'
  | 'lasso'
  | 'wand'
  | 'spray'
  | 'spray-opacity'
  | 'dither'
  | 'shade'
  | 'blend'
  | 'rect-filled'
  | 'ellipse-filled'
  | 'pixel-perfect'
  | 'fit-view'
  | 'select-all'
  | 'invert'
  | 'board'
  | 'folder'
  | 'folder-plus'
  | 'magic'
  | 'cut'
  | 'paste'
  | 'edit'
  | 'sliders'
  | 'first-frame'
  | 'last-frame'
  | 'scrub'
  | 'tag'
  | 'doc'
  | 'shift-left'
  | 'shift-right'
  | 'adjust'
  | 'levels'
  | 'text'
  | 'aa'
  | 'fx'
  | 'liquify'
  | 'joystick'
  | 'remap'
  | 'preset'
  | 'curve'
  | 'rotate-free'
  | 'clipping'
  | 'restore'
  | 'blur'

function px(x: number, y: number, w = 1, h = 1): ReactElement {
  return <rect key={`${x}-${y}-${w}-${h}`} x={x} y={y} width={w} height={h} />
}

const PIXEL_ICONS: Partial<Record<IconName, ReactElement[]>> = {
  move: [
    px(4, 2, 1, 11),
    px(5, 3, 1, 9),
    px(6, 4, 1, 7),
    px(7, 5, 1, 5),
    px(8, 6, 1, 4),
    px(9, 7, 1, 3),
    px(10, 8, 1, 2),
    px(11, 9, 1, 1),
    px(7, 10, 1, 3),
    px(8, 12, 1, 2),
  ],
  brush: [
    px(11, 2, 3, 1),
    px(10, 3, 4, 1),
    px(9, 4, 4, 1),
    px(8, 5, 4, 1),
    px(7, 6, 4, 1),
    px(6, 7, 4, 1),
    px(5, 8, 4, 1),
    px(4, 9, 4, 1),
    px(3, 10, 4, 1),
    px(3, 11, 3, 1),
    px(2, 12, 3, 1),
    px(2, 13, 2, 1),
  ],
  eraser: [
    px(8, 3, 5, 1),
    px(7, 4, 6, 1),
    px(6, 5, 6, 1),
    px(5, 6, 6, 1),
    px(4, 7, 6, 1),
    px(3, 8, 6, 1),
    px(3, 9, 5, 1),
    px(3, 10, 4, 1),
    px(3, 11, 8, 1),
    px(4, 12, 9, 1),
  ],
  line: [
    px(12, 2, 2, 2),
    px(10, 4, 2, 2),
    px(8, 6, 2, 2),
    px(6, 8, 2, 2),
    px(4, 10, 2, 2),
    px(2, 12, 2, 2),
  ],
  rect: [
    px(2, 3, 12, 2),
    px(2, 11, 12, 2),
    px(2, 5, 2, 6),
    px(12, 5, 2, 6),
  ],
  'rect-filled': [
    px(2, 3, 12, 10),
  ],
  ellipse: [
    px(5, 3, 6, 1),
    px(3, 4, 2, 1),
    px(11, 4, 2, 1),
    px(2, 5, 1, 6),
    px(13, 5, 1, 6),
    px(3, 11, 2, 1),
    px(11, 11, 2, 1),
    px(5, 12, 6, 1),
  ],
  'ellipse-filled': [
    px(5, 3, 6, 1),
    px(3, 4, 10, 1),
    px(2, 5, 12, 6),
    px(3, 11, 10, 1),
    px(5, 12, 6, 1),
  ],
  'pixel-perfect': [
    px(2, 11, 2, 2),
    px(4, 9, 2, 2),
    px(6, 7, 2, 2),
    px(8, 5, 2, 2),
    px(10, 3, 2, 2),
    px(12, 3, 2, 2),
  ],
  'select-all': [
    px(2, 2, 3, 1),
    px(7, 2, 2, 1),
    px(11, 2, 3, 1),
    px(2, 13, 3, 1),
    px(7, 13, 2, 1),
    px(11, 13, 3, 1),
    px(2, 5, 1, 2),
    px(2, 9, 1, 2),
    px(13, 5, 1, 2),
    px(13, 9, 1, 2),
    px(5, 5, 6, 6),
  ],
  invert: [
    px(2, 2, 12, 1),
    px(2, 13, 12, 1),
    px(2, 3, 1, 10),
    px(13, 3, 1, 10),
    px(4, 4, 4, 8),
    px(8, 4, 4, 4),
  ],
  board: [
    px(3, 3, 3, 3),
    px(10, 3, 3, 3),
    px(3, 10, 3, 3),
    px(10, 10, 3, 3),
  ],
  selection: [
    px(2, 2, 3, 1),
    px(7, 2, 2, 1),
    px(11, 2, 3, 1),
    px(2, 13, 3, 1),
    px(7, 13, 2, 1),
    px(11, 13, 3, 1),
    px(2, 4, 1, 2),
    px(2, 7, 1, 2),
    px(2, 10, 1, 2),
    px(13, 4, 1, 2),
    px(13, 7, 1, 2),
    px(13, 10, 1, 2),
  ],
  fill: [
    px(6, 2, 1, 2),
    px(5, 4, 4, 1),
    px(4, 5, 6, 1),
    px(3, 6, 8, 1),
    px(3, 7, 8, 1),
    px(4, 8, 6, 1),
    px(5, 9, 4, 1),
    px(11, 8, 2, 2),
    px(12, 10, 2, 3),
    px(11, 12, 2, 2),
  ],
  eyedropper: [
    px(11, 2, 3, 1),
    px(10, 3, 4, 1),
    px(9, 4, 3, 1),
    px(8, 5, 3, 1),
    px(9, 6, 3, 1),
    px(7, 6, 2, 2),
    px(6, 8, 2, 2),
    px(5, 9, 2, 2),
    px(4, 10, 2, 2),
    px(3, 11, 2, 2),
    px(2, 13, 2, 1),
  ],
  more: [px(2, 7, 2, 2), px(7, 7, 2, 2), px(12, 7, 2, 2)],
  back: [
    px(6, 3, 2, 1),
    px(5, 4, 2, 1),
    px(4, 5, 2, 1),
    px(3, 6, 2, 1),
    px(2, 7, 12, 2),
    px(3, 9, 2, 1),
    px(4, 10, 2, 1),
    px(5, 11, 2, 1),
    px(6, 12, 2, 1),
  ],
  save: [
    px(2, 2, 10, 1),
    px(12, 3, 1, 1),
    px(2, 3, 1, 11),
    px(13, 4, 1, 10),
    px(4, 3, 2, 4),
    px(8, 3, 2, 4),
    px(4, 9, 8, 5),
    px(2, 13, 12, 1),
  ],
  gear: [
    px(6, 2, 4, 2),
    px(6, 12, 4, 2),
    px(2, 6, 2, 4),
    px(12, 6, 2, 4),
    px(4, 4, 2, 2),
    px(10, 4, 2, 2),
    px(4, 10, 2, 2),
    px(10, 10, 2, 2),
    px(5, 5, 6, 1),
    px(5, 10, 6, 1),
    px(5, 6, 1, 4),
    px(10, 6, 1, 4),
  ],
  new: [
    px(3, 2, 7, 1),
    px(10, 3, 2, 2),
    px(3, 3, 1, 11),
    px(12, 5, 1, 9),
    px(3, 13, 10, 1),
    px(7, 7, 2, 5),
    px(5, 9, 6, 2),
  ],
  undo: [
    px(4, 3, 2, 1),
    px(3, 4, 2, 1),
    px(2, 5, 9, 2),
    px(3, 7, 2, 1),
    px(4, 8, 2, 1),
    px(11, 6, 2, 5),
    px(5, 11, 7, 2),
  ],
  redo: [
    px(10, 3, 2, 1),
    px(11, 4, 2, 1),
    px(5, 5, 9, 2),
    px(11, 7, 2, 1),
    px(10, 8, 2, 1),
    px(3, 6, 2, 5),
    px(4, 11, 7, 2),
  ],
  mirror: [
    px(7, 2, 2, 12),
    px(2, 7, 4, 2),
    px(10, 7, 4, 2),
    px(4, 4, 2, 2),
    px(10, 4, 2, 2),
    px(4, 10, 2, 2),
    px(10, 10, 2, 2),
  ],
  image: [
    px(2, 3, 12, 1),
    px(2, 12, 12, 1),
    px(2, 4, 1, 8),
    px(13, 4, 1, 8),
    px(4, 5, 2, 2),
    px(4, 10, 3, 2),
    px(7, 8, 3, 4),
    px(10, 9, 2, 3),
  ],
  preview: [
    px(2, 2, 4, 1),
    px(2, 2, 1, 4),
    px(10, 2, 4, 1),
    px(13, 2, 1, 4),
    px(2, 13, 4, 1),
    px(2, 10, 1, 4),
    px(10, 13, 4, 1),
    px(13, 10, 1, 4),
    px(6, 6, 4, 4),
  ],
  grip: [
    px(4, 3, 2, 2),
    px(10, 3, 2, 2),
    px(4, 7, 2, 2),
    px(10, 7, 2, 2),
    px(4, 11, 2, 2),
    px(10, 11, 2, 2),
  ],
  resize: [
    px(12, 4, 2, 10),
    px(4, 12, 10, 2),
    px(9, 7, 3, 5),
    px(7, 9, 5, 3),
  ],
  play: [
    px(4, 3, 2, 10),
    px(6, 4, 2, 8),
    px(8, 5, 2, 6),
    px(10, 6, 2, 4),
    px(12, 7, 1, 2),
  ],
  pause: [px(4, 3, 3, 10), px(9, 3, 3, 10)],
  onion: [
    px(5, 3, 4, 1),
    px(3, 5, 2, 6),
    px(9, 5, 2, 6),
    px(5, 12, 4, 1),
    px(8, 4, 4, 1),
    px(11, 5, 2, 6),
    px(8, 11, 4, 1),
  ],
}

const STROKE_ICONS: Partial<Record<IconName, string[]>> = {
  hand: [
    'M7 13V7a1.5 1.5 0 013 0v5-7a1.5 1.5 0 013 0v7-4a1.5 1.5 0 013 0v5-2a1.5 1.5 0 013 0v6a5 5 0 01-5 5h-2a5 5 0 01-5-5v-5a1.5 1.5 0 013 0z',
  ],
  export: ['M12 3v12', 'M7 10l5 5 5-5', 'M4 20h16'],
  plus: ['M12 5v14', 'M5 12h14'],
  minus: ['M5 12h14'],
  trash: ['M4 7h16', 'M9 7V4h6v3', 'M7 7l1 13h8l1-13'],
  duplicate: ['M8 8h11v11H8z', 'M5 16H4V4h12v1'],
  merge: ['M12 3v12', 'M7 11l5 5 5-5', 'M5 20h14'],
  eye: ['M2 12s4-7 10-7 10 7 10 7-4 7-10 7-10-7-10-7z', 'M12 9a3 3 0 100 6 3 3 0 000-6z'],
  'eye-off': [
    'M3 3l18 18',
    'M10 5.3A11 11 0 0112 5c6 0 10 7 10 7a16 16 0 01-3 3.7',
    'M6.3 6.4A16 16 0 002 12s4 7 10 7a10 10 0 004.2-.9',
  ],
  lock: ['M6 11h12v9H6z', 'M8 11V7a4 4 0 018 0v4'],
  unlock: ['M6 11h12v9H6z', 'M8 11V7a4 4 0 017.5-1.9'],
  'alpha-lock': ['M5 5h4v4H5z', 'M11 5h4v4h-4z', 'M8 11h4v4H8z', 'M14 11h5v8h-7v-5'],
  up: ['M6 14l6-6 6 6'],
  down: ['M6 10l6 6 6-6'],
  left: ['M14 6l-6 6 6 6'],
  right: ['M10 6l6 6-6 6'],
  chevron: ['M6 14l6-6 6 6'],
  info: ['M12 2a10 10 0 100 20 10 10 0 000-20z', 'M12 16v-4', 'M12 8h.01'],
  'flip-h': ['M12 3v18', 'M7 7l-4 5 4 5z', 'M17 7l4 5-4 5z'],
  'flip-v': ['M3 12h18', 'M7 7l5-4 5 4z', 'M7 17l5 4 5-4z'],
  'rotate-cw': ['M20 4v6h-6', 'M19.4 10A8 8 0 106 18'],
  outline: ['M5 5h14v14H5z', 'M9 9h6v6H9z'],
  'palette-load': ['M3 7h7l2 2h9v10H3z'],
  grid: ['M3 9h18', 'M3 15h18', 'M9 3v18', 'M15 3v18'],
  tiles: ['M4 4h7v7H4z', 'M13 4h7v7h-7z', 'M4 13h7v7H4z', 'M13 13h7v7h-7z'],
  sync: ['M4 12a8 8 0 0114-5', 'M18 3v4h-4', 'M20 12a8 8 0 01-14 5', 'M6 21v-4h4'],
  check: ['M5 12l5 5 9-9'],
  link: ['M10 13a5 5 0 007.5.5l2.5-2.5a5 5 0 00-7-7l-1.5 1.5', 'M14 11a5 5 0 00-7.5-.5L4 13a5 5 0 007 7l1.5-1.5'],
  unlink: ['M18.8 13.2L20 12a5 5 0 00-7-7l-1.2 1.2', 'M5.2 10.8L4 12a5 5 0 007 7l1.2-1.2', 'M2 2l20 20'],
  film: ['M3 5h18v14H3z', 'M7 5v14', 'M17 5v14', 'M3 9h4', 'M3 15h4', 'M17 9h4', 'M17 15h4'],
  lasso: ['M12 4c5 0 8 3 8 6.5S16 17 11 17c-4.5 0-7-2.5-7-6 0-3 3-7 8-7z', 'M9 17c-1 2 1 4 3 3'],
  wand: ['M4 20L15 9', 'M15 4v2', 'M19 8h2', 'M17.5 5.5l1.5-1.5', 'M12 6l-1-1'],
  spray: ['M8 10h6v10H8z', 'M9 7h4v3H9z', 'M4 5h.01', 'M2 8h.01', 'M6 4h.01', 'M4 10h.01'],
  'spray-opacity': [
    'M8 10h6v10H8z',
    'M9 7h4v3H9z',
    'M3 5a1 1 0 102 0 1 1 0 00-2 0z',
    'M2 9h.01',
    'M6 4h.01',
    'M4.5 11.5a.8.8 0 101.6 0 .8.8 0 00-1.6 0z',
  ],
  dither: ['M4 4h4v4H4z', 'M12 4h4v4h-4z', 'M8 8h4v4H8z', 'M16 8h4v4h-4z', 'M4 12h4v4H4z', 'M12 12h4v4h-4z'],
  shade: ['M12 3a9 9 0 100 18V3z', 'M12 3a9 9 0 010 18'],
  blend: ['M9 9a5 5 0 100 10 5 5 0 000-10z', 'M15 9a5 5 0 100 10 5 5 0 000-10z'],
  polygon: ['M6 4l11 3 3 9-8 5-8-6z'],
  'fit-view': [
    'M4 8V4h4',
    'M16 4h4v4',
    'M20 16v4h-4',
    'M8 20H4v-4',
    'M8 8h8v8H8z',
  ],
  folder: ['M3 7a2 2 0 012-2h4l2 2h8a2 2 0 012 2v8a2 2 0 01-2 2H5a2 2 0 01-2-2V7z'],
  'folder-plus': [
    'M3 7a2 2 0 012-2h4l2 2h8a2 2 0 012 2v8a2 2 0 01-2 2H5a2 2 0 01-2-2V7z',
    'M12 10v6',
    'M9 13h6',
  ],
  magic: [
    'M12 3l1.8 4.2L18 9l-4.2 1.8L12 15l-1.8-4.2L6 9l4.2-1.8L12 3z',
    'M18.5 14.5l.8 1.7 1.7.8-1.7.8-.8 1.7-.8-1.7-1.7-.8 1.7-.8.8-1.7z',
  ],
  cut: [
    'M6 6a2.5 2.5 0 100 5 2.5 2.5 0 000-5z',
    'M6 13a2.5 2.5 0 100 5 2.5 2.5 0 000-5z',
    'M8.2 9.5L20 16',
    'M8.2 14.5L20 8',
  ],
  paste: [
    'M9 4h6v3H9z',
    'M9 5H6a2 2 0 00-2 2v12a2 2 0 002 2h12a2 2 0 002-2V7a2 2 0 00-2-2h-3',
  ],
  edit: [
    'M12 20h9',
    'M16.5 3.5a2.1 2.1 0 013 3L7 19l-4 1 1-4L16.5 3.5z',
  ],
  sliders: [
    'M4 7h16',
    'M4 17h16',
    'M9 4v6',
    'M15 14v6',
  ],
  'first-frame': ['M6 5v14', 'M18 6l-7 6 7 6V6z'],
  'last-frame': ['M18 5v14', 'M6 6l7 6-7 6V6z'],
  scrub: ['M8 8l-4 4 4 4', 'M16 8l4 4-4 4', 'M4 12h16'],
  tag: ['M4 7a2 2 0 012-2h6l7 7-7 7-7-7V7z', 'M9 9h.01'],
  doc: ['M6 3h9l4 4v14H6z', 'M14 3v5h5', 'M9 12h6', 'M9 16h6'],
  'shift-left': ['M19 12H5', 'M11 6l-6 6 6 6'],
  'shift-right': ['M5 12h14', 'M13 6l6 6-6 6'],
  adjust: ['M12 3v18', 'M12 3a9 9 0 000 18', 'M12 7h4', 'M12 12h6', 'M12 17h3'],
  levels: ['M3 20h18', 'M5 20V14', 'M9 20V8', 'M13 20V5', 'M17 20V11', 'M20 20V16'],
  text: ['M4 6V4h16v2', 'M12 4v16', 'M9 20h6'],
  aa: ['M4 17l3.5-10 3.5 10', 'M5 14h5', 'M13 17l3.5-10 3.5 10', 'M14 14h5'],
  fx: ['M4 6h16', 'M4 12h12', 'M4 18h6', 'M16 14l4 4', 'M20 14l-4 4'],
  liquify: ['M12 3c4 4 6 7 6 10a6 6 0 01-12 0c0-3 2-6 6-10z', 'M9 14c1 1.5 3 2 5 1'],
  joystick: ['M12 5a3 3 0 100 6 3 3 0 000-6z', 'M12 11v5', 'M6 19h12', 'M8 16h8v3H8z'],
  remap: ['M4 6h6v6H4z', 'M14 12h6v6h-6z', 'M10 9h4l2 3'],
  preset: ['M6 4h12v16l-6-4-6 4V4z'],
  curve: ['M4 18C6 6 18 18 20 6'],
  'rotate-free': ['M21 12a9 9 0 11-3-6.7', 'M21 4v5h-5', 'M12 9v6', 'M9 12h6'],
  clipping: ['M9 14H4V4h10v5', 'M10 10h10v10H10z', 'M13 7l-3 3'],
  restore: ['M3 12a9 9 0 103-6.7', 'M3 4v5h5', 'M12 8v4l3 2'],
  blur: ['M12 3a9 9 0 100 18 9 9 0 000-18z', 'M8 12h8', 'M12 8v8'],
}

export function Icon({ name }: { readonly name: IconName }) {
  const pixelRects = PIXEL_ICONS[name]
  if (pixelRects !== undefined) {
    return (
      <svg
        className="icon pixel-icon"
        viewBox="0 0 16 16"
        shapeRendering="crispEdges"
        aria-hidden="true"
      >
        <g fill="currentColor" stroke="none">
          {pixelRects}
        </g>
      </svg>
    )
  }
  const paths = STROKE_ICONS[name] ?? []
  return (
    <svg className="icon" viewBox="0 0 24 24" aria-hidden="true">
      {paths.map((path) => (
        <path key={path} d={path} />
      ))}
    </svg>
  )
}
