// 采购导入页文案（zh-CN）：键与 en-US/importBom.ts 一一对应（业务键不带 importBom. 前缀）
export default {
  title: '采购导入',
  subtitle: '拖入立创商城 BOM 报价单，确认采购行后写入库存',

  'dropzone.title': '把 BOM 报价单拖到这里',
  'dropzone.hint': '支持立创商城 BOM 报价单 .xls / .xlsx；将读取「订单满足」区域用于入库',
  'dropzone.formats': '支持格式：.xls / .xlsx',
  'dropzone.select': '选择文件',
  'dropzone.accumulate': '同一商品编号会自动累加库存',

  parsing: '正在解析…',

  'error.title': '解析失败',
  'error.retry': '重试',
  'error.noPath': '无法获取文件路径，请重新选择文件',

  'preview.meta.fileName': '文件名',
  'preview.meta.bomNo': 'BOM 配单编号',
  'preview.meta.bomName': 'BOM 名称',
  'preview.meta.uploadedAt': '上传时间',
  'preview.meta.purchaseSets': '采购套数',
  'preview.meta.sets': '{count} 套',

  'preview.stats.importable': '可导入 {count} 行',
  'preview.stats.skipped': '不可导入 {count} 行',
  'preview.stats.quantity': '合计数量 {quantity}',
  'preview.stats.amount': '预计金额 {amount}',
  'preview.warnings': '注意事项 {count}',

  'table.code': '商品编号',
  'table.name': '商品名称',
  'table.mpn': '型号',
  'table.package': '封装',
  'table.value': '值',
  'table.category': '目录',
  'table.quantity': '购买数量',
  'table.price': '单价',
  'table.action': '执行状态',
  'table.note': '导入说明',
  'table.merged': '同编号合并 {count} 行',

  'match.system': '系统匹配',
  'match.pending': '待确认',
  'match.unmatched': '无法匹配',
  'action.create': '新增器件',
  'action.update': '增加器件',
  'action.skip': '无法匹配',

  'actions.selectAll': '全选',
  'actions.clear': '取消全选',
  'actions.confirm': '确认入库',
  'actions.cancel': '取消',
  'actions.reselect': '重新选择',
  'actions.noneHint': '没有可导入的行，请检查报价单内容',

  'bar.selected': '已选 {count} 行',
  'bar.quantity': '合计数量 {quantity}',
  'bar.amount': '预计金额 {amount}',

  'result.title': '入库完成',
  'result.subtitle': '已把本次勾选的采购行写入库存',
  'result.created': '新建 {count} 项',
  'result.updated': '累加 {count} 项',
  'result.skipped': '跳过 {count} 行',
  'result.quantity': '入库总数量 {quantity}',
  'result.amount': '总金额 {amount}',
  'result.viewInventory': '查看库存',
  'result.continue': '继续导入',

  'empty.title': '该文件没有采购入库内容',
  'empty.description': '报价单的「订单满足」区域为空，可能只包含 BOM 需求。可前往「BOM 核对」页检查需求。',
  'empty.action': '前往 BOM 核对'
} as Record<string, string>
