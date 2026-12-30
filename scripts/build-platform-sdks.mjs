import { existsSync, readFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'

const deckRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const pins = JSON.parse(readFileSync(new URL('./platform-sdks.json', import.meta.url), 'utf8'))
const pnpm = process.platform === 'win32' ? 'pnpm.cmd' : 'pnpm'

function run(packageRoot, args) {
  const result = spawnSync(pnpm, ['--dir', packageRoot, ...args], {
    cwd: deckRoot,
    stdio: 'inherit',
  })
  if (result.error) throw result.error
  if (result.status !== 0) {
    throw new Error(`Platform SDK command failed (${args.join(' ')}): ${packageRoot}`)
  }
}

for (const [name, sha] of Object.entries(pins)) {
  const root = resolve(deckRoot, '.platform-sdks', name)
  if (readFileSync(resolve(root, '.revision'), 'utf8') !== sha) {
    throw new Error('Stale SDK for ' + name + '. Run node scripts/prepare-platform-sdks.mjs')
  }
  const packageRoot = resolve(root, 'clients', 'typescript')
  const packageFile = resolve(packageRoot, 'package.json')
  if (!existsSync(packageFile)) throw new Error(`Missing platform SDK package: ${packageFile}`)
  const packageJson = JSON.parse(readFileSync(packageFile, 'utf8'))
  if (packageJson.name !== '@luminyra/' + name) {
    throw new Error(`Unexpected platform SDK package name in ${packageFile}`)
  }

  // Generated clients are checked in as source. A stale generated file should
  // fail the build instead of being silently rewritten in a CI checkout.
  if (packageJson.scripts?.['check:generated']) {
    run(packageRoot, ['run', 'check:generated'])
  }
  run(packageRoot, ['run', 'build'])
}

console.log(`Built ${Object.keys(pins).length} platform TypeScript SDKs.`)
