// BOM 需求行 ↔ 库存条目 匹配引擎：给候选打分、挑选自动选中项，并汇总缺口。
// 打分档位固定，一行取所有命中规则中的最高分；analyzeDemand 只遍历库存一次并建索引复用。
import type {
  ComponentKind,
  DemandCheckLine,
  DemandCheckResult,
  DemandCheckSummary,
  DemandLine,
  Item,
  LineStatus,
  MatchCandidate
} from '../../shared/types'
import { isSameValue } from './values'

/** 商品编号精确命中（最高可信） */
const SCORE_SUPPLIER_CODE = 100
/** 同类型 + 值归一化相等 + 封装相等 */
const SCORE_KIND_VALUE_PACKAGE = 90
/** 需求行 Value 直接就是库存型号（如 WLBD1608HCU601TH） */
const SCORE_MPN = 85
/** 同类型 + 值归一化相等 */
const SCORE_KIND_VALUE = 75
/** 同类型 + 封装相等（值无法确认时） */
const SCORE_KIND_PACKAGE = 60
/** 仅同类型 */
const SCORE_KIND = 20
/** 兜底分：OTHER 行、关键字搜索命中的手动候选 */
const SCORE_FALLBACK = 10
/** 自动选中候选所需的最低分（同类型 + 值相等及以上） */
const AUTO_SELECT_SCORE = 75
/** 需求行默认候选数 */
const CANDIDATE_LIMIT = 8
/** 封装"包含"判定允许的最大长度差 */
const PACKAGE_LENGTH_TOLERANCE = 4

/** 文本归一：去空白并转大写，空值返回空串（统一编号/型号/封装的比较口径） */
function normalizeText(raw: string | null | undefined): string {
  return (raw ?? '').replace(/\s+/g, '').toUpperCase()
}

/** 商品编号是否命中：Supplier Part 或报价单已匹配编号与库存编号相同（大小写不敏感） */
function isSameSupplierCode(line: DemandLine, item: Item): boolean {
  const code = normalizeText(item.supplierCode)
  if (code === '') return false
  return normalizeText(line.supplierPart) === code || normalizeText(line.matchedSupplierCode) === code
}

/** 需求行的 Value 是否就是库存型号（BOM 的 Value 列有时直接放型号） */
function isSameMpn(line: DemandLine, item: Item): boolean {
  const mpn = normalizeText(item.mpn)
  const value = normalizeText(line.value)
  return mpn !== '' && value !== '' && mpn === value
}

/**
 * 封装是否等价：去空格转大写后，任一方包含另一方且长度差 ≤ 4 视为同封装。
 * 这样 0603 与 C0603、0603 与 0603-2P 之类的写法差异不会漏匹配。
 */
function isSamePackage(
  left: string | null | undefined,
  right: string | null | undefined
): boolean {
  const a = normalizeText(left)
  const b = normalizeText(right)
  if (a === '' || b === '') return false
  if (a === b) return true
  const contained = a.includes(b) || b.includes(a)
  return contained && Math.abs(a.length - b.length) <= PACKAGE_LENGTH_TOLERANCE
}

/**
 * 给单个库存条目打分：取所有命中规则中的最高分，未命中返回 0。
 */
export function scoreCandidate(line: DemandLine, item: Item): number {
  const scores: number[] = []
  if (isSameSupplierCode(line, item)) scores.push(SCORE_SUPPLIER_CODE)
  if (isSameMpn(line, item)) scores.push(SCORE_MPN)

  // 值/封装的比较只在同类型下有意义（不同器件的封装与数值不可互换）
  if (line.kind === item.kind) {
    const sameValue = isSameValue(line.kind, line.value, item.value)
    const samePackage = isSamePackage(line.footprint, item.package)
    if (sameValue && samePackage) scores.push(SCORE_KIND_VALUE_PACKAGE)
    else if (sameValue) scores.push(SCORE_KIND_VALUE)
    // 值未能确认相等时退回用封装判断
    else if (samePackage) scores.push(SCORE_KIND_PACKAGE)
    else scores.push(SCORE_KIND)
  }

  if (scores.length > 0) return Math.max(...scores)
  // OTHER 行不做类型限制：编号/型号/类型都没命中时也给兜底分，保留人工改选的余地
  return line.kind === 'OTHER' ? SCORE_FALLBACK : 0
}

