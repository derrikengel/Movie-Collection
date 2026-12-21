// Merges a run's issues into the master sheet's rows, and converts rows to and from the Sheets grid.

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
}

function hyperlink(url, label) {
    const quote = (text) => `"${String(text).replaceAll('"', '""')}"`
    return `=HYPERLINK(${quote(url)},${quote(label)})`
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

// The sheet's column order: the given header (the sheet's own, so the admin's arrangement stands),
// then any tool column it lacks, then any other key a row carries.
function columnOrder(rows, header) {
    const columns = [...header]
    for (const column of SHEET_COLUMNS) {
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

export function gridFromRows(rows, header = []) {
    const columns = columnOrder(rows, header)
    return [columns, ...rows.map((row) => columns.map((column) => toCell(column, row[column])))]
}

function blank(value) {
    return value ?? ''
}

function editLink(issue, siteUrl) {
    if (issue.slug) return `${siteUrl}/admin/edit/${issue.slug}`
    if (issue.kind === 'Not in the collection') return `${siteUrl}/admin/add`
    return ''
}

// The tool's columns for an issue, apart from Done and the run dates.
function issueValues(issue, siteUrl) {
    return {
        Issue: issue.kind,
        Title: blank(issue.title),
        Year: blank(issue.year),
        'Collection quality': blank(issue.collectionQuality),
        'MA quality': blank(issue.maQuality),
        'MA link': blank(issue.maUrl),
        'MA ID': blank(issue.contentId),
        'Detail page': issue.slug ? `${siteUrl}/${issue.slug}` : '',
        Edit: editLink(issue, siteUrl),
        'Stored entry': blank(issue.storedEntry),
        Key: issue.key,
    }
}

// Ticking Done hides a row (sheet-on-edit.gs), and a reopened row is unticked, so every unticked row
// must show. Returns runs of them as sheet row indexes (header at 0), end exclusive.
export function openRowRanges(rows) {
    const ranges = []
    rows.forEach((row, index) => {
        if (row.Done) return
        const sheetRow = index + 1
        const last = ranges.at(-1)
        if (last && last.end === sheetRow) last.end += 1
        else ranges.push({ start: sheetRow, end: sheetRow + 1 })
    })
    return ranges
}

export function mergeSheet({ existingRows, issues, runDate, siteUrl }) {
    const counts = { added: 0, fixed: 0, reopened: 0 }
    const rows = existingRows.map((row) => ({ ...row }))
    const rowsByKey = new Map(rows.filter((row) => row.Key).map((row) => [row.Key, row]))

    for (const issue of issues) {
        const existing = rowsByKey.get(issue.key)
        if (existing) {
            Object.assign(existing, issueValues(issue, siteUrl), { 'Last found': runDate })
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
            ...issueValues(issue, siteUrl),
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
