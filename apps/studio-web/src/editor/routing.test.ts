import { describe, expect, it } from 'vitest'
import {
  editorPathForProject,
  isPublicLegalRoute,
  normalizePathname,
  readEditorProjectId,
  resolveStudioRoute,
} from './routing'

describe('studio production SPA routing', () => {
  it('resolves all core workspace and public legal routes without ambiguity', () => {
    expect(resolveStudioRoute('/')).toBe('landing')
    expect(resolveStudioRoute('/dashboard')).toBe('dashboard')
    expect(resolveStudioRoute('/projects/')).toBe('dashboard')
    expect(resolveStudioRoute('/new')).toBe('new-project')
    expect(resolveStudioRoute('/editor')).toBe('editor')
    expect(resolveStudioRoute('/new-file')).toBe('editor')
    expect(resolveStudioRoute('/about')).toBe('about')
    expect(resolveStudioRoute('/privacy')).toBe('privacy')
    expect(resolveStudioRoute('/terms')).toBe('terms')
    expect(resolveStudioRoute('/cookies')).toBe('cookies')
    expect(resolveStudioRoute('/community-guidelines')).toBe('community-guidelines')
    expect(resolveStudioRoute('/copyright')).toBe('copyright')
    expect(resolveStudioRoute('/data-deletion')).toBe('data-deletion')
    expect(resolveStudioRoute('/contact')).toBe('contact')
    expect(resolveStudioRoute('/unknown-path')).toBe('landing')
  })

  it('distinguishes public legal pages from authenticated/workspace pages', () => {
    expect(isPublicLegalRoute('privacy')).toBe(true)
    expect(isPublicLegalRoute('data-deletion')).toBe(true)
    expect(isPublicLegalRoute('landing')).toBe(false)
    expect(isPublicLegalRoute('dashboard')).toBe(false)
    expect(isPublicLegalRoute('editor')).toBe(false)
  })

  it('extracts and encodes ?project=<id> cleanly', () => {
    expect(readEditorProjectId('?project=proj-123')).toBe('proj-123')
    expect(readEditorProjectId('?project=')).toBeNull()
    expect(readEditorProjectId('')).toBeNull()
    expect(editorPathForProject('sprite 1')).toBe('/editor?project=sprite%201')
    expect(editorPathForProject('sprite 1', '#panel=1')).toBe('/editor?project=sprite%201#panel=1')
    expect(editorPathForProject(null, 'panel=1')).toBe('/editor#panel=1')
    expect(editorPathForProject(null)).toBe('/editor')
    expect(normalizePathname('privacy/')).toBe('/privacy')
  })
})
