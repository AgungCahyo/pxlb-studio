import { createContext, useContext, type ReactElement, type ReactNode } from 'react'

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
  | 'copy'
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
  | 'close'
  | 'light-brush'
  | 'light-beam'
  | 'light-streak'
  | 'light-trail'
  | 'neon-pen'
  | 'gradient-linear'
  | 'gradient-radial'

function px(x: number, y: number, w = 1, h = 1): ReactElement {
  return <rect key={`${x}-${y}-${w}-${h}`} x={x} y={y} width={w} height={h} />
}

const PIXEL_ICONS: Record<IconName, ReactElement[]> = {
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
  hand: [
    px(6, 2, 2, 5),
    px(8, 3, 2, 5),
    px(10, 4, 2, 4),
    px(4, 6, 2, 5),
    px(4, 10, 8, 3),
    px(5, 13, 6, 1),
  ],
  export: [px(7, 2, 2, 5), px(4, 6, 8, 2), px(6, 8, 4, 2), px(2, 12, 2, 2), px(12, 12, 2, 2), px(2, 13, 12, 1)],
  plus: [px(7, 3, 2, 10), px(3, 7, 10, 2)],
  minus: [px(3, 7, 10, 2)],
  trash: [px(5, 2, 6, 1), px(3, 4, 10, 1), px(4, 5, 1, 8), px(11, 5, 1, 8), px(5, 12, 6, 1), px(6, 6, 1, 5), px(9, 6, 1, 5)],
  copy: [px(5, 2, 8, 1), px(5, 3, 1, 2), px(12, 3, 1, 8), px(11, 10, 2, 1), px(3, 5, 8, 1), px(3, 6, 1, 8), px(10, 6, 1, 8), px(3, 13, 8, 1), px(5, 8, 4, 1), px(5, 10, 4, 1)],
  duplicate: [px(6, 2, 8, 1), px(6, 2, 1, 6), px(13, 2, 1, 6), px(6, 7, 8, 1), px(2, 6, 8, 1), px(2, 6, 1, 8), px(9, 6, 1, 8), px(2, 13, 8, 1)],
  merge: [px(3, 2, 3, 2), px(10, 2, 3, 2), px(6, 4, 4, 2), px(7, 6, 2, 4), px(4, 11, 8, 2)],
  eye: [px(5, 5, 6, 1), px(3, 6, 2, 1), px(11, 6, 2, 1), px(2, 7, 1, 2), px(13, 7, 1, 2), px(3, 9, 2, 1), px(11, 9, 2, 1), px(5, 10, 6, 1), px(6, 7, 4, 2)],
  'eye-off': [px(5, 5, 6, 1), px(2, 7, 1, 2), px(13, 7, 1, 2), px(5, 10, 6, 1), px(6, 7, 4, 2), px(3, 3, 1, 1), px(5, 5, 1, 1), px(7, 7, 1, 1), px(9, 9, 1, 1), px(11, 11, 1, 1), px(13, 13, 1, 1)],
  lock: [px(5, 2, 6, 1), px(5, 3, 1, 3), px(10, 3, 1, 3), px(4, 6, 8, 1), px(4, 7, 1, 6), px(11, 7, 1, 6), px(4, 12, 8, 1), px(7, 8, 2, 3)],
  unlock: [px(5, 2, 6, 1), px(10, 2, 1, 2), px(5, 3, 1, 3), px(4, 6, 8, 1), px(4, 7, 1, 6), px(11, 7, 1, 6), px(4, 12, 8, 1)],
  'alpha-lock': [px(5, 2, 6, 1), px(5, 3, 1, 3), px(10, 3, 1, 3), px(3, 6, 10, 8), px(4, 7, 3, 3), px(9, 7, 3, 3), px(6, 10, 3, 3)],
  up: [px(7, 2, 2, 1), px(5, 3, 6, 2), px(3, 5, 10, 2), px(7, 7, 2, 7)],
  down: [px(7, 13, 2, 1), px(5, 11, 6, 2), px(3, 9, 10, 2), px(7, 2, 2, 7)],
  left: [px(2, 7, 1, 2), px(3, 5, 2, 6), px(5, 3, 2, 10), px(7, 7, 7, 2)],
  right: [px(13, 7, 1, 2), px(11, 5, 2, 6), px(9, 3, 2, 10), px(2, 7, 7, 2)],
  chevron: [px(4, 6, 2, 2), px(6, 8, 4, 2), px(10, 6, 2, 2)],
  info: [px(4, 2, 8, 1), px(4, 13, 8, 1), px(4, 3, 1, 10), px(11, 3, 1, 10), px(7, 4, 2, 2), px(7, 7, 2, 4)],
  'flip-h': [px(7, 2, 2, 12), px(2, 7, 3, 2), px(3, 5, 2, 2), px(3, 9, 2, 2), px(11, 7, 3, 2), px(11, 5, 2, 2), px(11, 9, 2, 2)],
  'flip-v': [px(2, 7, 12, 2), px(7, 2, 2, 3), px(5, 3, 2, 2), px(9, 3, 2, 2), px(7, 11, 2, 3), px(5, 11, 2, 2), px(9, 11, 2, 2)],
  'rotate-cw': [px(8, 3, 4, 1), px(11, 2, 2, 2), px(12, 4, 1, 3), px(4, 6, 1, 5), px(5, 11, 6, 1), px(11, 8, 1, 3)],
  outline: [px(2, 2, 12, 1), px(2, 13, 12, 1), px(2, 3, 1, 10), px(13, 3, 1, 10), px(5, 5, 6, 1), px(5, 10, 6, 1), px(5, 6, 1, 4), px(10, 6, 1, 4)],
  'palette-load': [px(2, 4, 5, 1), px(2, 5, 12, 1), px(2, 6, 1, 7), px(13, 6, 1, 7), px(2, 12, 12, 1), px(4, 8, 2, 2), px(7, 8, 2, 2), px(10, 8, 2, 2)],
  grid: [px(2, 2, 12, 1), px(2, 13, 12, 1), px(2, 3, 1, 10), px(13, 3, 1, 10), px(2, 7, 12, 1), px(7, 3, 1, 10)],
  tiles: [px(2, 2, 5, 5), px(9, 2, 5, 5), px(2, 9, 5, 5), px(9, 9, 5, 5)],
  sync: [px(4, 3, 6, 1), px(9, 2, 2, 2), px(10, 4, 1, 2), px(6, 12, 6, 1), px(5, 12, 2, 2), px(5, 10, 1, 2)],
  check: [px(3, 8, 2, 2), px(5, 10, 2, 2), px(7, 8, 2, 2), px(9, 6, 2, 2), px(11, 4, 2, 2)],
  link: [px(3, 5, 4, 1), px(3, 10, 4, 1), px(2, 6, 1, 4), px(6, 6, 1, 4), px(9, 5, 4, 1), px(9, 10, 4, 1), px(8, 6, 1, 4), px(12, 6, 1, 4)],
  unlink: [px(2, 5, 3, 1), px(2, 10, 3, 1), px(2, 6, 1, 4), px(4, 6, 1, 4), px(11, 5, 3, 1), px(11, 10, 3, 1), px(10, 6, 1, 4), px(13, 6, 1, 4), px(7, 4, 1, 1), px(8, 7, 1, 1), px(7, 10, 1, 1)],
  film: [px(2, 2, 12, 1), px(2, 13, 12, 1), px(2, 3, 2, 10), px(12, 3, 2, 10), px(5, 3, 1, 10), px(10, 3, 1, 10), px(2, 5, 2, 1), px(2, 8, 2, 1), px(12, 5, 2, 1), px(12, 8, 2, 1)],
  lasso: [px(5, 3, 6, 1), px(3, 4, 2, 1), px(11, 4, 2, 1), px(2, 5, 1, 5), px(13, 5, 1, 4), px(4, 10, 6, 1), px(8, 11, 1, 2), px(7, 13, 2, 1)],
  wand: [px(3, 12, 1, 1), px(4, 11, 1, 1), px(5, 10, 1, 1), px(6, 9, 1, 1), px(7, 8, 1, 1), px(8, 7, 1, 1), px(9, 6, 1, 1), px(10, 5, 1, 1), px(12, 2, 2, 2), px(13, 5, 1, 1)],
  spray: [px(7, 7, 4, 6), px(8, 5, 2, 2), px(3, 3, 1, 1), px(5, 2, 1, 1), px(2, 6, 1, 1), px(4, 5, 1, 1)],
  'spray-opacity': [px(7, 7, 4, 6), px(8, 5, 2, 2), px(4, 3, 1, 1), px(2, 6, 1, 1), px(3, 12, 3, 1)],
  dither: [px(3, 3, 2, 2), px(7, 3, 2, 2), px(11, 3, 2, 2), px(5, 5, 2, 2), px(9, 5, 2, 2), px(3, 7, 2, 2), px(7, 7, 2, 2), px(11, 7, 2, 2), px(5, 9, 2, 2), px(9, 9, 2, 2), px(3, 11, 2, 2), px(7, 11, 2, 2)],
  shade: [px(7, 2, 2, 1), px(5, 3, 2, 1), px(4, 4, 2, 1), px(3, 5, 2, 6), px(4, 11, 2, 1), px(5, 12, 2, 1), px(7, 13, 2, 1), px(8, 3, 5, 10)],
  blend: [px(3, 6, 6, 4), px(7, 6, 6, 4), px(4, 5, 4, 1), px(8, 5, 4, 1), px(4, 10, 4, 1), px(8, 10, 4, 1)],
  polygon: [px(7, 2, 2, 2), px(4, 5, 2, 2), px(10, 5, 2, 2), px(3, 8, 2, 3), px(11, 8, 2, 3), px(5, 11, 6, 2)],
  'fit-view': [px(2, 2, 3, 1), px(2, 3, 1, 2), px(11, 2, 3, 1), px(13, 3, 1, 2), px(2, 13, 3, 1), px(2, 11, 1, 2), px(11, 13, 3, 1), px(13, 11, 1, 2), px(6, 6, 4, 4)],
  folder: [px(2, 4, 5, 1), px(2, 5, 12, 1), px(2, 6, 1, 7), px(13, 6, 1, 7), px(2, 12, 12, 1)],
  'folder-plus': [px(2, 4, 5, 1), px(2, 5, 12, 1), px(2, 6, 1, 7), px(13, 6, 1, 7), px(2, 12, 12, 1), px(7, 7, 2, 4), px(5, 8, 6, 2)],
  magic: [px(7, 2, 2, 3), px(7, 7, 2, 3), px(4, 5, 3, 2), px(9, 5, 3, 2), px(12, 10, 2, 2)],
  cut: [px(2, 3, 3, 3), px(2, 10, 3, 3), px(5, 5, 1, 1), px(6, 6, 1, 1), px(7, 7, 1, 1), px(8, 6, 1, 1), px(9, 5, 1, 1), px(10, 4, 1, 1), px(8, 8, 1, 1), px(9, 9, 1, 1), px(10, 10, 1, 1), px(11, 11, 1, 1)],
  paste: [px(6, 2, 4, 2), px(3, 4, 10, 1), px(3, 5, 1, 8), px(12, 5, 1, 8), px(3, 12, 10, 1)],
  edit: [px(11, 2, 2, 1), px(10, 3, 2, 1), px(9, 4, 2, 1), px(8, 5, 2, 1), px(7, 6, 2, 1), px(6, 7, 2, 1), px(5, 8, 2, 1), px(4, 9, 2, 1), px(3, 10, 2, 1), px(2, 13, 8, 1)],
  sliders: [px(3, 4, 10, 1), px(3, 11, 10, 1), px(6, 2, 2, 4), px(10, 9, 2, 4)],
  'first-frame': [px(3, 3, 2, 10), px(12, 4, 2, 2), px(10, 6, 2, 2), px(8, 8, 2, 2), px(10, 10, 2, 2), px(12, 12, 2, 2)],
  'last-frame': [px(11, 3, 2, 10), px(2, 4, 2, 2), px(4, 6, 2, 2), px(6, 8, 2, 2), px(4, 10, 2, 2), px(2, 12, 2, 2)],
  scrub: [px(2, 7, 2, 2), px(4, 5, 2, 2), px(4, 9, 2, 2), px(12, 7, 2, 2), px(10, 5, 2, 2), px(10, 9, 2, 2), px(6, 7, 4, 2)],
  tag: [px(2, 5, 6, 6), px(8, 6, 2, 2), px(10, 5, 2, 2), px(12, 4, 2, 2), px(4, 7, 2, 2)],
  doc: [px(4, 2, 6, 1), px(4, 3, 1, 10), px(10, 2, 1, 3), px(11, 4, 2, 1), px(12, 5, 1, 8), px(4, 13, 9, 1), px(6, 7, 4, 1), px(6, 10, 4, 1)],
  'shift-left': [px(3, 7, 10, 2), px(3, 5, 2, 2), px(5, 3, 2, 2), px(3, 9, 2, 2), px(5, 11, 2, 2)],
  'shift-right': [px(3, 7, 10, 2), px(11, 5, 2, 2), px(9, 3, 2, 2), px(11, 9, 2, 2), px(9, 11, 2, 2)],
  adjust: [px(3, 3, 1, 10), px(3, 4, 6, 1), px(8, 3, 2, 3), px(3, 8, 8, 1), px(10, 7, 2, 3), px(3, 12, 4, 1), px(6, 11, 2, 3)],
  levels: [px(2, 13, 12, 1), px(3, 9, 2, 4), px(6, 6, 2, 7), px(9, 3, 2, 10), px(12, 8, 2, 5)],
  text: [px(3, 3, 10, 2), px(7, 3, 2, 10)],
  aa: [px(2, 4, 2, 8), px(4, 4, 2, 2), px(4, 7, 2, 2), px(6, 4, 1, 8), px(9, 6, 2, 6), px(11, 8, 2, 2), px(11, 11, 2, 1)],
  fx: [px(2, 3, 2, 10), px(2, 3, 4, 2), px(2, 7, 3, 2), px(8, 4, 2, 2), px(10, 6, 2, 2), px(12, 4, 2, 2), px(8, 10, 2, 2), px(12, 10, 2, 2), px(10, 8, 2, 2)],
  liquify: [px(7, 2, 2, 2), px(5, 4, 6, 2), px(4, 6, 8, 4), px(5, 10, 6, 2), px(6, 12, 4, 1)],
  joystick: [px(6, 2, 4, 4), px(7, 6, 2, 4), px(4, 11, 8, 2)],
  remap: [px(2, 2, 4, 4), px(10, 10, 4, 4), px(6, 4, 2, 2), px(8, 6, 2, 2), px(8, 8, 2, 2)],
  preset: [px(4, 2, 8, 1), px(4, 3, 1, 8), px(11, 3, 1, 8), px(4, 10, 2, 2), px(6, 12, 4, 2), px(10, 10, 2, 2)],
  curve: [px(2, 12, 2, 2), px(4, 9, 2, 2), px(6, 6, 2, 2), px(8, 4, 2, 2), px(10, 5, 2, 2), px(12, 8, 2, 2)],
  'rotate-free': [px(9, 3, 4, 1), px(12, 3, 1, 3), px(4, 6, 1, 5), px(5, 11, 6, 1), px(11, 8, 1, 3), px(7, 6, 2, 4), px(6, 7, 4, 2)],
  clipping: [px(2, 2, 7, 1), px(2, 3, 1, 6), px(2, 8, 7, 1), px(8, 3, 1, 6), px(7, 7, 7, 1), px(7, 8, 1, 6), px(7, 13, 7, 1), px(13, 8, 1, 6)],
  restore: [px(5, 3, 6, 1), px(4, 4, 1, 8), px(5, 12, 6, 1), px(11, 4, 1, 8), px(8, 3, 2, 1), px(7, 6, 1, 4), px(7, 9, 3, 1)],
  blur: [px(6, 4, 4, 1), px(4, 6, 1, 4), px(11, 6, 1, 4), px(6, 11, 4, 1), px(7, 7, 2, 2), px(3, 3, 1, 1), px(12, 3, 1, 1), px(3, 12, 1, 1), px(12, 12, 1, 1)],
  close: [
    px(3, 3, 2, 2),
    px(11, 3, 2, 2),
    px(5, 5, 2, 2),
    px(9, 5, 2, 2),
    px(7, 7, 2, 2),
    px(5, 9, 2, 2),
    px(9, 9, 2, 2),
    px(3, 11, 2, 2),
    px(11, 11, 2, 2),
  ],
  'light-brush': [
    px(10, 2, 3, 3),
    px(7, 5, 3, 3),
    px(4, 8, 3, 3),
    px(2, 11, 3, 3),
    px(3, 3, 1, 2),
    px(2, 4, 3, 1),
    px(11, 10, 1, 3),
    px(10, 11, 3, 1),
  ],
  'light-beam': [
    px(2, 2, 3, 3),
    px(5, 4, 3, 3),
    px(7, 6, 4, 4),
    px(9, 8, 5, 5),
    px(11, 11, 3, 3),
  ],
  'light-streak': [
    px(7, 1, 2, 4),
    px(7, 11, 2, 4),
    px(1, 7, 14, 2),
    px(5, 5, 6, 6),
  ],
  'light-trail': [
    px(2, 12, 2, 2),
    px(4, 10, 3, 2),
    px(6, 7, 3, 3),
    px(9, 4, 3, 3),
    px(11, 2, 3, 3),
  ],
  'neon-pen': [
    px(10, 2, 4, 2),
    px(8, 4, 4, 2),
    px(6, 6, 4, 2),
    px(4, 8, 4, 2),
    px(2, 10, 4, 2),
    px(2, 12, 2, 2),
    px(3, 3, 2, 1),
    px(11, 11, 2, 1),
  ],
  'gradient-linear': [
    px(2, 2, 12, 1),
    px(2, 13, 12, 1),
    px(2, 3, 1, 10),
    px(13, 3, 1, 10),
    px(3, 3, 3, 10),
    px(7, 3, 1, 2),
    px(7, 7, 1, 2),
    px(7, 11, 1, 2),
    px(9, 4, 1, 2),
    px(9, 8, 1, 2),
    px(11, 6, 1, 2),
    px(11, 10, 1, 2),
  ],
  'gradient-radial': [
    px(6, 6, 4, 4),
    px(5, 4, 6, 1),
    px(5, 11, 6, 1),
    px(4, 5, 1, 6),
    px(11, 5, 1, 6),
    px(5, 2, 2, 1),
    px(9, 2, 2, 1),
    px(5, 13, 2, 1),
    px(9, 13, 2, 1),
    px(2, 5, 1, 2),
    px(2, 9, 1, 2),
    px(13, 5, 1, 2),
    px(13, 9, 1, 2),
  ],
}

