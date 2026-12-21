// Google Drive and Sheets access for the reconcile tool, as the service account named by
// GOOGLE_SERVICE_ACCOUNT_KEY_FILE. Network only: the logic it serves lives in the pure modules.

import { readFile } from 'node:fs/promises'
import { JWT } from 'google-auth-library'
import { SHEET_COLUMNS } from './sheet.js'

const SCOPES = [
    'https://www.googleapis.com/auth/drive.readonly',
    'https://www.googleapis.com/auth/spreadsheets',
]
const DRIVE = 'https://www.googleapis.com/drive/v3'
const SHEETS = 'https://sheets.googleapis.com/v4/spreadsheets'

export const ISSUES_TAB = 'Issues'
export const SUMMARY_TAB = 'Summary'
const TODO_VIEW = 'To do'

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

// Google fixes a filter view's range to the tab's size when the view is made, so rows a report adds
// past it would never show in To do. Stretches the view over every row. Returns true if it changed.
export async function fitTodoView(sheetId) {
    const issues = (await getTabs(sheetId)).find((sheet) => sheet.properties.title === ISSUES_TAB)
    const view = issues?.filterViews?.find((filterView) => filterView.title === TODO_VIEW)
    const rowCount = issues?.properties.gridProperties?.rowCount
    if (!view || !rowCount || (view.range.endRowIndex ?? Infinity) >= rowCount) return false
    await batchUpdate(sheetId, [{
        updateFilterView: {
            filter: { filterViewId: view.filterViewId, range: { ...view.range, endRowIndex: rowCount } },
            fields: 'range',
        },
    }])
    return true
}

// Unhides the Issues tab's rows in each `{ start, end }` range (row indexes, end exclusive).
export async function showRows(sheetId, ranges) {
    if (!ranges.length) return
    const issues = (await getTabs(sheetId)).find((sheet) => sheet.properties.title === ISSUES_TAB)
    await batchUpdate(sheetId, ranges.map(({ start, end }) => ({
        updateDimensionProperties: {
            range: { sheetId: issues.properties.sheetId, dimension: 'ROWS', startIndex: start, endIndex: end },
            properties: { hiddenByUser: false },
            fields: 'hiddenByUser',
        },
    })))
}

// Every tab's properties and filter views.
async function getTabs(sheetId) {
    const { sheets = [] } = await google(`${SHEETS}/${sheetId}?${query({
        fields: 'sheets(properties(sheetId,title,index,gridProperties),filterViews)',
    })}`)
    return sheets
}

// The Issues tab's header row and the row under it (for the header's format and Done's checkbox
// rule), and its column metadata (for Key being hidden).
async function getIssuesGrid(sheetId) {
    const { sheets = [] } = await google(`${SHEETS}/${sheetId}?${query({
        includeGridData: true,
        ranges: `${ISSUES_TAB}!A1:Z2`,
        fields: 'sheets.data(rowData.values(userEnteredFormat.textFormat.bold,dataValidation),'
            + 'columnMetadata.hiddenByUser)',
    })}`)
    return sheets[0]?.data?.[0] ?? {}
}

async function batchUpdate(sheetId, requests) {
    return google(`${SHEETS}/${sheetId}:batchUpdate`, { method: 'POST', body: { requests } })
}

const columnLetter = (index) => String.fromCharCode(65 + index)

// One-time formatting of the master sheet. Each part is applied only when missing, so a second run
// changes nothing. Returns a description of each change made.
export async function setupSheet(sheetId) {
    const changes = []
    let sheets = await getTabs(sheetId)
    const find = (title) => sheets.find((sheet) => sheet.properties.title === title)

    const tabs = []
    // A new spreadsheet's lone, empty Sheet1 becomes Issues rather than being left beside it.
    const [only] = sheets
    if (!find(ISSUES_TAB) && sheets.length === 1 && only.properties.title === 'Sheet1'
        && !(await readSheet(sheetId, 'Sheet1')).length) {
        tabs.push({
            updateSheetProperties: {
                properties: { sheetId: only.properties.sheetId, title: ISSUES_TAB },
                fields: 'title',
            },
        })
        changes.push(`renamed the empty Sheet1 tab to ${ISSUES_TAB}`)
    }
    for (const title of [ISSUES_TAB, SUMMARY_TAB]) {
        if (find(title) || (title === ISSUES_TAB && tabs.length)) continue
        tabs.push({ addSheet: { properties: { title } } })
        changes.push(`added the ${title} tab`)
    }
    if (tabs.length) {
        await batchUpdate(sheetId, tabs)
        sheets = await getTabs(sheetId)
    }

    // The header is written only on an empty tab: once it exists it is the admin's arrangement.
    let [header = []] = await readSheet(sheetId, `${ISSUES_TAB}!1:1`)
    if (!header.length) {
        header = SHEET_COLUMNS
        await writeSheet(sheetId, `${ISSUES_TAB}!A1`, [header])
        changes.push('wrote the Issues header')
    }
    const column = (name) => {
        const index = header.indexOf(name)
        if (index === -1) throw new Error(`The Issues header has no ${name} column`)
        return index
    }
    const done = column('Done')
    const fixed = column('Fixed')
    const key = column('Key')

    const issues = find(ISSUES_TAB)
    const tabId = issues.properties.sheetId
    const data = await getIssuesGrid(sheetId)
    const [headerRow, firstRow] = data.rowData ?? []
    const requests = []

    if (issues.properties.gridProperties?.frozenRowCount !== 1) {
        requests.push({
            updateSheetProperties: {
                properties: { sheetId: tabId, gridProperties: { frozenRowCount: 1 } },
                fields: 'gridProperties.frozenRowCount',
            },
        })
        changes.push('froze the header row')
    }

    if (!headerRow?.values?.[0]?.userEnteredFormat?.textFormat?.bold) {
        requests.push({
            repeatCell: {
                range: { sheetId: tabId, startRowIndex: 0, endRowIndex: 1 },
                cell: { userEnteredFormat: { textFormat: { bold: true } } },
                fields: 'userEnteredFormat.textFormat.bold',
            },
        })
        changes.push('made the header bold')
    }

    if (firstRow?.values?.[done]?.dataValidation?.condition?.type !== 'BOOLEAN') {
        requests.push({
            setDataValidation: {
                range: { sheetId: tabId, startRowIndex: 1, startColumnIndex: done, endColumnIndex: done + 1 },
                rule: { condition: { type: 'BOOLEAN' } },
            },
        })
        changes.push(`made Done (column ${columnLetter(done)}) checkboxes`)
    }

    if (!data.columnMetadata?.[key]?.hiddenByUser) {
        requests.push({
            updateDimensionProperties: {
                range: { sheetId: tabId, dimension: 'COLUMNS', startIndex: key, endIndex: key + 1 },
                properties: { hiddenByUser: true },
                fields: 'hiddenByUser',
            },
        })
        changes.push(`hid Key (column ${columnLetter(key)})`)
    }

    if (!issues.filterViews?.some((view) => view.title === TODO_VIEW)) {
        requests.push({
            addFilterView: {
                filter: {
                    title: TODO_VIEW,
                    range: { sheetId: tabId },
                    filterSpecs: [
                        { columnIndex: done, filterCriteria: { hiddenValues: ['TRUE'] } },
                        { columnIndex: fixed, filterCriteria: { condition: { type: 'BLANK' } } },
                    ],
                },
            },
        })
        changes.push(`added the "${TODO_VIEW}" filter view`)
    }

    if (requests.length) await batchUpdate(sheetId, requests)
    return changes
}
