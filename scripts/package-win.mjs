// Windows 打包入口：把 package.json 的 buildVersion（可含 hotfix 后缀）
// 注入 BUILD_VERSION，供 electron-builder.yml 的 win.artifactName 使用。
import { spawnSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const pkg = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'))
const buildVersion = pkg.buildVersion || pkg.version
const extraArgs = process.argv.slice(2)
// 未显式指定 publish 时只产出安装包，避免 CI 环境触发隐式发布
const publishArgs = extraArgs.some((arg) => arg === '--publish') ? [] : ['--publish', 'never']

console.log(`[package] build version: ${buildVersion}`)

const result = spawnSync(
  'npx',
  ['--no-install', 'electron-builder', '--win', ...publishArgs, ...extraArgs],
  {
    cwd: root,
    stdio: 'inherit',
    shell: process.platform === 'win32',
    env: { ...process.env, BUILD_VERSION: buildVersion }
  }
)

if (result.error) {
  console.error(result.error)
  process.exit(1)
}
process.exit(result.status ?? 1)
