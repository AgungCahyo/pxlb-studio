import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join, relative } from 'node:path'

const ROOT = process.cwd()

function walkTsFiles(dir) {
  const out = []
  for (const entry of readdirSync(dir)) {
    if (entry === 'node_modules' || entry === 'dist' || entry === '.git') continue
    const full = join(dir, entry)
    const st = statSync(full)
    if (st.isDirectory()) {
      out.push(...walkTsFiles(full))
    } else if (/\.(ts|tsx|mts|cts)$/.test(entry)) {
      out.push(full)
    }
  }
  return out
}

const errors = []

// 1. @pxlb/document must not import engine, studio-web, react, firebase, three, or browser globals
for (const file of walkTsFiles(join(ROOT, 'packages/document/src'))) {
  const rel = relative(ROOT, file)
  const text = readFileSync(file, 'utf8')
  if (/from\s+['"](@pxlb\/engine|@pxlb\/studio-web|react|react-dom|firebase|three)/.test(text)) {
    errors.push(`${rel}: forbidden package import in @pxlb/document`)
  }
  if (!rel.endsWith('.test.ts') && /\b(window|document|localStorage|sessionStorage|indexedDB)\b/.test(text.replace(/\/\/.*$/gm, ''))) {
    // Allow identifier names in comments/types only if not global access; check actual global property access
    if (/\b(window|localStorage|sessionStorage|indexedDB)\s*\./.test(text)) {
      errors.push(`${rel}: forbidden browser global access in @pxlb/document`)
    }
  }
}

// 2. @pxlb/engine must not import studio-web, react, firebase, three, or browser globals
for (const file of walkTsFiles(join(ROOT, 'packages/engine/src'))) {
  const rel = relative(ROOT, file)
  const text = readFileSync(file, 'utf8')
  if (/from\s+['"](@pxlb\/studio-web|react|react-dom|firebase|three)/.test(text)) {
    errors.push(`${rel}: forbidden package import in @pxlb/engine`)
  }
  if (!rel.endsWith('.test.ts') && /\b(window|localStorage|sessionStorage|indexedDB)\s*\./.test(text)) {
    errors.push(`${rel}: forbidden browser global access in @pxlb/engine`)
  }
}

// 2b. @pxlb/volumetric must not import studio-web, react, firebase, three, or browser globals
for (const file of walkTsFiles(join(ROOT, 'packages/volumetric/src'))) {
  const rel = relative(ROOT, file)
  const text = readFileSync(file, 'utf8')
  if (/from\s+['"](@pxlb\/studio-web|react|react-dom|firebase|three)/.test(text)) {
    errors.push(`${rel}: forbidden package import in @pxlb/volumetric`)
  }
  if (!rel.endsWith('.test.ts') && /\b(window|localStorage|sessionStorage|indexedDB)\s*\./.test(text)) {
    errors.push(`${rel}: forbidden browser global access in @pxlb/volumetric`)
  }
}

// 3. apps/studio-web/src must not import from unreferenced root trees
for (const file of walkTsFiles(join(ROOT, 'apps/studio-web/src'))) {
  const rel = relative(ROOT, file)
  const text = readFileSync(file, 'utf8')
  if (/from\s+['"][^'"]*(pixquare-reference|\/app\/|\/public\/assets)/.test(text)) {
    errors.push(`${rel}: forbidden import from unreferenced root tree`)
  }
}

if (errors.length > 0) {
  console.error('Boundary check failed:\n' + errors.map((e) => `  - ${e}`).join('\n'))
  process.exit(1)
}

console.log('Boundary check passed.')
