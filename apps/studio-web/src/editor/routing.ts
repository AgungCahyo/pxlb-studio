export type StudioRouteId =
  | 'landing'
  | 'dashboard'
  | 'new-project'
  | 'editor'
  | 'about'
  | 'privacy'
  | 'terms'
  | 'cookies'
  | 'community-guidelines'
  | 'copyright'
  | 'data-deletion'
  | 'contact'

export type LegalRouteId =
  | 'about'
  | 'privacy'
  | 'terms'
  | 'cookies'
  | 'community-guidelines'
  | 'copyright'
  | 'data-deletion'
  | 'contact'

export const PUBLIC_LEGAL_ROUTES: readonly LegalRouteId[] = [
  'about',
  'privacy',
  'terms',
  'cookies',
  'community-guidelines',
  'copyright',
  'data-deletion',
  'contact',
]

export const ROUTE_EVENT = 'pxlb:navigate'

export function normalizePathname(pathname: string): string {
  if (!pathname) return '/'
  const trimmed = pathname.trim()
  if (trimmed === '' || trimmed === '/') return '/'
  const noTrailing = trimmed.replace(/\/+$/, '')
  return noTrailing.startsWith('/') ? noTrailing : `/${noTrailing}`
}

export function resolveStudioRoute(pathname: string): StudioRouteId {
  const path = normalizePathname(pathname).toLowerCase()
  switch (path) {
    case '/':
      return 'landing'
    case '/dashboard':
    case '/projects':
      return 'dashboard'
    case '/new':
      return 'new-project'
    case '/editor':
    case '/new-file':
      return 'editor'
    case '/about':
      return 'about'
    case '/privacy':
      return 'privacy'
    case '/terms':
      return 'terms'
    case '/cookies':
      return 'cookies'
    case '/community-guidelines':
      return 'community-guidelines'
    case '/copyright':
      return 'copyright'
    case '/data-deletion':
      return 'data-deletion'
    case '/contact':
      return 'contact'
    default:
      return 'landing'
  }
}

export function isPublicLegalRoute(route: StudioRouteId): route is LegalRouteId {
  return (PUBLIC_LEGAL_ROUTES as readonly string[]).includes(route)
}

export function readEditorProjectId(search: string): string | null {
  try {
    const raw = new URLSearchParams(search.startsWith('?') ? search.slice(1) : search).get('project')
    const trimmed = raw?.trim() ?? ''
    return trimmed.length > 0 ? trimmed : null
  } catch {
    return null
  }
}

export function editorPathForProject(projectId?: string | null, hash?: string): string {
  const hashPart = hash ? (hash.startsWith('#') ? hash : `#${hash}`) : ''
  if (!projectId) return `/editor${hashPart}`
  return `/editor?project=${encodeURIComponent(projectId)}${hashPart}`
}

export function navigateTo(path: string, options?: { readonly replace?: boolean }): void {
  if (typeof window === 'undefined') return
  const target = path.startsWith('/') ? path : `/${path}`
  const current = `${window.location.pathname}${window.location.search}${window.location.hash}`
  if (current === target) {
    window.dispatchEvent(new CustomEvent(ROUTE_EVENT))
    return
  }
  if (options?.replace) {
    window.history.replaceState(null, '', target)
  } else {
    window.history.pushState(null, '', target)
  }
  window.dispatchEvent(new CustomEvent(ROUTE_EVENT))
}
