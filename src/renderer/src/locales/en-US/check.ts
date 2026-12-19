// BOM 核对页文案（en-US）：与 zh-CN/check.ts 的键一一对应
export default {
  title: 'BOM Check',
  subtitle: 'Upload a BOM quotation, check stock line by line and pick a different matched item.',
  parsing: 'Parsing and checking…',

  'meta.bomName': 'BOM name',
  'meta.bomNo': 'BOM no.',

  'dropzone.title': 'Drop a BOM quotation here, or click to choose a file',
  'dropzone.hint': 'Supports LCSC BOM quotations in .xls / .xlsx format',
  'dropzone.action': 'Choose file',

  'error.title': 'Parsing failed',
  'error.retry': 'Retry',
  'error.pathMissing': 'Unable to resolve the file path, please choose the file again',
  'error.candidates': 'Failed to load candidates',

  'summary.total': 'Demand types',
  'summary.sufficient': 'Sufficient',
  'summary.insufficient': 'Insufficient',
  'summary.missing': 'Missing',
  'summary.shortage': 'Total shortage',

  'table.expand': 'Expand details',
  'table.collapse': 'Collapse details',
  'table.no': 'No.',
  'table.footprint': 'Footprint',
  'table.value': 'Value',
  'table.quantity': 'Required',
  'table.designator': 'Designator',
  'table.match': 'Matched item',
  'table.stock': 'In stock',
  'table.status': 'Status',
  'table.shortage': 'Shortage',
  'table.noMatch': 'Not matched',
  'table.filter.all': 'All',
  'table.filter.missing': 'Missing',
  'table.filter.insufficient': 'Insufficient',
  'table.filter.sufficient': 'Sufficient',
  'table.filter.ignored': 'Ignored',
  'table.empty.title': 'No demand rows match the filter',
  'table.empty.description': 'Switch to "All" to see every demand row.',

  'status.sufficient': 'Sufficient',
  'status.insufficient': 'Insufficient',
  'status.missing': 'Missing',
  'status.ignored': 'Ignored',

  'detail.comment': 'Comment',
  'detail.supplierPart': 'Supplier Part',
  'detail.matchStatus': 'Original match result',
  'detail.matchedName': 'Matched product name',
  'detail.pickTitle': 'Matched inventory item',
  'detail.searchPlaceholder': 'Search name / MPN / code',
  'detail.searchEmpty': 'No inventory item found',
  'detail.searchDefaultHint': 'Auto-matched candidates are listed below',

  'actions.restore': 'Restore auto match',
  'actions.clearMatch': 'Clear match',
  'actions.ignore': 'Ignore this row',
  'actions.unignore': 'Cancel ignore',
  'actions.reselect': 'Choose another file',

  'empty.demand.title': 'This file has no demand rows',
  'empty.demand.description': 'It may be a purchase order instead of a BOM quotation. Please try another file.',

  'hint.shortage': '{count} component types are insufficient or missing'
} as Record<string, string>
