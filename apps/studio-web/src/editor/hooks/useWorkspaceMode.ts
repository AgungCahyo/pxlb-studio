import { useEffect, useState } from 'react'

export type WorkspaceLayoutCategory = 'desktop' | 'tablet' | 'mobile'
export type WorkspaceOrientation = 'portrait' | 'landscape'

export interface WorkspaceModeInfo {
  readonly category: WorkspaceLayoutCategory
  readonly isMobileWorkspace: boolean
  readonly isTabletWorkspace: boolean
  readonly orientation: WorkspaceOrientation
  readonly isCoarsePointer: boolean
  readonly viewportWidth: number
  readonly viewportHeight: number
}

export const MOBILE_PORTRAIT_MAX_WIDTH = 640
export const MOBILE_LANDSCAPE_MAX_WIDTH = 960
export const MOBILE_LANDSCAPE_MAX_HEIGHT = 480
export const TABLET_MAX_WIDTH = 960

export function resolveWorkspaceLayoutMode(input: {
  readonly width: number
  readonly height: number
  readonly coarsePointer?: boolean
}): WorkspaceModeInfo {
  const width = Math.max(0, Math.round(input.width))
  const height = Math.max(0, Math.round(input.height))
  const isCoarsePointer = Boolean(input.coarsePointer)
  const orientation: WorkspaceOrientation = width > height ? 'landscape' : 'portrait'

  const isPhonePortrait = width > 0 && width <= MOBILE_PORTRAIT_MAX_WIDTH
  const isPhoneLandscape =
    width > 0 &&
    height > 0 &&
    height <= MOBILE_LANDSCAPE_MAX_HEIGHT &&
    width <= MOBILE_LANDSCAPE_MAX_WIDTH

  let category: WorkspaceLayoutCategory = 'desktop'
  if (isPhonePortrait || isPhoneLandscape) {
    category = 'mobile'
  } else if (width > 0 && width <= TABLET_MAX_WIDTH) {
    category = 'tablet'
  }

  return {
    category,
    isMobileWorkspace: category === 'mobile',
    isTabletWorkspace: category === 'tablet',
    orientation,
    isCoarsePointer,
    viewportWidth: width,
    viewportHeight: height,
  }
}

function readCurrentWorkspaceMode(): WorkspaceModeInfo {
  if (typeof window === 'undefined') {
    return resolveWorkspaceLayoutMode({ width: 1440, height: 900, coarsePointer: false })
  }
  const coarsePointer =
    typeof window.matchMedia === 'function'
      ? window.matchMedia('(pointer: coarse)').matches
      : false
  return resolveWorkspaceLayoutMode({
    width: window.innerWidth,
    height: window.innerHeight,
    coarsePointer,
  })
}

function workspaceModesEqual(a: WorkspaceModeInfo, b: WorkspaceModeInfo): boolean {
  return (
    a.category === b.category &&
    a.orientation === b.orientation &&
    a.isCoarsePointer === b.isCoarsePointer &&
    a.viewportWidth === b.viewportWidth &&
    a.viewportHeight === b.viewportHeight
  )
}

export function useWorkspaceMode(): WorkspaceModeInfo {
  const [mode, setMode] = useState<WorkspaceModeInfo>(() => readCurrentWorkspaceMode())

  useEffect(() => {
    if (typeof window === 'undefined') return
    const sync = () => {
      const next = readCurrentWorkspaceMode()
      setMode((curr) => (workspaceModesEqual(curr, next) ? curr : next))
    }

    sync()
    window.addEventListener('resize', sync)
    window.addEventListener('orientationchange', sync)

    const coarseQuery =
      typeof window.matchMedia === 'function' ? window.matchMedia('(pointer: coarse)') : null
    coarseQuery?.addEventListener?.('change', sync)

    return () => {
      window.removeEventListener('resize', sync)
      window.removeEventListener('orientationchange', sync)
      coarseQuery?.removeEventListener?.('change', sync)
    }
  }, [])

  return mode
}
