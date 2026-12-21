// Merges a run's issues into the master sheet's rows, and converts rows to and from the Sheets grid.

// Every issue tab starts with these and ends with the run's dates, the admin's Note and the hidden Key
// that rows are merged by. In between, each tab has only the columns its kind can fill.
function tabColumns(own) {
    return ['Done', 'Title', 'Year', ...own, 'First found', 'Last found', 'Fixed', 'Note', 'Key']
}

// The issue tabs in tab order. `kind` is the issue kind as issues.js names it, and the start of each
// row's Key; `tab` is the tab's name in the master sheet.
export const ISSUE_TABS = [
    {
        kind: 'Add to Movies Anywhere',
        tab: 'Add to MA',
        columns: tabColumns(['MA quality', 'MA link', 'MA ID', 'Detail page', 'Edit']),
    },
    {
        kind: 'Quality changed',
        tab: 'Quality changed',
        columns: tabColumns(['Collection quality', 'MA quality', 'MA link', 'MA ID', 'Detail page', 'Edit']),
    },
    {
        kind: 'Missing link',
        tab: 'Missing link',
        columns: tabColumns(['MA quality', 'MA link', 'MA ID', 'Detail page', 'Edit']),
    },
    {
        kind: 'Possibly removed',
        tab: 'Possibly removed',
        columns: tabColumns(['Collection quality', 'Stored entry', 'MA link', 'Detail page', 'Edit']),
    },
    {
        kind: 'Not in the collection',
        tab: 'Not in collection',
        columns: tabColumns(['MA quality', 'MA link', 'MA ID', 'Add']),
    },
    {
        kind: 'Awaiting review',
        tab: 'Awaiting review',
        columns: tabColumns(['MA quality', 'MA link', 'MA ID']),
    },
]

// The issue tab for an issue kind.
export function issueTab(kind) {
    const tab = ISSUE_TABS.find((entry) => entry.kind === kind)
    if (!tab) throw new Error(`No issue tab for the issue kind "${kind}"`)
    return tab
}

// Every tool column, with the Issue column naming a row's tab: the Everything tab's columns.
export const SHEET_COLUMNS = [
    'Done',
    'Issue',
    'Title',
    'Year',
    'Collection quality',
    'MA quality',
    'MA link',
    'MA ID',
    'Detail page',
    'Edit',
    'Add',
    'Stored entry',
    'First found',
    'Last found',
    'Fixed',
    'Note',
    'Key',
]

// Link columns hold a URL in a row and a HYPERLINK formula, with a fixed label, in the sheet.
const LINK_LABELS = {
    'MA link': 'Movies Anywhere',
    'Detail page': 'Detail page',
    Edit: 'Edit',
    Add: 'Add',
}

function formulaText(text) {
    return `"${String(text).replaceAll('"', '""')}"`
}

function hyperlink(url, label) {
    return `=HYPERLINK(${formulaText(url)},${formulaText(label)})`
}

// Columns holding text from the export. Sheets reads a typed `=…` as a formula, `1e10` or `0012` as a
// number and a leading `'` as a quote prefix, so such text is written behind a `'`, which Sheets drops.
const EXPORT_TEXT = ['Title', 'MA ID']

