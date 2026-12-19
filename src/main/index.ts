import { app, BrowserWindow, shell } from 'electron'
import { mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { initDatabase } from './db'
import { registerIpcHandlers } from './ipc'
import { initAutoUpdate } from './update'
import { CHANNELS } from '../shared/channels'

// 调试入口：允许用环境变量把用户数据目录指向独立位置（npm run dev:debug 会自动设置），
// 这样调试时的增删改不会污染正式库存数据库。必须在 app ready 之前设置。
const customUserData = process.env.ELEC_INVENTORY_USER_DATA
if (customUserData) {
  mkdirSync(customUserData, { recursive: true })
  app.setPath('userData', customUserData)
}

let mainWindow: BrowserWindow | null = null

function createWindow(): void {
  mainWindow = new BrowserWindow({
    width: 1360,
    height: 860,
    minWidth: 1080,
    minHeight: 700,
    // 自绘标题栏：无系统边框，窗口控制走 IPC
    frame: false,
    show: false,
    backgroundColor: '#0b0d10',
    // macOS 上需要为交通灯按钮留出内凹区域（Windows 下不生效，仅保留分支）
    ...(process.platform === 'darwin' ? { titleBarStyle: 'hiddenInset' as const } : {}),
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false
    }
  })

  // 等渲染层首帧就绪再显示，避免白屏闪烁
  mainWindow.on('ready-to-show', () => {
    mainWindow?.show()
  })

  // 开发模式：F12 / Ctrl+Shift+I 可切换 DevTools；
  // npm run dev:debug 会再通过 ELEC_INVENTORY_DEVTOOLS=1 让启动时自动打开
  if (!app.isPackaged) {
    if (process.env.ELEC_INVENTORY_DEVTOOLS === '1') {
      mainWindow.webContents.openDevTools({ mode: 'detach' })
    }
    mainWindow.webContents.on('before-input-event', (event, input) => {
      if (input.type !== 'keyDown') return
      const isToggle =
        input.key === 'F12' || (input.control && input.shift && input.key.toLowerCase() === 'i')
      if (!isToggle || !mainWindow) return
      event.preventDefault()
      if (mainWindow.webContents.isDevToolsOpened()) {
        mainWindow.webContents.closeDevTools()
      } else {
        mainWindow.webContents.openDevTools({ mode: 'detach' })
      }
    })
  }

  // 最大化状态变化时通知渲染层，供标题栏按钮切换图标
  mainWindow.on('maximize', () => {
    mainWindow?.webContents.send(CHANNELS.WIN_MAXIMIZED_CHANGED, true)
  })
  mainWindow.on('unmaximize', () => {
    mainWindow?.webContents.send(CHANNELS.WIN_MAXIMIZED_CHANGED, false)
  })

  mainWindow.on('closed', () => {
    mainWindow = null
  })

  // 外部链接交给系统浏览器，避免在应用内开新窗口
  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    void shell.openExternal(url)
    return { action: 'deny' }
  })

  // 开发环境加载 dev server，生产环境加载打包后的 HTML
  const devServerUrl = process.env['ELECTRON_RENDERER_URL']
  if (devServerUrl) {
    void mainWindow.loadURL(devServerUrl)
  } else {
    void mainWindow.loadFile(join(__dirname, '../renderer/index.html'))
  }
}

app.whenReady().then(() => {
  // 数据库必须在使用 IPC 之前就绪
  initDatabase()
  registerIpcHandlers()
  initAutoUpdate()
  createWindow()

  app.on('activate', () => {
    // macOS：点击 Dock 图标且无窗口时重新创建
    if (BrowserWindow.getAllWindows().length === 0) createWindow()
  })
})

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit()
})
