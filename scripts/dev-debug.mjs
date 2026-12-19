// 快速调试入口：独立调试数据目录 + 开发模式 DevTools（不导入任何样例数据）
// 用法：
//   npm run dev:debug           使用 .debug/data 作为用户数据目录
//   npm run dev:debug -- --reset 先清空调试数据再启动
import { spawn } from 'node:child_process'
import { mkdirSync, rmSync } from 'node:fs'
import { join } from 'node:path'

const root = process.cwd()
const debugRoot = join(root, '.debug')
const dataDir = join(debugRoot, 'data')

// --reset：删除上一次调试产生的数据库与缓存，便于从空库存重新验证
if (process.argv.includes('--reset')) {
  rmSync(debugRoot, { recursive: true, force: true })
  console.log('[dev:debug] 已清空调试数据')
}
mkdirSync(dataDir, { recursive: true })

console.log(`[dev:debug] 调试数据目录：${dataDir}`)
console.log('[dev:debug] 调试库从空库存开始；DevTools 自动打开，F12 可切换')

// 直接用当前 Node 运行 electron-vite 的 CLI，避免 Windows 下 spawn .cmd 需要 shell 的告警
const cli = join(root, 'node_modules', 'electron-vite', 'bin', 'electron-vite.js')
const child = spawn(process.execPath, [cli, 'dev'], {
  cwd: root,
  stdio: 'inherit',
  env: {
    ...process.env,
    ELEC_INVENTORY_USER_DATA: dataDir,
    ELEC_INVENTORY_DEVTOOLS: '1'
  }
})

child.on('exit', (code, signal) => {
  if (signal) {
    console.log(`[dev:debug] 开发进程被信号 ${signal} 终止`)
    process.exit(0)
  }
  process.exit(code ?? 0)
})
