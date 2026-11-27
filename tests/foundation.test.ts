import { execFileSync } from 'node:child_process'
import {
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const guard = join(root, 'scripts', 'check-boundaries.mjs')

function makeWorkspace(files: Record<string, string>): string {
  const temp = mkdtempSync(join(tmpdir(), 'pxlb-boundary-'))
  for (const [path, contents] of Object.entries(files)) {
    const target = join(temp, path)
    mkdirSync(dirname(target), { recursive: true })
    writeFileSync(target, contents, 'utf8')
  }
  return temp
}

function runGuard(workspace: string): { ok: boolean; output: string } {
  try {
    const output = execFileSync(process.execPath, [guard, workspace], {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe'],
    })
    return { ok: true, output }
  } catch (error) {
    const failure = error as { stdout?: string; stderr?: string }
    return { ok: false, output: `${failure.stdout ?? ''}${failure.stderr ?? ''}` }
  }
}

describe('M1.1 workspace foundation', () => {
  it('declares npm workspaces for packages and apps', () => {
    const manifest = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'))
    expect(manifest.private).toBe(true)
    expect(manifest.workspaces).toContain('packages/*')
    expect(manifest.workspaces).toContain('apps/*')
  })

  it('does not install framework, auth, or Google SDK dependencies at the root', () => {
    const manifest = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'))
    const deps = {
      ...(manifest.dependencies ?? {}),
      ...(manifest.devDependencies ?? {}),
    }
    const forbidden = Object.keys(deps).filter((name) =>
      /^(react|react-dom|next|supabase|@supabase\/|googleapis|@googleapis\/|google-auth-library)/.test(
        name,
      ),
    )
    expect(forbidden).toEqual([])
  })

  it('enables strict TypeScript', () => {
    const config = JSON.parse(readFileSync(join(root, 'tsconfig.base.json'), 'utf8'))
    expect(config.compilerOptions.strict).toBe(true)
    expect(config.compilerOptions.noUncheckedIndexedAccess).toBe(true)
    expect(config.compilerOptions.noEmit).toBe(true)
  })

  it('accepts a clean core package', () => {
    const workspace = makeWorkspace({
      'packages/document/package.json': JSON.stringify({ name: '@pxlb/document' }),
      'packages/document/src/index.ts': "export type Id = string\nexport const version = 1\n",
    })
    try {
      const result = runGuard(workspace)
      expect(result.ok).toBe(true)
      expect(result.output).toContain('Boundary guard OK')
    } finally {
      rmSync(workspace, { recursive: true, force: true })
    }
  })

  it('rejects React imports inside a core package', () => {
    const workspace = makeWorkspace({
      'packages/document/package.json': JSON.stringify({ name: '@pxlb/document' }),
      'packages/document/src/bad.ts': "import type { ReactNode } from 'react'\n",
    })
    try {
      const result = runGuard(workspace)
      expect(result.ok).toBe(false)
      expect(result.output).toContain('React import di core')
    } finally {
      rmSync(workspace, { recursive: true, force: true })
    }
  })

  it('rejects storage imports from strict core and Supabase dependencies', () => {
    const workspace = makeWorkspace({
      'packages/engine/package.json': JSON.stringify({
        name: '@pxlb/engine',
        dependencies: { '@supabase/supabase-js': '2.0.0' },
      }),
      'packages/engine/src/bad.ts': "import type { ProjectStorageAdapter } from '@pxlb/storage'\n",
    })
    try {
      const result = runGuard(workspace)
      expect(result.ok).toBe(false)
      expect(result.output).toContain('Supabase import di core')
      expect(result.output).toContain('Core dilarang mengimpor layer storage')
    } finally {
      rmSync(workspace, { recursive: true, force: true })
    }
  })

  it('rejects browser globals in core source', () => {
    const workspace = makeWorkspace({
      'packages/document/package.json': JSON.stringify({ name: '@pxlb/document' }),
      'packages/document/src/browser.ts':
        'const surface = window\nexport const image = new ImageData(1, 1)\n',
    })
    try {
      const result = runGuard(workspace)
      expect(result.ok).toBe(false)
      expect(result.output).toContain('Browser global window di core')
      expect(result.output).toContain('Browser global ImageData di core')
    } finally {
      rmSync(workspace, { recursive: true, force: true })
    }
  })
})
