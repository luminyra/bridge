import { existsSync, readFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'

const deckRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const packageJson = JSON.parse(readFileSync(resolve(deckRoot, 'package.json'), 'utf8'))
const services = Object.keys(packageJson.dependencies ?? {})
  .filter(name => name.startsWith('@luminyra/') && name !== '@luminyra/console')
  .map(name => name.slice('@luminyra/'.length))
  .sort()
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

for (const name of services) {
  const root = resolve(deckRoot, '.platform-sdks', name)
  const packageRoot = resolve(root, 'sdk', 'typescript')
  const packageFile = resolve(packageRoot, 'package.json')
  if (!existsSync(packageFile)) throw new Error(`Missing downloaded platform SDK package: ${packageFile}. Run node scripts/prepare-platform-sdks.mjs`)
  const packageJson = JSON.parse(readFileSync(packageFile, 'utf8'))
  if (packageJson.name !== '@luminyra/' + name) {
    throw new Error(`Unexpected platform SDK package name in ${packageFile}`)
  }

  // Generated clients are checked in as source. A stale generated file should
  // fail the build instead of being silently rewritten in a CI checkout.
  const checkScript = packageJson.scripts?.['check:clients'] ?? packageJson.scripts?.['check:generated']
  if (checkScript) run(packageRoot, ['run', checkScript === packageJson.scripts['check:clients'] ? 'check:clients' : 'check:generated'])
  run(packageRoot, ['run', 'build'])
}

console.log(`Built ${services.length} platform TypeScript SDKs downloaded from service main branches.`)
