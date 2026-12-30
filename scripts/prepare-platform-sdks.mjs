import { execFileSync } from 'node:child_process'
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, renameSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import { setTimeout as delay } from 'node:timers/promises'
import { fileURLToPath } from 'node:url'

const deckRoot = fileURLToPath(new URL('../', import.meta.url))
const targetRoot = join(deckRoot, '.platform-sdks')
const packageJson = JSON.parse(readFileSync(join(deckRoot, 'package.json'), 'utf8'))
const services = Object.keys(packageJson.dependencies ?? {})
  .filter(name => name.startsWith('@luminyra/') && name !== '@luminyra/console')
  .map(name => name.slice('@luminyra/'.length))
  .sort()

mkdirSync(targetRoot, { recursive: true })

for (const name of services) {
  if (!/^[a-z]+$/.test(name)) throw new Error('Invalid platform SDK name: ' + name)
  const stage = mkdtempSync(join(targetRoot, '.stage-'))
  try {
    const archive = await download(name)
    const source = join(stage, 'source')
    mkdirSync(source)
    execFileSync('tar', ['-xzf', '-', '--strip-components=1', '-C', source], { input: archive })

    const sdkPath = findSdk(source)
    const manifest = JSON.parse(readFileSync(join(source, sdkPath, 'package.json'), 'utf8'))
    if (manifest.name !== '@luminyra/' + name) {
      throw new Error(`Unexpected SDK package for ${name}: ${manifest.name}`)
    }

    const next = join(stage, 'next')
    const sdkRoot = join(next, 'sdk')
    const contractRoot = join(sdkRoot, 'contract')
    mkdirSync(contractRoot, { recursive: true })
    cpSync(join(source, sdkPath), join(sdkRoot, 'typescript'), { recursive: true })

    // Keep the downloaded SDK workspace aligned with the service layout.
    // Contracts are service-owned inputs beside the language packages.
    copyFirstExisting(source, ['sdk/contract/rpc.json'], join(contractRoot, 'rpc.json'))
    copyFirstExisting(source, ['sdk/contract/openapi.json'], join(contractRoot, 'openapi.json'))
    copyDirectoryFirstExisting(source, ['sdk/api/proto', 'api/proto'], join(next, 'api/proto'))

    const target = join(targetRoot, name)
    if (existsSync(target)) renameSync(target, join(stage, 'previous'))
    renameSync(next, target)
    console.log(`Prepared @luminyra/${name} from ${sdkPath} on main`)
  } finally {
    rmSync(stage, { recursive: true, force: true })
  }
}

function copyFirstExisting(source, candidates, destination) {
  const candidate = candidates.find(path => existsSync(join(source, path)))
  if (!candidate) return
  cpSync(join(source, candidate), destination)
}

function copyDirectoryFirstExisting(source, candidates, destination) {
  const candidate = candidates.find(path => existsSync(join(source, path)))
  if (!candidate) return
  cpSync(join(source, candidate), destination, { recursive: true })
}

function findSdk(source) {
  for (const candidate of ['sdk/typescript']) {
    if (existsSync(join(source, candidate, 'package.json'))) return candidate
  }
  throw new Error('Remote service has no sdk/typescript package')
}

async function download(name) {
  const url = `https://codeload.github.com/luminyra/${name}/tar.gz/refs/heads/main`
  for (let attempt = 1; ; attempt += 1) {
    try {
      const response = await fetch(url, { signal: AbortSignal.timeout(120_000) })
      if (response.ok) return Buffer.from(await response.arrayBuffer())
      await response.body?.cancel()
      throw new Error('HTTP ' + response.status)
    } catch (cause) {
      if (attempt === 3) throw new Error(`Failed to download ${name} SDK from ${url}`, { cause })
      await delay(1000 * attempt)
    }
  }
}
