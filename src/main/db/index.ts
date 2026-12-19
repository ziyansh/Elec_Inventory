import Database from 'better-sqlite3'
import { join } from 'node:path'

// 数据库形态：单文件 SQLite，位于系统用户数据目录，不写入仓库。
// 版本信息记录在 schema_meta 表中（key = 'schema_version'），迁移按版本顺序执行。
const DB_FILE_NAME = 'elec-inventory.db'
const SCHEMA_VERSION_KEY = 'schema_version'

// 惰性持有连接：单进程内只保留一个实例
let db: Database.Database | null = null

/** 元信息表：必须先于版本读取建立，迁移流程自身也依赖它 */
const META_SQL = `CREATE TABLE IF NOT EXISTS schema_meta (key TEXT PRIMARY KEY, value TEXT NOT NULL);`

/** 建表语句（全部 IF NOT EXISTS，可重复执行） */
const SCHEMA_SQL = `
CREATE TABLE IF NOT EXISTS items (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  supplier_code TEXT UNIQUE,
  kind TEXT NOT NULL DEFAULT 'OTHER',
  name TEXT NOT NULL,
  mpn TEXT, brand TEXT, package TEXT, value TEXT, params TEXT, category TEXT, subcategory TEXT, link TEXT,
  quantity INTEGER NOT NULL DEFAULT 0,
  unit_price REAL,
  note TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS price_history (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  item_id INTEGER NOT NULL REFERENCES items(id) ON DELETE CASCADE,
  unit_price REAL NOT NULL,
  quantity INTEGER NOT NULL,
  purchased_at TEXT NOT NULL,
  source TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS stock_movements (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  item_id INTEGER NOT NULL REFERENCES items(id) ON DELETE CASCADE,
  delta INTEGER NOT NULL,
  reason TEXT NOT NULL,
  note TEXT,
  created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value TEXT NOT NULL);
`

/** 判断表中是否已存在某列（旧库升级时用于补齐字段） */
function hasColumn(instance: Database.Database, table: string, column: string): boolean {
  const rows = instance.prepare(`PRAGMA table_info(${table})`).all() as { name: string }[]
  return rows.some((row) => row.name === column)
}

/**
 * 迁移函数数组：下标 i 表示"把库升到版本 i+1"。
 * 新增版本时只追加函数，不要修改已发布的迁移，保证老库升级路径稳定。
 */
const MIGRATIONS: ((instance: Database.Database) => void)[] = [
  // v1：建表；并对早期没有 value 列的库补列（BOM 匹配需要元件值）
  (instance) => {
    instance.exec(SCHEMA_SQL)
    if (!hasColumn(instance, 'items', 'value')) {
      instance.exec('ALTER TABLE items ADD COLUMN value TEXT')
    }
  },
  // v2：新增 subcategory（类型 / 立创小类），用于目录→类型两级浏览
  (instance) => {
    if (!hasColumn(instance, 'items', 'subcategory')) {
      instance.exec('ALTER TABLE items ADD COLUMN subcategory TEXT')
    }
  },
  // v3：价格历史记录批次剩余数量，出库时按单价从低到高扣减
  (instance) => {
    if (!hasColumn(instance, 'price_history', 'remaining')) {
      instance.exec('ALTER TABLE price_history ADD COLUMN remaining INTEGER')
      // 旧数据无法还原已消耗数量，按当时进货数量作为初始剩余
      instance.exec('UPDATE price_history SET remaining = quantity WHERE remaining IS NULL')
    }
  }
]

/** 读取当前库版本，无记录视为 0（尚未迁移） */
function readSchemaVersion(instance: Database.Database): number {
  const row = instance.prepare('SELECT value FROM schema_meta WHERE key = ?').get(SCHEMA_VERSION_KEY) as
    | { value: string }
    | undefined
  if (!row) return 0
  const version = Number(row.value)
  return Number.isInteger(version) && version > 0 ? version : 0
}

/** 顺序执行未应用的迁移，每个版本单独一个事务，失败可回滚到该版本之前 */
function migrate(instance: Database.Database): void {
  instance.exec(META_SQL)
  const current = readSchemaVersion(instance)
  for (let version = current; version < MIGRATIONS.length; version++) {
    const run = MIGRATIONS[version]
    instance.transaction(() => {
      run(instance)
      instance
        .prepare(
          'INSERT INTO schema_meta (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value'
        )
        .run(SCHEMA_VERSION_KEY, String(version + 1))
    })()
  }
}

/** 数据库文件路径（依赖 app.getPath，需在 app ready 之后调用） */
export function getDatabasePath(): string {
  // 惰性 require：单元测试在纯 Node 环境运行，不应加载 electron 模块
  const electron = require('electron') as typeof import('electron')
  return join(electron.app.getPath('userData'), DB_FILE_NAME)
}

/**
 * 初始化数据库：打开连接、设置 PRAGMA 并执行迁移。
 * 可重复调用，已初始化时直接返回同一实例。
 */
export function initDatabase(filePath?: string): Database.Database {
  if (db) return db
  const target = filePath ?? getDatabasePath()
  const instance = new Database(target)
  // WAL 模式提升并发读性能；外键约束保证级联删除生效
  instance.pragma('journal_mode = WAL')
  instance.pragma('foreign_keys = ON')
  migrate(instance)
  db = instance
  return db
}

/** 获取已初始化的数据库连接（未初始化时抛错，避免隐性持有空连接） */
export function getDatabase(): Database.Database {
  if (!db) throw new Error('数据库尚未初始化，请先调用 initDatabase()')
  return db
}

/** 关闭连接并释放单例（测试切换临时库、应用退出前使用） */
export function closeDatabase(): void {
  if (!db) return
  db.close()
  db = null
}
