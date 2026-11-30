import type { PixelColorMode } from '@pxlb/document'
import { CANVAS_MAX_EDGE_CEILING, CANVAS_MIN_EDGE, canvasLimitMessage } from './canvasLimits'

const NEW_FILE_PATH = '/new-file'
const PIXQUARE_HOST = 'app.pixquare.art'
const DEFAULT_EDGE = 32
const NAME_LIMIT = 80

export interface NewFileDeepLink {
  readonly name: string
  readonly colorMode: PixelColorMode
  readonly width: number
  readonly height: number
  readonly lospecSlug: string | null
}

export type NewFileDeepLinkParse =
  | { readonly kind: 'absent' }
  | { readonly kind: 'ready'; readonly link: NewFileDeepLink }
  | { readonly kind: 'invalid'; readonly message: string }

/**
 * `pixquare://app.pixquare.art/new-file` and `http(s)://<host>/new-file`.
 * Every query parameter is optional. colorDepth 0 is RGBA and 1 is indexed.
 */
export function parseNewFileDeepLink(href: string): NewFileDeepLinkParse {
  let url: URL
  try {
    url = new URL(href)
  } catch {
    return { kind: 'absent' }
  }
  const path = url.pathname.replace(/\/+$/, '') || '/'
  const protocol = url.protocol.toLowerCase()
  const pixquare = protocol === 'pixquare:' && url.hostname.toLowerCase() === PIXQUARE_HOST
  const web = protocol === 'http:' || protocol === 'https:'
  if (path !== NEW_FILE_PATH || (!pixquare && !web)) return { kind: 'absent' }

  const colorMode = readColorDepth(url.searchParams.get('colorDepth'))
  if (colorMode === 'invalid') {
    return { kind: 'invalid', message: 'colorDepth must be 0 (RGBA) or 1 (indexed)' }
  }
  const width = readEdge(url.searchParams.get('width'))
  if (width.kind === 'invalid') return { kind: 'invalid', message: width.message }
  const height = readEdge(url.searchParams.get('height'))
  if (height.kind === 'invalid') return { kind: 'invalid', message: height.message }
  const slug = readSlug(url.searchParams.get('lospecSlug'))
  if (slug === 'invalid') return { kind: 'invalid', message: 'lospecSlug must be a palette slug' }

  return {
    kind: 'ready',
    link: {
      name: readName(url.searchParams.get('name')),
      colorMode: colorMode ?? 'indexed8',
      width: width.kind === 'value' ? width.value : DEFAULT_EDGE,
      height: height.kind === 'value' ? height.value : DEFAULT_EDGE,
      lospecSlug: slug,
    },
  }
}

function readName(raw: string | null): string {
  const cleaned = (raw ?? '').replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim()
  return cleaned.slice(0, NAME_LIMIT) || 'Untitled'
}

function readColorDepth(raw: string | null): PixelColorMode | null | 'invalid' {
  const value = raw?.trim() ?? ''
  if (value === '') return null
  if (value === '0') return 'rgba8'
  if (value === '1') return 'indexed8'
  return 'invalid'
}

function readEdge(raw: string | null): { kind: 'omit' } | { kind: 'value'; value: number } | { kind: 'invalid'; message: string } {
  const value = raw?.trim() ?? ''
  if (value === '') return { kind: 'omit' }
  if (!/^\d+$/.test(value)) {
    return { kind: 'invalid', message: 'Width and height must be whole numbers of pixels' }
  }
  const edge = Number(value)
  if (edge < CANVAS_MIN_EDGE || edge > CANVAS_MAX_EDGE_CEILING) {
    return { kind: 'invalid', message: canvasLimitMessage(CANVAS_MAX_EDGE_CEILING) }
  }
  return { kind: 'value', value: edge }
}

function readSlug(raw: string | null): string | null | 'invalid' {
  const value = raw?.trim() ?? ''
  if (value === '') return null
  const slug = value
    .toLowerCase()
    .replace(/^https?:\/\/lospec\.com\/palette-list\//, '')
    .replace(/\.json$/, '')
    .replace(/[^a-z0-9-]+/g, '-')
    .replace(/^-+|-+$/g, '')
  return slug === '' ? 'invalid' : slug
}
