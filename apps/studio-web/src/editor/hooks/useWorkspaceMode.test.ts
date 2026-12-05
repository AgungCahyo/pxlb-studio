import { describe, expect, it } from 'vitest'
import { resolveWorkspaceLayoutMode } from './useWorkspaceMode'

describe('useWorkspaceMode / resolveWorkspaceLayoutMode', () => {
  it('classifies standard desktop viewports as desktop', () => {
    const mode1440 = resolveWorkspaceLayoutMode({ width: 1440, height: 900 })
    expect(mode1440.category).toBe('desktop')
    expect(mode1440.isMobileWorkspace).toBe(false)
    expect(mode1440.orientation).toBe('landscape')

    const mode1024 = resolveWorkspaceLayoutMode({ width: 1024, height: 768 })
    expect(mode1024.category).toBe('desktop')
    expect(mode1024.isMobileWorkspace).toBe(false)
  })

  it('classifies tablet portrait viewports as tablet multi-panel layout', () => {
    const mode768 = resolveWorkspaceLayoutMode({ width: 768, height: 1024, coarsePointer: true })
    expect(mode768.category).toBe('tablet')
    expect(mode768.isTabletWorkspace).toBe(true)
    expect(mode768.isMobileWorkspace).toBe(false)
    expect(mode768.orientation).toBe('portrait')
  })

  it('classifies portrait phones and landscape phones as canvas-first mobile workspace', () => {
    for (const vp of [
      { width: 320, height: 568 },
      { width: 375, height: 667 },
      { width: 390, height: 844 },
      { width: 430, height: 932 },
      { width: 568, height: 320 },
      { width: 667, height: 375 },
      { width: 844, height: 390 },
      { width: 932, height: 430 },
    ]) {
      const mode = resolveWorkspaceLayoutMode({ ...vp, coarsePointer: true })
      expect(mode.category, `${vp.width}x${vp.height}`).toBe('mobile')
      expect(mode.isMobileWorkspace, `${vp.width}x${vp.height}`).toBe(true)
    }
  })

  it('detects orientation transitions accurately across portrait and landscape', () => {
    const portrait = resolveWorkspaceLayoutMode({ width: 390, height: 844 })
    const landscape = resolveWorkspaceLayoutMode({ width: 844, height: 390 })
    expect(portrait.orientation).toBe('portrait')
    expect(landscape.orientation).toBe('landscape')
    expect(portrait.isMobileWorkspace).toBe(true)
    expect(landscape.isMobileWorkspace).toBe(true)
  })
})