function needsQuote(text) {
    return /^['=+\-@]/.test(text) || (text.trim() !== '' && !Number.isNaN(Number(text)))
}

function toCell(column, value) {
    if (column === 'Done') return value === true
    if (LINK_LABELS[column] && value) return hyperlink(value, LINK_LABELS[column])
    if (EXPORT_TEXT.includes(column) && typeof value === 'string' && needsQuote(value)) return `'${value}`
    return value ?? ''
}

// A tab's column order: the given header (the tab's own, so the admin's arrangement stands), then any
// of the tab's tool columns it lacks, then any other key a row carries.
function columnOrder(tab, rows, header) {
    const columns = [...header]
    for (const column of tab.columns) {
        if (!columns.includes(column)) columns.push(column)
    }
    for (const row of rows) {
        for (const column of Object.keys(row)) {
            if (!columns.includes(column)) columns.push(column)
        }
    }
    return columns
}

const HYPERLINK_FORMULA = /^=HYPERLINK\("((?:[^"]|"")*)"\s*,\s*"(?:[^"]|"")*"\)$/i

function fromCell(column, value) {
    if (column === 'Done') return value === true || String(value).toUpperCase() === 'TRUE'
    if (LINK_LABELS[column] && typeof value === 'string') {
        const formula = value.match(HYPERLINK_FORMULA)
        if (formula) return formula[1].replaceAll('""', '"')
    }
    return value ?? ''
}

// Reads the Sheets API's grid (header row first) into row objects keyed by column name. The API
// leaves out a row's trailing empty cells, so a missing cell reads as blank. Done is checkboxes down
// the whole tab and an empty checkbox reads as FALSE, so a row holding nothing else is no row.
function isEmptyRow(cells, header) {
    return cells.every((value, index) => (
        value === '' || value == null || (header[index] === 'Done' && fromCell('Done', value) === false)
    ))
}

export function rowsFromGrid(grid) {
    const [header = [], ...body] = grid
    return body.filter((cells) => !isEmptyRow(cells, header)).map((cells) => Object.fromEntries(
        header.map((column, index) => [column, fromCell(column, cells[index])]),
    ))
}

// One issue tab's grid: the tab's header (the sheet's own, or the tab's columns on an empty tab) and
// its rows.
export function gridFromRows(tab, rows, header = []) {
    const columns = columnOrder(tab, rows, header)
    return [columns, ...rows.map((row) => columns.map((column) => toCell(column, row[column])))]
}

// The Everything tab's columns: the tab a row is on, then every tool column.
export const EVERYTHING_COLUMNS = ['Issue', ...SHEET_COLUMNS.filter((column) => column !== 'Issue')]

// A cell of the row with this Key on an issue tab, read live. The tab's Key column and the wanted
// column are found by their header on its row 1, so the admin's column order there doesn't matter, and
// the Key is a literal, so sorting Everything can't point the formula at another row.
function lookup(tabName, key, column, fallback) {
    const sheet = `'${tabName.replaceAll("'", "''")}'`
    const header = (name) => `MATCH(${formulaText(name)},${sheet}!1:1,0)`
    const keys = `INDEX(${sheet}!A:ZZ,0,${header('Key')})`
    const cell = `INDEX(${sheet}!A:ZZ,MATCH(${formulaText(key)},${keys},0),${header(column)})`
    return column === 'Note' ? `=IFERROR(${cell}&"",${fallback})` : `=IFERROR(${cell},${fallback})`
}

// The Everything tab's grid: every row of every issue tab, in the order given (ISSUE_TABS order), as
// `[{ tab, rows }]` with `tab` the tab's name. Done and Note are read live from the row's issue tab; a
// row with no Key, one the admin typed, has nothing to look up by, so it gets its values as they are.
export function everythingGrid(tabs) {
    const body = tabs.flatMap(({ tab, rows }) => rows.map((row) => EVERYTHING_COLUMNS.map((column) => {
        if (column === 'Issue') return tab
        if (row.Key && column === 'Done') return lookup(tab, row.Key, 'Done', 'FALSE')
        if (row.Key && column === 'Note') return lookup(tab, row.Key, 'Note', '""')
        return toCell(column, row[column])
    })))
    return [EVERYTHING_COLUMNS, ...body]
}

// The Summary tab's grid: the run, then a line per issue tab linking to it by its sheetId, with the
// issues found this run and the rows still open (not ticked, not fixed), then the merge's counts.
// `tabRows` and `sheetIds` are by tab name.
export function summaryGrid({ runDate, exportName, issues, tabRows, sheetIds, counts }) {
    const found = (tab) => issues.filter((issue) => issue.kind === tab.kind).length
    const open = (tab) => (tabRows[tab.tab] ?? []).filter((row) => !row.Done && !row.Fixed).length
    return [
        ['Last run', runDate, ''],
        ['Export', exportName, ''],
        ['', '', ''],
        ['Tab', 'Found this run', 'Open'],
        ...ISSUE_TABS.map((tab) => [hyperlink(`#gid=${sheetIds[tab.tab]}`, tab.tab), found(tab), open(tab)]),
        ['', '', ''],
        ['New rows', counts.added, ''],
        ['Marked fixed', counts.fixed, ''],
        ['Reopened', counts.reopened, ''],
    ]
}

function blank(value) {
    return value ?? ''
}

// The tab's tool columns for an issue, apart from Done and the run dates.
function issueValues(tab, issue, siteUrl) {
    const values = {
        Title: blank(issue.title),
        Year: blank(issue.year),
        'Collection quality': blank(issue.collectionQuality),
        'MA quality': blank(issue.maQuality),
        'MA link': blank(issue.maUrl),
        'MA ID': blank(issue.contentId),
        'Detail page': issue.slug ? `${siteUrl}/${issue.slug}` : '',
        Edit: issue.slug ? `${siteUrl}/admin/edit/${issue.slug}` : '',
        // Only Not in collection has an Add column: its movie isn't in the collection yet.
        Add: `${siteUrl}/admin/add`,
        'Stored entry': blank(issue.storedEntry),
        Key: issue.key,
    }
    return Object.fromEntries(Object.entries(values).filter(([column]) => tab.columns.includes(column)))
}

// A tab opens on its to-do rows: a ticked or fixed row is hidden and every other row shows, so a row
// the run reopens shows again. Takes one tab's rows in sheet order and returns runs of each as sheet
// row indexes (header at 0), end exclusive.
export function rowVisibility(rows) {
    const runs = { hide: [], show: [] }
    rows.forEach((row, index) => {
        const list = row.Done || row.Fixed ? runs.hide : runs.show
        const sheetRow = index + 1
        const last = list.at(-1)
        if (last && last.end === sheetRow) last.end += 1
        else list.push({ start: sheetRow, end: sheetRow + 1 })
    })
    return runs
}

// The rows on a tab whose Key names a different issue kind, each with the name of the tab it belongs
// on, or null when its kind has no tab. A row with no Key is one the admin typed, so it is passed over.
export function misplacedRows(tab, rows) {
    return rows
        .filter((row) => row.Key && row.Key.split('|')[0] !== tab.kind)
        .map((row) => {
            const kind = row.Key.split('|')[0]
            return { row, belongsOn: ISSUE_TABS.find((entry) => entry.kind === kind)?.tab ?? null }
        })
}

// Moves the rows of the old Issues tab, which held every kind, onto their issue tabs. `tabRows` holds
// the rows already on each tab, by tab name. Returns every issue tab's rows after the move.
// A Key already on its tab, from an earlier attempt that stopped before deleting Issues, isn't added
// again. A row with no Key, one the admin typed, has no tab to go to, so it stops the move.
export function splitIssuesRows(issuesRows, tabRows = {}) {
    const tabs = Object.fromEntries(ISSUE_TABS.map((tab) => [tab.tab, [...(tabRows[tab.tab] ?? [])]]))

    issuesRows.forEach((row, index) => {
        // The header is sheet row 1.
        const sheetRow = index + 2
        if (!row.Key) {
            throw new Error(`Row ${sheetRow} of the Issues tab has no Key, so it can't be moved to its tab`)
        }
        const kind = row.Key.split('|')[0]
        const tab = ISSUE_TABS.find((entry) => entry.kind === kind)
        if (!tab) throw new Error(`Row ${sheetRow} of the Issues tab has an unknown issue kind, "${kind}"`)
        if (tabs[tab.tab].some((existing) => existing.Key === row.Key)) return

        const moved = Object.fromEntries(tab.columns.map((column) => [column, row[column] ?? '']))
        // Not in the collection's add link sat in the Edit column.
        if (tab.columns.includes('Add')) moved.Add = row.Edit ?? ''
        // An admin column goes with the row only when it holds something, so a tab gains it only when one
        // of its rows needs it.
        for (const [column, value] of Object.entries(row)) {
            if (!SHEET_COLUMNS.includes(column) && value !== '' && value != null) moved[column] = value
        }
        tabs[tab.tab].push(moved)
    })

    return tabs
}

// Each moved Issues row whose Key isn't on its own tab, read back after the move, as `{ key, tab }`.
// `tabRows` holds each tab's rows by tab name.
export function unmovedKeys(issuesRows, tabRows) {
    return issuesRows
        .map((row) => ({ key: row.Key, tab: issueTab(row.Key.split('|')[0]).tab }))
        .filter(({ key, tab }) => !(tabRows[tab] ?? []).some((row) => row.Key === key))
}

export const SUMMARY_TAB = 'Summary'
export const EVERYTHING_TAB = 'Everything'

// The tool's tabs in the order a new sheet gets them.
const TAB_ORDER = [SUMMARY_TAB, ...ISSUE_TABS.map((tab) => tab.tab), EVERYTHING_TAB]

// The tool's tabs missing from the sheet, given its tab titles in order, as `{ title, index }` to add one
// after another. Each goes straight after the nearest tab before it in the tool's order, or first if
// none is there, so the admin's own arrangement of the tabs that exist is left alone.
export function tabsToAdd(titles) {
    const sheet = [...titles]
    const added = []
    TAB_ORDER.forEach((title, order) => {
        if (sheet.includes(title)) return
        const before = TAB_ORDER.slice(0, order).findLast((earlier) => sheet.includes(earlier))
        const index = before ? sheet.indexOf(before) + 1 : 0
        sheet.splice(index, 0, title)
        added.push({ title, index })
    })
    return added
}

// Merges one issue tab: its existing rows, in sheet order, with the run's issues of the tab's kind.
export function mergeSheet({ tab, existingRows, issues: allIssues, runDate, siteUrl }) {
    const issues = allIssues.filter((issue) => issue.kind === tab.kind)
    const counts = { added: 0, fixed: 0, reopened: 0 }
    const rows = existingRows.map((row) => ({ ...row }))
    const rowsByKey = new Map(rows.filter((row) => row.Key).map((row) => [row.Key, row]))

    for (const issue of issues) {
        const existing = rowsByKey.get(issue.key)
        if (existing) {
            Object.assign(existing, issueValues(tab, issue, siteUrl), { 'Last found': runDate })
            // Ticked, or marked fixed by an earlier run, but found again: the fix didn't take, so it goes
            // back to To do.
            if (existing.Done || existing.Fixed) {
                Object.assign(existing, { Done: false, Fixed: '', Note: 'still found' })
                counts.reopened += 1
            }
            continue
        }
        rows.push({
            Done: false,
            ...issueValues(tab, issue, siteUrl),
            'First found': runDate,
            'Last found': runDate,
            Fixed: '',
            Note: '',
        })
        counts.added += 1
    }

    // A row the run no longer finds is fixed, whether or not the admin ticked it.
    const found = new Set(issues.map((issue) => issue.key))
    for (const [key, row] of rowsByKey) {
        if (found.has(key) || row.Fixed) continue
        row.Fixed = runDate
        counts.fixed += 1
    }

    return { rows, counts }
}
