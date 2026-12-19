// 设置页文案（zh-CN）：与 en-US/settings.ts 的键一一对应
// 主题 / 语言 / 价格显示的标签沿用 common 命名空间中已有的 theme.*、language.*、showPrice.*
export default {
  title: '设置',
  subtitle: '外观、语言与本地数据都在这里调整，改动会立即生效。',

  'appearance.title': '外观',

  'showPrice.hint': '关闭后库存与导入预览中的价格列将隐藏',

  'data.title': '数据',
  'data.dbPath': '数据库路径',
  'data.dbSize': '数据库大小',
  'data.openFolder': '打开数据文件夹',
  'data.copy': '复制',
  'data.copySuccess': '路径已复制到剪贴板',
  'data.copyFailure': '复制失败，请手动选中路径复制',
  'data.openFolderFailed': '打开数据文件夹失败',
  'data.loadFailed': '未能读取应用信息',
  'data.note': '数据仅保存在本机，建议定期备份该文件。',

  'update.title': '应用更新',
  'update.current': '当前版本',
  'update.check': '检查更新',
  'update.download': '下载更新',
  'update.install': '重启并安装',
  'update.state.idle': '尚未检查更新',
  'update.state.checking': '正在检查更新…',
  'update.state.available': '发现新版本',
  'update.state.not-available': '已是最新版本',
  'update.state.downloading': '正在下载更新',
  'update.state.downloaded': '更新已下载，重启后安装',
  'update.state.error': '更新失败',
  'update.hint': '自动检查仅在安装版生效；更新包发布在 GitHub Releases。',

  'about.title': '关于',
  'about.version': '版本',
  'about.platform': '平台',
  'about.license': '许可证',
  'about.author': '作者',
  'about.tagline': '本地离线的电子元器件库存与 BOM 核对工具',
  'about.github': 'GitHub 仓库',

  'error.save': '设置保存失败，请稍后重试'
} as Record<string, string>
