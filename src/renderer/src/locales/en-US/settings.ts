// 设置页文案（en-US）：与 zh-CN/settings.ts 的键一一对应
// 主题 / 语言 / 价格显示的标签沿用 common 命名空间中已有的 theme.*、language.*、showPrice.*
export default {
  title: 'Settings',
  subtitle: 'Adjust appearance, language and local data here — changes apply instantly.',

  'appearance.title': 'Appearance',

  'showPrice.hint': 'When off, price columns in inventory and import preview are hidden',

  'data.title': 'Data',
  'data.dbPath': 'Database path',
  'data.dbSize': 'Database size',
  'data.openFolder': 'Open data folder',
  'data.copy': 'Copy',
  'data.copySuccess': 'Path copied to clipboard',
  'data.copyFailure': 'Copy failed, please select the path manually',
  'data.openFolderFailed': 'Failed to open the data folder',
  'data.loadFailed': 'Could not read app info',
  'data.note': 'All data is stored on this device only. Back up this file regularly.',

  'update.title': 'App updates',
  'update.current': 'Current version',
  'update.check': 'Check for updates',
  'update.download': 'Download update',
  'update.install': 'Restart and install',
  'update.state.idle': 'Not checked yet',
  'update.state.checking': 'Checking for updates…',
  'update.state.available': 'New version available',
  'update.state.not-available': 'You are up to date',
  'update.state.downloading': 'Downloading update',
  'update.state.downloaded': 'Update downloaded, restart to install',
  'update.state.error': 'Update failed',
  'update.hint': 'Automatic checks only run in the installed build; update packages are published on GitHub Releases.',

  'about.title': 'About',
  'about.version': 'Version',
  'about.platform': 'Platform',
  'about.license': 'License',
  'about.author': 'Author',
  'about.tagline': 'Offline desktop tool for electronic component inventory and BOM checks',
  'about.github': 'GitHub repository',

  'error.save': 'Failed to save settings, please try again'
} as Record<string, string>