export const ICON_SIZE = 16

export const ICON_NAMES = Object.keys(PIXEL_ICONS) as IconName[]

export function iconRects(name: IconName): readonly { x: number; y: number; width: number; height: number }[] {
  const nodes = PIXEL_ICONS[name] ?? []
  return nodes.flatMap((node) => {
    if (node.type !== 'rect' || node.props === null || typeof node.props !== 'object') return []
    const props = node.props as { x?: number; y?: number; width?: number; height?: number }
    return [{ x: props.x ?? 0, y: props.y ?? 0, width: props.width ?? 0, height: props.height ?? 0 }]
  })
}

export interface IconPackContextValue {
  readonly mode: 'default' | 'custom'
  readonly customIcons: Partial<Record<IconName, string>>
}

const IconPackContext = createContext<IconPackContextValue>({
  mode: 'default',
  customIcons: {},
})

export function IconPackProvider({
  mode,
  customIcons,
  children,
}: {
  readonly mode: 'default' | 'custom'
  readonly customIcons: Partial<Record<IconName, string>>
  readonly children?: ReactNode
}) {
  return (
    <IconPackContext.Provider value={{ mode, customIcons }}>
      {children}
    </IconPackContext.Provider>
  )
}

export function Icon({ name }: { readonly name: IconName }) {
  const { mode, customIcons } = useContext(IconPackContext)
  const customUrl = mode === 'custom' ? customIcons[name] : undefined
  if (typeof customUrl === 'string' && customUrl.length > 0) {
    return (
      <img
        className="icon pixel-icon custom-icon-image"
        src={customUrl}
        data-icon={name}
        data-icon-source="custom"
        alt=""
        aria-hidden="true"
        draggable={false}
      />
    )
  }
  const pixelRects = PIXEL_ICONS[name] ?? []
  return (
    <svg
      className="icon pixel-icon"
      viewBox={`0 0 ${ICON_SIZE} ${ICON_SIZE}`}
      data-icon={name}
      shapeRendering="crispEdges"
      aria-hidden="true"
    >
      <g fill="currentColor" stroke="none">
        {pixelRects}
      </g>
    </svg>
  )
}
