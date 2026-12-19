// 冒烟验证脚本：以 Electron 主进程身份运行（不创建窗口），验证两条关键技术链路
//   1) better-sqlite3 在 Electron ABI 下可用（建表 / 插入 / 查询）
//   2) xlsx(SheetJS) 能解析 Reference_doc 下的立创 BOM 报价单样例
// 运行方式：npx electron scripts/smoke-electron.cjs
const path = require('node:path')
const { app } = require('electron')

/** better-sqlite3 冒烟：全内存库，测完即关 */
function checkSqlite() {
  const Database = require('better-sqlite3')
  const db = new Database(':memory:')
  try {
    db.pragma('foreign_keys = ON')
    db.exec('CREATE TABLE t (id INTEGER PRIMARY KEY AUTOINCREMENT, name TEXT NOT NULL)')
    db.prepare('INSERT INTO t (name) VALUES (?)').run('elec-inventory')
    const row = db.prepare('SELECT COUNT(*) AS c FROM t').get()
    if (!row || row.c !== 1) throw new Error(`SQLite 读写校验失败：count=${row && row.c}`)
  } finally {
    db.close()
  }
  console.log('SQLITE_OK')
}

/** xlsx 冒烟：读取样例报价单并定位关键表头列 */
function checkXlsx() {
  const XLSX = require('xlsx')
  const file = path.join(__dirname, '..', 'Reference_doc', 'BOM参考示例', 'BOM报价单.xls')
  const workbook = XLSX.readFile(file)
  const sheetName = workbook.SheetNames[0]
  const sheet = workbook.Sheets[sheetName]
  const rows = XLSX.utils.sheet_to_json(sheet, { header: 1, defval: null, raw: true })

  // 第 6 行（索引 5）是列名所在行
  const header = rows[5] || []
  const footprintIndex = header.findIndex(
    (cell) => typeof cell === 'string' && cell.includes('Footprint')
  )
  const supplierCodeIndex = header.findIndex(
    (cell) => typeof cell === 'string' && cell.includes('商品编号')
  )

  console.log(`工作表名: ${sheetName}`)
  console.log(`总行数: ${rows.length}`)
  console.log(`第 6 行表头列数: ${header.length}`)
  console.log(`Footprint 列索引: ${footprintIndex}`)
  console.log(`商品编号 列索引: ${supplierCodeIndex}`)

  if (footprintIndex < 0 || supplierCodeIndex < 0) {
    throw new Error('表头中未找到 Footprint 或 商品编号 列，样例文件格式可能已变化')
  }
  console.log(`XLSX_OK rows=${rows.length}`)
}

// Electron 需要等 ready 之后才有完整运行环境；默认加载真实主进程逻辑时 process.defaultApp 为 true
app.whenReady().then(() => {
  try {
    checkSqlite()
    checkXlsx()
    app.quit()
  } catch (error) {
    console.error('SMOKE_FAIL', error && error.stack ? error.stack : error)
    app.exit(1)
  }
})
