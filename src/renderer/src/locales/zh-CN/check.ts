// BOM 核对页文案（zh-CN）：键与 en-US/check.ts 一一对应（业务键不带 check. 前缀）
export default {
  title: 'BOM 核对',
  subtitle: '上传 BOM 报价单，逐行核对库存并改选匹配条目。',
  parsing: '正在解析并核对…',

  'meta.bomName': 'BOM 名称',
  'meta.bomNo': 'BOM 编号',

  'dropzone.title': '拖入 BOM 报价单，或点击选择文件',
  'dropzone.hint': '支持 .xls / .xlsx 格式的立创 BOM 报价单',
  'dropzone.action': '选择文件',

  'error.title': '解析失败',
  'error.retry': '重试',
  'error.pathMissing': '无法获取文件路径，请重新选择文件',
  'error.candidates': '候选条目检索失败',

  'summary.total': '需求种类',
  'summary.sufficient': '充足',
  'summary.insufficient': '不足',
  'summary.missing': '缺失',
  'summary.shortage': '总缺口',

  'table.expand': '展开明细',
  'table.collapse': '收起明细',
  'table.no': 'No.',
  'table.footprint': 'Footprint',
  'table.value': '值',
  'table.quantity': '需求数量',
  'table.designator': 'Designator',
  'table.match': '匹配条目',
  'table.stock': '库存',
  'table.status': '状态',
  'table.shortage': '缺口',
  'table.noMatch': '未匹配',
  'table.filter.all': '全部',
  'table.filter.missing': '缺失',
  'table.filter.insufficient': '不足',
  'table.filter.sufficient': '充足',
  'table.filter.ignored': '已忽略',
  'table.empty.title': '没有符合筛选的需求行',
  'table.empty.description': '切换到「全部」查看所有需求行。',

  'status.sufficient': '充足',
  'status.insufficient': '不足',
  'status.missing': '缺失',
  'status.ignored': '已忽略',

  'detail.comment': 'Comment',
  'detail.supplierPart': 'Supplier Part',
  'detail.matchStatus': '原始匹配结果',
  'detail.matchedName': '匹配结果商品名',
  'detail.pickTitle': '匹配库存条目',
  'detail.searchPlaceholder': '搜索名称 / 型号 / 编号',
  'detail.searchEmpty': '没有找到库存条目',
  'detail.searchDefaultHint': '以下为自动匹配的候选条目',

  'actions.restore': '恢复自动匹配',
  'actions.clearMatch': '取消匹配',
  'actions.ignore': '忽略该行',
  'actions.unignore': '取消忽略',
  'actions.reselect': '重新选择',

  'empty.demand.title': '该文件没有原始需求内容',
  'empty.demand.description': '这可能是一份采购单，而不是包含需求行的 BOM 报价单。请换一个文件重试。',

  'hint.shortage': '共有 {count} 种元件不足或缺失'
} as Record<string, string>
