import { resolve } from 'node:path'
import { defineConfig, externalizeDepsPlugin } from 'electron-vite'
import react from '@vitejs/plugin-react'

// 工程根目录（所有相对路径都基于此解析）
const root = __dirname

export default defineConfig({
  // 主进程：不打包 node_modules 依赖，保留原生模块（better-sqlite3）的 external 语义
  main: {
    plugins: [externalizeDepsPlugin()],
    resolve: {
      alias: {
        '@shared': resolve(root, 'src/shared')
      }
    }
  },
  // 预加载脚本：同样 external 化依赖，避免把 electron 打进去
  preload: {
    plugins: [externalizeDepsPlugin()],
    resolve: {
      alias: {
        '@shared': resolve(root, 'src/shared')
      }
    }
  },
  // 渲染进程：React + Tailwind，root 指向 src/renderer
  renderer: {
    root: resolve(root, 'src/renderer'),
    resolve: {
      alias: {
        '@shared': resolve(root, 'src/shared'),
        '@renderer': resolve(root, 'src/renderer/src')
      }
    },
    plugins: [react()],
    build: {
      rollupOptions: {
        input: resolve(root, 'src/renderer/index.html')
      }
    }
  }
})
