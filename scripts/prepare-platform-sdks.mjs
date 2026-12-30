import { execFileSync } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { setTimeout as delay } from 'node:timers/promises'
import { fileURLToPath } from 'node:url'

const root = fileURLToPath(new URL('../.platform-sdks/', import.meta.url))
const pins = JSON.parse(readFileSync(new URL('./platform-sdks.json', import.meta.url), 'utf8'))
mkdirSync(root, { recursive: true })

for (const [name, sha] of Object.entries(pins)) {
  if (!/^[a-z]+$/.test(name) || !/^[a-f0-9]{40}$/.test(sha)) throw new Error('Invalid SDK pin for ' + name)
  const target = join(root, name)
  const marker = join(target, '.revision')
  if (existsSync(target)) {
    if (!existsSync(marker)) throw new Error('Unmanaged SDK directory: ' + target)
    if (readFileSync(marker, 'utf8') === sha && existsSync(join(target, 'sdk/typescript/package.json'))) continue
  }
  const stage = mkdtempSync(join(root, '.stage-'))
  try {
    const archive = await download(name, sha)
    const source = join(stage, 'source')
    mkdirSync(source)
    execFileSync('tar', ['-xzf', '-', '--strip-components=1', '-C', source], { input: archive })
    const manifest = JSON.parse(readFileSync(join(source, 'sdk/typescript/package.json'), 'utf8'))
    if (manifest.name !== '@luminyra/' + name) throw new Error('Unexpected SDK package for ' + name)
    const next = join(stage, 'next')
    mkdirSync(join(next, 'sdk'), { recursive: true })
    mkdirSync(join(next, 'clients'), { recursive: true })
    renameSync(join(source, 'sdk/typescript'), join(next, 'sdk/typescript'))
    if (manifest.scripts?.['check:generated']) {
      mkdirSync(join(next, 'api'))
      renameSync(join(source, 'clients/rpc.json'), join(next, 'clients/rpc.json'))
      renameSync(join(source, 'api/proto'), join(next, 'api/proto'))
    }
    writeFileSync(join(next, '.revision'), sha)
    if (existsSync(target)) renameSync(target, join(stage, 'previous'))
    renameSync(next, target)
    console.log('Prepared', manifest.name, sha)
  } finally {
    rmSync(stage, { recursive: true, force: true })
  }
}

async function download(name, sha) {
  for (let attempt = 1; ; attempt++) {
    try {
      const response = await fetch('https://codeload.github.com/luminyra/' + name + '/tar.gz/' + sha, {
        signal: AbortSignal.timeout(120_000),
      })
      if (response.ok) return Buffer.from(await response.arrayBuffer())
      await response.body?.cancel()
      throw new Error('HTTP ' + response.status)
    } catch (cause) {
      if (attempt === 3) throw new Error('Failed to download ' + name + ' SDK', { cause })
      await delay(1000 * attempt)
    }
  }
}
