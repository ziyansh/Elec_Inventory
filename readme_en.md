# Elec Inventory
[中文文档](readme.md)

A local-first, fully offline desktop app for electronic component inventory and BOM (bill of materials) checking.

Tech stack: Electron 38 · React 19 · TypeScript 5 · Tailwind CSS 3 · framer-motion · better-sqlite3 (SQLite + WAL) · SheetJS (xlsx) · electron-vite · electron-builder

## Features

- **Inventory management** — create, edit and delete items; debounced fuzzy search across name, MPN, supplier code, package, value, parameters and category; filter by component kind (capacitor / resistor / inductor / diode / LED / other) and by category; sort by last update, quantity or name; live summary counters; detail drawer with price history and stock movements.
- **Purchase order import** — drag in an LCSC (立创商城) BOM quotation, review a per-row preview with checkboxes, and commit only the rows you select. Duplicate supplier codes inside one file are merged, prices are kept as multi-tier price history, and items already in stock are accumulated instead of overwritten.
- **BOM demand check** — read the demand area of the same quotation and compare it against stock row by row. Suggestions are scored, the best match is auto-selected above a confidence threshold, every row can be re-selected manually or ignored, and the shortage summary recalculates instantly.
- **Theme and language** — system / light / dark theme (system mode follows the OS and updates live), Simplified Chinese and English UI, optional price display.
- **Offline and local** — a single SQLite file inside the OS user-data directory. No account, no sync, no telemetry, no network access required.

## BOM file support

- Supported input: LCSC (立创商城) BOM quotation files, `.xls` and `.xlsx`.
- Columns are located by header **name**, not by position, so reordered or extra columns are tolerated (the header row is searched within the first 40 rows of each sheet and needs at least 3 recognised column names).
- The **demand area** (`No.`, `Footprint`, `Comment`, `Supplier Part`, `Value`, `Designator`, `Quantity`, `原始型号`, `原始品牌`) is used for the BOM demand check.
- The **purchase area** (`匹配结果`, `商品名称`, `型号`, `品牌`, `封装`, `参数`, `目录`, `商品编号`, `商品链接`, `渠道`, `交期`, `MOQ`, `MPQ`, `库存`, `购买数量`, `单价(RMB)`, `关税税率`, `小计(RMB)`, `备注`) is used for the stock-in import.
- Rows that could not be matched by LCSC (`匹配结果` = `无法匹配`) are skipped for import and reported as a warning; demand rows are still listed so they can be handled manually.
- A purchase row is importable only when it carries a valid supplier code (`C` followed by digits) and a positive purchase quantity; otherwise it stays in the preview with a skip reason.

## Quick start

Requirements: Node.js 22 or newer, npm.

```bash
npm install
npm run dev
```

If the Electron binary download is slow or blocked, point npm at a mirror first:

```bash
# Windows PowerShell
$env:ELECTRON_MIRROR="https://npmmirror.com/mirrors/electron/"
npm install
```

```bash
# macOS / Linux
export ELECTRON_MIRROR=https://npmmirror.com/mirrors/electron/
npm install
```

## Build

```bash
npm run build:win   # Windows: NSIS installer (x64)
npm run build:mac   # macOS: dmg (arm64 + x64)
```

- `npm run build` only compiles main / preload / renderer into `out/`; the packaging step is the `build:*` script.
- macOS packages must be produced **on a macOS host** — `dmg` cannot be cross-built from Windows.
- Installers are written to `release/` with the artifact name `${productName}-${version}-${os}-${arch}.${ext}`.

## Data location

| Platform | Database file |
| --- | --- |
| Windows | `%APPDATA%\elec-inventory\elec-inventory.db` |
| macOS | `~/Library/Application Support/elec-inventory/elec-inventory.db` |

The path and the current file size are also shown on the Settings page, which can open the containing folder for backup.

## Development commands

| Command | What it does |
| --- | --- |
| `npm run dev` | Start electron-vite in development mode with HMR |
| `npm run dev:debug` | Quick debugging: isolated `.debug/data` profile (starts empty, no sample data), DevTools opened automatically (F12 to toggle) |
| `npm run build` | Compile main / preload / renderer to `out/` |
| `npm run typecheck` | Type-check both the Node and the web TypeScript projects |
| `npm test` | Run the vitest suite (BOM parser, value normalisation, kind detection, matcher, database layer) |
| `npm run smoke` | Launch Electron headlessly to verify better-sqlite3 and xlsx against the sample quotation |
| `npm run build:win` | Build and package the Windows NSIS installer |
| `npm run build:mac` | Build and package the macOS dmg (macOS host only) |
| `scripts\quick-debug.cmd` | Double-click debugging (same as `npm run dev:debug`); `--reset` wipes debug data first |
| `scripts\quick-package.cmd` | Double-click packaging for the Windows installer; `--clean` removes old artifacts, `--official` uses upstream sources |

