// Google Drive and Sheets access for the reconcile tool, as the service account named by
// GOOGLE_SERVICE_ACCOUNT_KEY_FILE. Network only: the logic it serves lives in the pure modules.

import { readFile } from 'node:fs/promises'
import { JWT } from 'google-auth-library'
import {
    EVERYTHING_COLUMNS,
    EVERYTHING_TAB,
    gridFromRows,
    ISSUE_TABS,
    rowsFromGrid,
    rowVisibility,
    splitIssuesRows,
    SUMMARY_TAB,
    tabsToAdd,
    unmovedKeys,
} from './sheet.js'

const SCOPES = [
    'https://www.googleapis.com/auth/drive.readonly',
    'https://www.googleapis.com/auth/spreadsheets',
]
const DRIVE = 'https://www.googleapis.com/drive/v3'
const SHEETS = 'https://sheets.googleapis.com/v4/spreadsheets'

// The old tab that held every issue kind. `setup-sheet` moves its rows to the issue tabs.
export const ISSUES_TAB = 'Issues'
export { EVERYTHING_TAB, SUMMARY_TAB }

let client

export async function getAccessToken() {
    if (!client) {
        const key = JSON.parse(await readFile(process.env.GOOGLE_SERVICE_ACCOUNT_KEY_FILE, 'utf8'))
        client = new JWT({ email: key.client_email, key: key.private_key, scopes: SCOPES })
    }
    const { token } = await client.getAccessToken()
    return token
}

// Calls a Google API and returns its JSON (or text, when asked). A failure names the call and
// carries Google's own message, which says which API or share is missing.
async function google(url, { method = 'GET', body, text = false } = {}) {
    const token = await getAccessToken()
    const response = await fetch(url, {
        method,
        headers: {
            Authorization: `Bearer ${token}`,
            ...(body && { 'Content-Type': 'application/json' }),
        },
        body: body && JSON.stringify(body),
    })
    if (!response.ok) {
        const detail = await response.text()
        let message = detail
        try {
            message = JSON.parse(detail).error?.message ?? detail
        } catch {
            // Not JSON: keep the raw text.
        }
        throw new Error(`Google ${method} ${url.split('?')[0]} failed (${response.status}): ${message}`)
    }
    return text ? response.text() : response.json()
}

function query(params) {
    return new URLSearchParams(params).toString()
}

// Export names start with the export date (`20261219_macatalog`), so the newest sorts first by name.
export async function findNewestExport(folderId) {
    const q = [
        `'${folderId}' in parents`,
        `name contains '_macatalog'`,
        `mimeType = 'application/vnd.google-apps.spreadsheet'`,
        'trashed = false',
    ].join(' and ')
    const { files } = await google(`${DRIVE}/files?${query({
        q,
        orderBy: 'name desc',
        pageSize: 1,
        fields: 'files(id,name,modifiedTime)',
        supportsAllDrives: true,
        includeItemsFromAllDrives: true,
    })}`)
    return files[0] ?? null
}

// A Google Sheet exports as CSV of its first tab.
export async function exportCsv(fileId) {
    return google(`${DRIVE}/files/${fileId}/export?${query({ mimeType: 'text/csv' })}`, { text: true })
}

export async function getSheetTitle(sheetId) {
    const { properties } = await google(`${SHEETS}/${sheetId}?${query({ fields: 'properties.title' })}`)
    return properties.title
}

// `range` is A1 notation, e.g. `Issues` or `Issues!A1:P`. Returns the grid, header row first, with
// checkboxes as booleans, links as their HYPERLINK formulas and dates as shown in the sheet.
export async function readSheet(sheetId, range) {
    const { values = [] } = await google(`${SHEETS}/${sheetId}/values/${encodeURIComponent(range)}?${query({
        valueRenderOption: 'FORMULA',
        dateTimeRenderOption: 'FORMATTED_STRING',
    })}`)
    return values
}

