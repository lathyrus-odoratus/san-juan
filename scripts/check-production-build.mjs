import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

// Text that only the development-only code in modules/dev-players contains.
const DEV_ONLY_MARKERS = ['dev-player', '/api/dev/', '.localhost']
const DEPENDENCY_DIRECTORY = 'node_modules'

/**
 * Finds development-only code in a build.
 *
 * @param {string} directory The build output directory.
 * @returns {{ file: string, marker: string }[]} Every marker found, with its file.
 */
export function findDevOnlyCode(directory) {
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const path = join(directory, entry.name)
    if (entry.isDirectory()) {
      return entry.name === DEPENDENCY_DIRECTORY ? [] : findDevOnlyCode(path)
    }
    if (!entry.isFile()) {
      return []
    }
    const content = readFileSync(path, 'utf8')
    return DEV_ONLY_MARKERS.filter(marker => content.includes(marker)).map(marker => ({ file: path, marker }))
  })
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const output = resolve(process.cwd(), '.output')
  if (!existsSync(join(output, 'server/index.mjs'))) {
    console.error('No production build in .output; run `npm run build` first.')
    process.exit(1)
  }

  const found = findDevOnlyCode(output)
  if (found.length > 0) {
    console.error('Development-only code is in the production build:')
    for (const { file, marker } of found) {
      console.error(`  ${file} contains "${marker}"`)
    }
    process.exit(1)
  }
  console.log('No development-only code in the production build.')
}
