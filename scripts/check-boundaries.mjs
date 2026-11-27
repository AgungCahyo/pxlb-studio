#!/usr/bin/env node
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs'
import { join, relative, resolve } from 'node:path'

const root = resolve(process.argv[2] ?? process.env.PXLB_ROOT ?? process.cwd())
const packagesDir = join(root, 'packages')

const STRICT_CORE = new Set([
  'document',
  'engine',
  'history',
  'tools',
  'input',
  'animation',
  'formats',
])
const STORAGE = new Set(['storage'])
const ALL_CORE = new Set([...STRICT_CORE, ...STORAGE])
const UI_AND_HOST = new Set(['studio-ui', 'integrations'])

const SOURCE_EXTENSIONS = new Set(['.ts', '.tsx', '.js', '.jsx', '.mjs', '.cjs'])
const SKIP_DIRS = new Set(['node_modules', 'dist', 'coverage', '.git', '.vitest'])

const BROWSER_GLOBALS = [
  { pattern: /\bwindow\b/, reason: 'Browser global window di core' },
  { pattern: /\bdocument\b/, reason: 'Browser global document di core' },
  { pattern: /\bImageData\b/, reason: 'Browser global ImageData di core' },
  { pattern: /\bHTMLCanvasElement\b/, reason: 'Browser global HTMLCanvasElement di core' },
  { pattern: /\bOffscreenCanvas\b/, reason: 'Browser global OffscreenCanvas di core' },
  { pattern: /\bCanvasRenderingContext2D\b/, reason: 'Browser global CanvasRenderingContext2D di core' },
  { pattern: /\blocalStorage\b/, reason: 'Browser storage global di core' },
  { pattern: /\bsessionStorage\b/, reason: 'Browser storage global di core' },
  { pattern: /\bnavigator\b/, reason: 'Browser global navigator di core' },
]

const FORBIDDEN_MODULES = [
  { pattern: /^react(?:\/.*)?$/, reason: 'React import di core' },
  { pattern: /^react-dom(?:\/.*)?$/, reason: 'React DOM import di core' },
  { pattern: /^@types\/react(?:-dom)?$/, reason: 'React type dependency di core' },
  { pattern: /^next(?:\/.*)?$/, reason: 'Next.js import di core' },
  { pattern: /^supabase$/, reason: 'Supabase import di core' },
  { pattern: /^@supabase\//, reason: 'Supabase import di core' },
  { pattern: /^googleapis(?:\/.*)?$/, reason: 'Google SDK import di core' },
  { pattern: /^@googleapis\//, reason: 'Google SDK import di core' },
  { pattern: /^google-auth-library$/, reason: 'OAuth library import di core' },
  { pattern: /^@\/lib\/site(?:\/.*)?$/, reason: 'Import @/lib/site dari app existing di core' },
  { pattern: /^@\/app\//, reason: 'Import app existing di core' },
  { pattern: /^@\/components\//, reason: 'Import komponen existing di core' },
]

function walk(dir, files = []) {
  if (!existsSync(dir)) return files
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (SKIP_DIRS.has(entry.name)) continue
    const full = join(dir, entry.name)
    if (entry.isDirectory()) walk(full, files)
    else if (entry.isFile() && SOURCE_EXTENSIONS.has(entry.name.slice(entry.name.lastIndexOf('.')))) {
      files.push(full)
    }
  }
  return files
}

function extractSpecifiers(source) {
  const found = new Set()
  const fromImport = /\b(?:from|import)\s*(?:\(\s*)?['"]([^'"]+)['"]/g
  const requireCall = /\brequire\s*\(\s*['"]([^'"]+)['"]\s*\)/g
  for (const pattern of [fromImport, requireCall]) {
    let match = pattern.exec(source)
    while (match) {
      if (match[1]) found.add(match[1])
      match = pattern.exec(source)
    }
  }
  return found
}

function stripCommentsAndStrings(source) {
  return source
    .replace(/\/\*[\s\S]*?\*\//g, ' ')
    .replace(/(^|[^:])\/\/[^\n]*/g, '$1 ')
    .replace(/'(?:\\.|[^'\\])*'/g, "''")
    .replace(/"(?:\\.|[^"\\])*"/g, '""')
    .replace(/`(?:\\.|[^`\\])*`/g, '``')
}

function forbiddenModuleReason(specifier) {
  const value = specifier.replace(/\\/g, '/')
  for (const item of FORBIDDEN_MODULES) {
    if (item.pattern.test(value)) return item.reason
  }
  if (value.startsWith('.') && /(?:^|\/)(?:app|components)\//.test(value)) {
    return 'Import relatif ke app/component existing dari core'
  }
  return null
}

function forbiddenLayerReason(specifier, pkg) {
  const value = specifier.replace(/\\/g, '/')
  const blocked = new Set(UI_AND_HOST)
  if (STRICT_CORE.has(pkg)) blocked.add('storage')

  for (const name of blocked) {
    const scoped = `@pxlb/${name}`
    const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
    const relativeImport = new RegExp(`(?:^|/)${escaped}(?:/|$)`)
    if (
      value === scoped ||
      value.startsWith(`${scoped}/`) ||
      (value.startsWith('.') && relativeImport.test(value))
    ) {
      return `Core dilarang mengimpor layer ${name}`
    }
  }
  return null
}

function forbiddenDependency(name) {
  return forbiddenModuleReason(name) ?? null
}

function corePackages() {
  if (!existsSync(packagesDir)) return []
  return readdirSync(packagesDir, { withFileTypes: true })
    .filter((entry) => entry.isDirectory() && ALL_CORE.has(entry.name))
    .map((entry) => entry.name)
    .sort()
}

const violations = []
let scannedFiles = 0

for (const pkg of corePackages()) {
  const manifestPath = join(packagesDir, pkg, 'package.json')
  if (existsSync(manifestPath)) {
    let manifest
    try {
      manifest = JSON.parse(readFileSync(manifestPath, 'utf8'))
    } catch {
      violations.push(`${pkg}/package.json: manifest tidak valid`)
      manifest = null
    }
    if (manifest) {
      const deps = {
        ...(manifest.dependencies ?? {}),
        ...(manifest.devDependencies ?? {}),
        ...(manifest.peerDependencies ?? {}),
      }
      for (const name of Object.keys(deps)) {
        const reason = forbiddenDependency(name)
        if (reason) violations.push(`${pkg}/package.json: ${reason} (${name})`)
      }
    }
  }

  for (const file of walk(join(packagesDir, pkg, 'src'))) {
    scannedFiles += 1
    const rel = relative(root, file).replace(/\\/g, '/')
    const source = readFileSync(file, 'utf8')
    for (const specifier of extractSpecifiers(source)) {
      const moduleReason = forbiddenModuleReason(specifier)
      if (moduleReason) {
        violations.push(`${rel}: ${moduleReason} ("${specifier}")`)
        continue
      }
      const layerReason = forbiddenLayerReason(specifier, pkg)
      if (layerReason) violations.push(`${rel}: ${layerReason} ("${specifier}")`)
    }

    const code = stripCommentsAndStrings(source)
    for (const browser of BROWSER_GLOBALS) {
      const match = code.match(browser.pattern)
      if (match) violations.push(`${rel}: ${browser.reason} (${match[0]})`)
    }
  }
}

if (violations.length > 0) {
  console.error('Boundary guard FAILED:')
  for (const violation of violations) console.error(`- ${violation}`)
  process.exit(1)
}

console.log(
  `Boundary guard OK: ${corePackages().length} core package(s), ${scannedFiles} source file(s) scanned.`,
)