export async function writeSheet(sheetId, range, grid) {
    return google(`${SHEETS}/${sheetId}/values/${encodeURIComponent(range)}?${query({
        valueInputOption: 'USER_ENTERED',
    })}`, { method: 'PUT', body: { range, majorDimension: 'ROWS', values: grid } })
}

// Clears values only: formatting and checkboxes stay.
export async function clearSheet(sheetId, range) {
    return google(`${SHEETS}/${sheetId}/values/${encodeURIComponent(range)}:clear`, { method: 'POST', body: {} })
}

// Every tab's name and sheetId (the `#gid=` a link to the tab uses), in tab order.
export async function listTabs(sheetId) {
    return (await getTabs(sheetId)).map(({ properties }) => ({ title: properties.title, tabId: properties.sheetId }))
}

// Shows the rows in each `show` range and hides the rows in each `hide` range on one tab, as
// `rowVisibility` gives them (row indexes, header 0, end exclusive).
export async function setRowVisibility(sheetId, tabId, { hide, show }) {
    const requests = [...hideRows(tabId, show, false), ...hideRows(tabId, hide, true)]
    if (requests.length) await batchUpdate(sheetId, requests)
}

// A tab's name quoted for A1 notation, with a range on it if given: `'Add to MA'!A1`.
export function tabRange(title, range = '') {
    const name = `'${title.replaceAll("'", "''")}'`
    return range ? `${name}!${range}` : name
}

// Every tab's properties and protected ranges, in tab order.
async function getTabs(sheetId) {
    const { sheets = [] } = await google(`${SHEETS}/${sheetId}?${query({
        fields: 'sheets(properties(sheetId,title,index,gridProperties),protectedRanges(warningOnly))',
    })}`)
    return sheets.sort((a, b) => a.properties.index - b.properties.index)
}

// Each named tab's header row and the row under it (for the header's format and Done's checkbox rule),
// and its column metadata (for Key being hidden), by tab name.
async function getTabGrids(sheetId, titles) {
    const params = new URLSearchParams({
        includeGridData: true,
        fields: 'sheets(properties.title,data('
            + 'rowData.values(userEnteredFormat.textFormat.bold,dataValidation),columnMetadata.hiddenByUser))',
    })
    for (const title of titles) params.append('ranges', tabRange(title, 'A1:ZZ2'))
    const { sheets = [] } = await google(`${SHEETS}/${sheetId}?${params}`)
    return Object.fromEntries(sheets.map((sheet) => [sheet.properties.title, sheet.data?.[0] ?? {}]))
}

async function batchUpdate(sheetId, requests) {
    return google(`${SHEETS}/${sheetId}:batchUpdate`, { method: 'POST', body: { requests } })
}

// batchUpdate requests, applied in order.

function addSheet(title, index) {
    return { addSheet: { properties: { title, index } } }
}

function deleteSheet(tabId) {
    return { deleteSheet: { sheetId: tabId } }
}

// Typing on a warning-only range still works, after a prompt that shows the description.
function addProtectedRange(tabId, description) {
    return {
        addProtectedRange: { protectedRange: { range: { sheetId: tabId }, description, warningOnly: true } },
    }
}

// Hides or shows a tab's rows in each `{ start, end }` range (row indexes, header 0, end exclusive).
function hideRows(tabId, ranges, hidden) {
    return ranges.map(({ start, end }) => ({
        updateDimensionProperties: {
            range: { sheetId: tabId, dimension: 'ROWS', startIndex: start, endIndex: end },
            properties: { hiddenByUser: hidden },
            fields: 'hiddenByUser',
        },
    }))
}

function hideColumn(tabId, index) {
    return {
        updateDimensionProperties: {
            range: { sheetId: tabId, dimension: 'COLUMNS', startIndex: index, endIndex: index + 1 },
            properties: { hiddenByUser: true },
            fields: 'hiddenByUser',
        },
    }
}

const columnLetter = (index) => String.fromCharCode(65 + index)

function headerColumn(title, header, name) {
    const index = header.indexOf(name)
    if (index === -1) throw new Error(`The ${title} header has no ${name} column`)
    return index
}

