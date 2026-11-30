import { cpSync, existsSync, mkdirSync } from 'node:fs'
import { dirname, join } from 'node:path'

// Vite writes apps/studio-web/dist. Vercel joins outputDirectory onto that
// package directory, so a dashboard value of apps/studio-web/dist looks one
// level too deep. A root package entrypoint looks for <repo>/dist instead.
if (process.env.VERCEL !== '1') process.exit(0)

const dist = join(process.cwd(), 'dist')
if (!existsSync(dist)) {
  console.error('vercel-output: dist was not created')
  process.exit(1)
}

for (const target of [join(process.cwd(), 'apps/studio-web/dist'), join(process.cwd(), '..', '..', 'dist')]) {
  mkdirSync(dirname(target), { recursive: true })
  cpSync(dist, target, { recursive: true })
}
