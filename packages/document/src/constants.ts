export const PROJECT_FORMAT_VERSION = 1 as const
export const PIXEL_VERSION_INDEXED8 = 1 as const
export const PIXEL_VERSION_RGBA8 = 2 as const
export const DEFAULT_ENGINE_VERSION = '0.1.0'

export const MAX_PALETTE_COLORS = 256
export const MAX_LAYER_GROUP_DEPTH = 16
export const MIN_CANVAS_SIZE = 8
/** Absolute ceiling. The studio applies a lower RAM-tier edge on top of this. */
export const MAX_CANVAS_SIZE = 3000
export const MAX_CANVAS_AREA = 3000 * 3000
export const MAX_CUSTOM_DATA_ENTRIES = 32