// The header row frozen and bold, and Done as checkboxes, on one tab: only the parts it lacks.
function formatTab({ sheet, grid, done, changes }) {
    const { sheetId: tabId, title } = sheet.properties
    const [headerRow, firstRow] = grid.rowData ?? []
    const requests = []
    if (sheet.properties.gridProperties?.frozenRowCount !== 1) {
        requests.push({
            updateSheetProperties: {
                properties: { sheetId: tabId, gridProperties: { frozenRowCount: 1 } },
                fields: 'gridProperties.frozenRowCount',
            },
        })
        changes.push(`froze the ${title} header row`)
    }
    if (!headerRow?.values?.[0]?.userEnteredFormat?.textFormat?.bold) {
        requests.push({
            repeatCell: {
                range: { sheetId: tabId, startRowIndex: 0, endRowIndex: 1 },
                cell: { userEnteredFormat: { textFormat: { bold: true } } },
                fields: 'userEnteredFormat.textFormat.bold',
            },
        })
        changes.push(`made the ${title} header bold`)
    }
    if (firstRow?.values?.[done]?.dataValidation?.condition?.type !== 'BOOLEAN') {
        requests.push({
            setDataValidation: {
                range: { sheetId: tabId, startRowIndex: 1, startColumnIndex: done, endColumnIndex: done + 1 },
                rule: { condition: { type: 'BOOLEAN' } },
            },
        })
        changes.push(`made Done (column ${columnLetter(done)}) checkboxes on ${title}`)
    }
    return requests
}

// The header a tab has, written first from `columns` if the tab is empty: once it exists it is the
// admin's arrangement.
async function ensureHeader(sheetId, title, columns, changes) {
    const [header = []] = await readSheet(sheetId, tabRange(title, '1:1'))
    if (header.length) return header
    await writeSheet(sheetId, tabRange(title, 'A1'), [columns])
    changes.push(`wrote the ${title} header`)
    return columns
}

// Formats the master sheet and moves the old Issues tab's rows onto the issue tabs. Each part is
// applied only when missing, so a second run changes nothing. Returns `{ changes, moves }`: a
// description of each change made, and per issue tab the rows moved off Issues and the ones already
// there from an earlier attempt (`moves` is empty when there was no Issues tab).
export async function setupSheet(sheetId) {
    const changes = []
    let sheets = await getTabs(sheetId)
    const find = (title) => sheets.find((sheet) => sheet.properties.title === title)

    // The Issues tab is read and split before anything changes, so a row it can't move (no Key) stops
    // the setup with the sheet as it was.
    let move = null
    if (find(ISSUES_TAB)) {
        const issuesRows = rowsFromGrid(await readSheet(sheetId, tabRange(ISSUES_TAB)))
        const grids = {}
        const before = {}
        for (const { tab } of ISSUE_TABS) {
            grids[tab] = find(tab) ? await readSheet(sheetId, tabRange(tab)) : []
            before[tab] = rowsFromGrid(grids[tab])
        }
        move = { issuesRows, grids, before, after: splitIssuesRows(issuesRows, before) }
    }

    // Missing tabs, each at its place in the tool's order. A new spreadsheet's lone, empty Sheet1
    // becomes Summary rather than being left beside it.
    const tabRequests = []
    let titles = sheets.map((sheet) => sheet.properties.title)
    const [only] = sheets
    if (sheets.length === 1 && titles[0] === 'Sheet1' && !(await readSheet(sheetId, 'Sheet1')).length) {
        tabRequests.push({
            updateSheetProperties: {
                properties: { sheetId: only.properties.sheetId, title: SUMMARY_TAB },
                fields: 'title',
            },
        })
        titles = [SUMMARY_TAB]
        changes.push(`renamed the empty Sheet1 tab to ${SUMMARY_TAB}`)
    }
    for (const { title, index } of tabsToAdd(titles)) {
        tabRequests.push(addSheet(title, index))
        changes.push(`added the ${title} tab`)
    }
    if (tabRequests.length) {
        await batchUpdate(sheetId, tabRequests)
        sheets = await getTabs(sheetId)
    }

    // Each issue tab: header, frozen and bold, Done checkboxes, Key hidden.
    const grids = await getTabGrids(sheetId, [...ISSUE_TABS.map(({ tab }) => tab), EVERYTHING_TAB])
    const headers = {}
    const formats = []
    for (const { tab, columns } of ISSUE_TABS) {
        const header = await ensureHeader(sheetId, tab, columns, changes)
        headers[tab] = header
        const sheet = find(tab)
        const done = headerColumn(tab, header, 'Done')
        formats.push(...formatTab({ sheet, grid: grids[tab], done, changes }))
        const key = headerColumn(tab, header, 'Key')
        if (!grids[tab].columnMetadata?.[key]?.hiddenByUser) {
            formats.push(hideColumn(sheet.properties.sheetId, key))
            changes.push(`hid Key (column ${columnLetter(key)}) on ${tab}`)
        }
    }

    // Everything: rewritten by each run, so Done is checkboxes over the run's formulas and typing on it
    // warns that changes belong on the issue tabs.
    const everything = find(EVERYTHING_TAB)
    const everythingHeader = await ensureHeader(sheetId, EVERYTHING_TAB, EVERYTHING_COLUMNS, changes)
    formats.push(...formatTab({
        sheet: everything,
        grid: grids[EVERYTHING_TAB],
        done: headerColumn(EVERYTHING_TAB, everythingHeader, 'Done'),
        changes,
    }))
    if (!everything.protectedRanges?.some((range) => range.warningOnly)) {
        formats.push(addProtectedRange(
            everything.properties.sheetId,
            'Everything is rewritten by each run. Tick rows and write Notes on the issue tabs.',
        ))
        changes.push(`made ${EVERYTHING_TAB} warn on edits`)
    }
    if (formats.length) await batchUpdate(sheetId, formats)

    if (!move) return { changes, moves: [] }
    return { changes, moves: await moveIssues(sheetId, { ...move, headers, find }) }
}