## Documentation

Development guide (Chinese): [docs/development-guide.md](docs/development-guide.md) — architecture, directory layout, data model, IPC contract, BOM field mapping, matching rules and glossary.

## License

Apache License 2.0 — see [LICENSE](LICENSE). The project name "Elec-Inventory" is a trademark of BI4AUB; the Apache-2.0 license does not grant trademark rights. See [NOTICE](NOTICE) for details.

# Changelog

# v0.1.1

- The badge before an inventory name now shows the category: the subcategory first (e.g. "Ferrite Bead"), falling back to the major category (e.g. "Communication Interface IC"); when both cannot be inferred the item is filed under "Other".
- Category / subcategory pickers are now searchable: clicking clears the search text, typing filters instantly, an empty query shows everything, and closing without selecting restores the previous value; the light-on-white dropdown issue in dark mode is fixed.
- Content in the purchase import preview and the BOM check table can be selected and copied.
- BOM check columns are renamed to No. / Required footprint / Required parameter / Required qty / Designator / Matched item / Stock / Status / Shortage; the required quantity is shown as "qty per set + spare qty".
- BOM check now aggregates demand from multiple rows that share the same stock item, showing in real time whether the combined quantity exceeds stock; a "package mismatch" hint is shown when footprints differ, and a "manual match" action/status is available.
- The expanded BOM detail can display and edit the original MPN, brand, footprint, required parameter, original C code, qty per set and spare quantity (double-click the text or click the small icon); a stock detail entry is added, and brand/MPN are shown in the matched item area.
- The Windows installer is now named `Elec-Inventory-x.x.x-win-x64-Installer.exe`, with the `.blockmap` and `latest.yml` using the same name so auto-update URLs stay consistent.
- v0.1.1 hotfix1: category badges and filter dots get a per-category color ("Other" stays gray); when a search has no result, a "Create {input}" action lets users add a custom category/type; spare quantity now comes only from the quotation's "spare" column (missing means 0, no longer derived from purchase quantity) and "+0" is hidden; manual matching passes all checks and clears shortage/package hints; the C code and MPN of a matched item now share one line; common header aliases are supported so non-LCSC BOMs parse as long as their columns are recognizable and quantities are valid; installer filenames support suffixes such as `0.1.1hotfix1`.

# v0.1.0

- Inventory CRUD with catalog filtering: debounced fuzzy search, two-level category/subcategory filters, three sort modes, summary counters, and a detail drawer showing price history and stock movements.
- Two-level browsing: catalog (LCSC major category) → type (LCSC subcategory); subcategories are inferred from product name/params/package keywords and remain editable.
- Quick stock adjustment: inbound/outbound/set-to from the drawer and the table action column, with an optional purchase price for inbound stock.
- Cheapest-lot-first outbound: price history tracks the remaining quantity of each lot, so outbound stock (including quantity reductions in the edit form) consumes the lowest unit price first, and the movement note records the breakdown (e.g. `0.1×1, 0.2×1`).
- Purchase order import with multi-tier prices: parts without a supplier code but with a name are importable too (merged by name + package), and the preview column shows the execution result (new part / add stock / unmatched); per-row selection, same-code merging, field back-filling, and price/stock history for every imported row.
- BOM demand check: same-category stock is preferred, scoring-based candidates, manual re-selection, clear-match and ignore actions, and live shortage recalculation.
- Settings offer a GitHub repository link and built-in auto update via GitHub Releases (silent check on startup plus manual check/download/install).
- Three-state theme (system / light / dark) and a bilingual (zh-CN / en-US) interface with an optional price display.
- Windows NSIS packaging (x64) verified; macOS dmg target prepared in the build configuration.
- Custom uninstaller: explicitly declares that all local data (inventory, price history, stock movements, settings) will be deleted and requires confirmation before proceeding; it is registered as the Control Panel / Start Menu uninstall entry, and a silent uninstall (`/S`) skips the prompt.
