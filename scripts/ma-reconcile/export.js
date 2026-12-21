// Reads a Movies Anywhere catalog export (the `<YYYYMMDD>_macatalog` sheet, as CSV) into the
// fields the reconcile tool needs. Other columns are ignored.
import { slugFromUrl } from './normalize.js'

// RFC 4180 CSV: fields may be wrapped in double quotes, which can hold commas, line breaks and
// doubled quotes (`""` for one `"`). Blank lines are dropped.
function parseCsv(text) {
    const records = []
    let record = []
    let field = ''
    let inQuotes = false

    const endField = () => {
        record.push(field)
        field = ''
    }
    const endRecord = () => {
        endField()
        if (record.length > 1 || record[0] !== '') records.push(record)
        record = []
    }

    for (let i = 0; i < text.length; i++) {
        const char = text[i]
        if (inQuotes) {
            if (char === '"' && text[i + 1] === '"') {
                field += '"'
                i++
            } else if (char === '"') {
                inQuotes = false
            } else {
                field += char
            }
        } else if (char === '"') {
            inQuotes = true
        } else if (char === ',') {
            endField()
        } else if (char === '\n') {
            endRecord()
        } else if (char !== '\r') {
            field += char
        }
    }
    if (field !== '' || record.length > 0) endRecord()

    return records
}

function toNumber(value) {
    return value === '' ? null : Number(value)
}

const REQUIRED_COLUMNS = ['Movie', 'Runtime (Minutes)', 'Release Year', 'Quality', 'URL', 'Content ID']

// `20261219_macatalog` (or `20261219_macatalog.csv`) → `2026-12-19`
function exportDateFrom(fileName) {
    const match = /^(\d{4})(\d{2})(\d{2})/.exec(fileName ?? '')
    if (!match) throw new Error(`the export's file name "${fileName}" doesn't start with its date (YYYYMMDD)`)
    return `${match[1]}-${match[2]}-${match[3]}`
}

export function parseExport(csvText, fileName) {
    const exportDate = exportDateFrom(fileName)
    const [header = [], ...records] = parseCsv(csvText.replace(/^\uFEFF/, ''))
    const names = header.map((name) => name.trim())
    if (names.length > 0) {
        const missing = REQUIRED_COLUMNS.filter((name) => !names.includes(name))
        if (missing.length > 0) {
            throw new Error(`the export is missing the column${missing.length > 1 ? 's' : ''} ${missing.join(', ')}`)
        }
    }
    if (records.length === 0) throw new Error('the export has no titles')

    const cell = (record, name) => (record[names.indexOf(name)] ?? '').trim()

    const rows = records.map((record) => {
        const url = cell(record, 'URL')
        return {
            contentId: cell(record, 'Content ID'),
            title: cell(record, 'Movie'),
            year: toNumber(cell(record, 'Release Year')),
            runtime: toNumber(cell(record, 'Runtime (Minutes)')),
            quality: cell(record, 'Quality'),
            url,
            slug: slugFromUrl(url) ?? '',
        }
    })

    // The Content ID keys each decision and sheet row, so a blank or repeated one would merge entries.
    const seen = new Set()
    for (const entry of rows) {
        if (!entry.contentId) throw new Error(`the export's "${entry.title}" row has no Content ID`)
        if (seen.has(entry.contentId)) throw new Error(`the export lists Content ID ${entry.contentId} twice`)
        seen.add(entry.contentId)
    }

    return { exportDate, rows }
}