/** 需求行是否与库存条目同目录（报价单同行匹配结果给出的大类） */
function isSameCategory(line: DemandLine, item: Item): boolean {
  const category = normalizeText(line.matchedCategory)
  return category !== '' && normalizeText(item.category) === category
}

/** 需求行是否与库存条目同类型（小类） */
function isSameSubcategory(line: DemandLine, item: Item): boolean {
  const subcategory = normalizeText(line.matchedSubcategory)
  return subcategory !== '' && normalizeText(item.subcategory) === subcategory
}

/** 候选排序：分数降序 → 同目录优先 → 同类型优先 → 更新时间降序 */
function sortCandidates(
  candidates: MatchCandidate[],
  line: DemandLine,
  limit: number
): MatchCandidate[] {
  return candidates
    .sort(
      (a, b) =>
        b.score - a.score ||
        Number(isSameCategory(line, b.item)) - Number(isSameCategory(line, a.item)) ||
        Number(isSameSubcategory(line, b.item)) - Number(isSameSubcategory(line, a.item)) ||
        b.item.updatedAt.localeCompare(a.item.updatedAt)
    )
    .slice(0, limit)
}

/** 对给定条目列表打分、过滤 0 分并排序截取 */
function scoreItems(line: DemandLine, items: Item[], limit: number): MatchCandidate[] {
  const candidates: MatchCandidate[] = []
  for (const item of items) {
    const score = scoreCandidate(line, item)
    if (score > 0) candidates.push({ item, score })
  }
  return sortCandidates(candidates, line, limit)
}

/**
 * 为需求行挑选候选：优先保留同目录（或商品编号精确命中）的条目，
 * 同目录没有候选时才回退到其他目录；OTHER 行在缺少目录信息时不返回兜底候选。
 */
export function buildCandidates(line: DemandLine, items: Item[], limit = CANDIDATE_LIMIT): MatchCandidate[] {
  const all = scoreItems(line, items, Number.MAX_SAFE_INTEGER)
  let pool = all
  if (normalizeText(line.matchedCategory) !== '') {
    const preferred = all.filter(
      (candidate) => isSameCategory(line, candidate.item) || isSameSupplierCode(line, candidate.item)
    )
    if (preferred.length > 0) pool = preferred
  }
  // OTHER 行没有任何有效线索时，不要把全库存都当作 10 分候选（会让无关器件混进来）
  if (line.kind === 'OTHER' && normalizeText(line.matchedCategory) === '') {
    const meaningful = pool.filter((candidate) => candidate.score > SCORE_FALLBACK)
    if (meaningful.length > 0) pool = meaningful
    else pool = []
  }
  return pool.slice(0, limit)
}

/** 库存索引：一次遍历建好，逐行匹配时按类型/编号/型号取子集，避免每行全表扫描 */
interface ItemIndex {
  all: Item[]
  byKind: Map<ComponentKind, Item[]>
  bySupplierCode: Map<string, Item[]>
  byMpn: Map<string, Item[]>
  byCategory: Map<string, Item[]>
}

/** 往索引桶里追加条目，空键不入索引 */
function pushTo(map: Map<string, Item[]>, key: string, item: Item): void {
  if (key === '') return
  const bucket = map.get(key)
  if (bucket) bucket.push(item)
  else map.set(key, [item])
}

/** 建立库存索引 */
function buildIndex(items: Item[]): ItemIndex {
  const byKind = new Map<ComponentKind, Item[]>()
  const bySupplierCode = new Map<string, Item[]>()
  const byMpn = new Map<string, Item[]>()
  const byCategory = new Map<string, Item[]>()

  for (const item of items) {
    const kindBucket = byKind.get(item.kind)
    if (kindBucket) kindBucket.push(item)
    else byKind.set(item.kind, [item])
    pushTo(bySupplierCode, normalizeText(item.supplierCode), item)
    pushTo(byMpn, normalizeText(item.mpn), item)
    pushTo(byCategory, normalizeText(item.category), item)
  }

  return { all: items, byKind, bySupplierCode, byMpn, byCategory }
}

