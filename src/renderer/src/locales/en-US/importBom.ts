// 采购导入页文案（en-US）：与 zh-CN/importBom.ts 的键一一对应
export default {
  title: 'Purchase Import',
  subtitle: 'Drop an LCSC BOM quote sheet, review the purchase rows and write them into stock',

  'dropzone.title': 'Drop the BOM quote sheet here',
  'dropzone.hint':
    'Supports LCSC BOM quote sheets in .xls / .xlsx; the "order fulfilment" block is used for stock-in',
  'dropzone.formats': 'Supported formats: .xls / .xlsx',
  'dropzone.select': 'Choose file',
  'dropzone.accumulate': 'Rows sharing a part number are added up automatically',

  parsing: 'Parsing…',

  'error.title': 'Parsing failed',
  'error.retry': 'Retry',
  'error.noPath': 'Could not resolve the file path, please choose the file again',

  'preview.meta.fileName': 'File name',
  'preview.meta.bomNo': 'BOM order no.',
  'preview.meta.bomName': 'BOM name',
  'preview.meta.uploadedAt': 'Uploaded at',
  'preview.meta.purchaseSets': 'Purchase sets',
  'preview.meta.sets': '{count} set(s)',

  'preview.stats.importable': '{count} importable rows',
  'preview.stats.skipped': '{count} skipped rows',
  'preview.stats.quantity': '{quantity} in total',
  'preview.stats.amount': 'Estimated {amount}',
  'preview.warnings': 'Notes {count}',

  'table.code': 'Part number',
  'table.name': 'Product name',
  'table.mpn': 'MPN',
  'table.package': 'Package',
  'table.value': 'Value',
  'table.category': 'Category',
  'table.quantity': 'Purchase qty',
  'table.price': 'Unit price',
  'table.action': 'Result',
  'table.note': 'Import note',
  'table.merged': 'Merged {count} rows with the same part number',

  'match.system': 'System matched',
  'match.pending': 'To confirm',
  'match.unmatched': 'Unmatched',
  'action.create': 'New part',
  'action.update': 'Add stock',
  'action.skip': 'Unmatched',

  'actions.selectAll': 'Select all',
  'actions.clear': 'Clear selection',
  'actions.confirm': 'Confirm import',
  'actions.cancel': 'Cancel',
  'actions.reselect': 'Choose another file',
  'actions.noneHint': 'No importable rows, please check the quote sheet',

  'bar.selected': '{count} rows selected',
  'bar.quantity': 'Qty {quantity}',
  'bar.amount': 'Estimated {amount}',

  'result.title': 'Import completed',
  'result.subtitle': 'The selected purchase rows have been written into stock',
  'result.created': '{count} created',
  'result.updated': '{count} added to existing',
  'result.skipped': '{count} skipped',
  'result.quantity': 'Total quantity {quantity}',
  'result.amount': 'Total amount {amount}',
  'result.viewInventory': 'View inventory',
  'result.continue': 'Import another',

  'empty.title': 'No purchase data in this file',
  'empty.description':
    'The "order fulfilment" block is empty, so the file may only contain BOM demands. Open "BOM Check" to review them.',
  'empty.action': 'Open BOM check'
} as Record<string, string>