// Writes each issue tab with the Issues rows added, reads every tab back to check each moved Key is on
// its tab, shows each tab's open rows and hides the rest, and only then deletes the Issues tab.
async function moveIssues(sheetId, { issuesRows, grids, before, after, headers, find }) {
    for (const tab of ISSUE_TABS) {
        const rows = after[tab.tab]
        if (!rows.length) continue
        const grid = gridFromRows(tab, rows, headers[tab.tab])
        await writeSheet(sheetId, tabRange(tab.tab, 'A1'), grid)
        // Empty rows read from between the rows close up, so clear what the old grid left below.
        if (grids[tab.tab].length > grid.length) {
            await clearSheet(sheetId, tabRange(tab.tab, `A${grid.length + 1}:ZZ`))
        }
    }

    const readBack = {}
    for (const { tab } of ISSUE_TABS) readBack[tab] = rowsFromGrid(await readSheet(sheetId, tabRange(tab)))
    const missing = unmovedKeys(issuesRows, readBack)
    if (missing.length) {
        const list = missing.slice(0, 5).map(({ key, tab }) => `"${key}" on ${tab}`).join(', ')
        throw new Error(`${missing.length} Issues rows weren't found on their tabs after the move (${list}). `
            + `The ${ISSUES_TAB} tab was kept. Run setup-sheet again; rows already moved aren't added twice.`)
    }

    const requests = []
    for (const { tab } of ISSUE_TABS) {
        const tabId = find(tab).properties.sheetId
        const { hide, show } = rowVisibility(readBack[tab])
        requests.push(...hideRows(tabId, show, false), ...hideRows(tabId, hide, true))
    }
    requests.push(deleteSheet(find(ISSUES_TAB).properties.sheetId))
    await batchUpdate(sheetId, requests)

    return ISSUE_TABS.map(({ kind, tab }) => {
        const moved = after[tab].length - before[tab].length
        const ofKind = issuesRows.filter((row) => row.Key.split('|')[0] === kind).length
        return { tab, moved, alreadyThere: ofKind - moved }
    })
}