/** 取可能命中该行的库存条目：OTHER 行不限制类型（退化为全集），其余按类型/目录/编号/型号合并取并集 */
function pickItemPool(line: DemandLine, index: ItemIndex): Item[] {
  if (line.kind === 'OTHER' && normalizeText(line.matchedCategory) === '') return index.all

  const pool: Item[] = []
  const seen = new Set<Item>()
  const add = (bucket: Item[] | undefined): void => {
    if (!bucket) return
    for (const item of bucket) {
      if (seen.has(item)) continue
      seen.add(item)
      pool.push(item)
    }
  }

  if (line.kind !== 'OTHER') add(index.byKind.get(line.kind))
  // 同目录的库存也纳入候选：报价单给的是准确大类，优先在这里找
  add(index.byCategory.get(normalizeText(line.matchedCategory)))
  // 编号与型号命中不受类型限制，避免器件类型识别偏差导致漏配
  add(index.bySupplierCode.get(normalizeText(line.supplierPart)))
  add(index.bySupplierCode.get(normalizeText(line.matchedSupplierCode)))
  add(index.byMpn.get(normalizeText(line.value)))
  return pool
}

/**
 * 核对整张 BOM 的需求行：逐行给候选、判定状态并统计缺口。
 * ignored 由渲染层本地标记，这里恒为 0。
 */
export function analyzeDemand(lines: DemandLine[], items: Item[]): DemandCheckResult {
  const index = buildIndex(items)
  const summary: DemandCheckSummary = {
    total: lines.length,
    sufficient: 0,
    insufficient: 0,
    missing: 0,
    ignored: 0,
    totalShortage: 0
  }

  const checked = lines.map((line): DemandCheckLine => {
    const candidates = scoreItems(line, pickItemPool(line, index), CANDIDATE_LIMIT)
    const best = candidates[0]
    const selected = best && best.score >= AUTO_SELECT_SCORE ? best.item : null

    if (!selected) {
      summary.missing += 1
      summary.totalShortage += line.quantity
      return {
        ...line,
        candidates,
        selectedItemId: null,
        status: 'missing',
        stockQuantity: 0,
        shortage: line.quantity
      }
    }

    const enough = line.quantity <= selected.quantity
    const shortage = enough ? 0 : line.quantity - selected.quantity
    const status: LineStatus = enough ? 'sufficient' : 'insufficient'
    if (enough) summary.sufficient += 1
    else summary.insufficient += 1
    summary.totalShortage += shortage

    return {
      ...line,
      candidates,
      selectedItemId: selected.id,
      status,
      stockQuantity: selected.quantity,
      shortage
    }
  })

  return { lines: checked, summary }
}

/**
 * 按关键字在库存中人工找候选：关键字不区分大小写，匹配名称/型号/编号/封装/值/目录。
 * 关键字为空时退化为该行的自动候选（buildCandidates）。
 */
export function searchCandidates(
  line: DemandLine,
  items: Item[],
  search: string,
  limit = 20
): MatchCandidate[] {
  const keyword = (search ?? '').trim().toLowerCase()
  if (keyword === '') return buildCandidates(line, items, limit)

  const hits = items.filter((item) =>
    [item.name, item.mpn, item.supplierCode, item.package, item.value, item.category, item.subcategory].some(
      (text) => (text ?? '').toLowerCase().includes(keyword)
    )
  )

  const candidates = hits.map((item): MatchCandidate => {
    const score = scoreCandidate(line, item)
    // 关键字命中的条目总是可手动选择，规则未命中时给兜底分
    return { item, score: score > 0 ? score : SCORE_FALLBACK }
  })
  return sortCandidates(candidates, line, limit)
}
