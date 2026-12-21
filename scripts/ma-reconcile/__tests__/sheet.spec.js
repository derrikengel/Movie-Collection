import { describe, it, expect } from 'vitest'
import { mergeSheet, rowsFromGrid, gridFromRows, openRowRanges } from '../sheet.js'

const SITE = 'https://movies.derrikengel.com'

// A `findIssues` issue, as issues.js returns it.
function issue(overrides) {
    return {
        kind: 'Add to Movies Anywhere',
        key: 'Add to Movies Anywhere|top-gun',
        movieId: 'top-gun',
        slug: 'top-gun-maverick-2022',
        title: 'Top Gun: Maverick',
        year: 2022,
        collectionQuality: null,
        maQuality: '4K',
        maUrl: 'https://moviesanywhere.com/movie/top-gun-maverick',
        contentId: 'a1b2',
        storedEntry: null,
        ...overrides,
    }
}

const topGun = issue()

const knivesOut = issue({
    kind: 'Possibly removed',
    key: 'Possibly removed|knives-out',
    movieId: 'knives-out',
    slug: 'knives-out-2019',
    title: 'Knives Out',
    year: 2019,
    collectionQuality: 'HD',
    maQuality: null,
    maUrl: null,
    contentId: null,
    storedEntry: 'link',
})

const dune = issue({
    kind: 'Quality changed',
    key: 'Quality changed|dune',
    movieId: 'dune',
    slug: 'dune-2021',
    title: 'Dune',
    year: 2021,
    collectionQuality: 'HD',
    maQuality: '4K',
    maUrl: 'https://moviesanywhere.com/movie/dune',
    contentId: 'c3d4',
    storedEntry: 'quality only',
})

function merge(existingRows, issues, runDate) {
    return mergeSheet({ existingRows, issues, runDate, siteUrl: SITE })
}

function rowFor(rows, key) {
    return rows.find((row) => row.Key === key)
}

describe('mergeSheet', () => {
    it('adds one unticked row with both links for a new issue on an empty sheet', () => {
        const { rows, counts } = merge([], [topGun], '2027-01-12')

        expect(rows).toEqual([{
            Done: false,
            Issue: 'Add to Movies Anywhere',
            Title: 'Top Gun: Maverick',
            Year: 2022,
            'Collection quality': '',
            'MA quality': '4K',
            'MA link': 'https://moviesanywhere.com/movie/top-gun-maverick',
            'MA ID': 'a1b2',
            'Detail page': 'https://movies.derrikengel.com/top-gun-maverick-2022',
            Edit: 'https://movies.derrikengel.com/admin/edit/top-gun-maverick-2022',
            'Stored entry': '',
            'First found': '2027-01-12',
            'Last found': '2027-01-12',
            Fixed: '',
            Note: '',
            Key: 'Add to Movies Anywhere|top-gun',
        }])
        expect(counts).toEqual({ added: 1, fixed: 0, reopened: 0 })
    })

    it('links Not in the collection to the add page and leaves its movie cells blank', () => {
        const notInCollection = {
            kind: 'Not in the collection',
            key: 'Not in the collection|e5f6',
            movieId: null,
            slug: null,
            title: '101 Dalmatians',
            year: 1996,
            collectionQuality: null,
            maQuality: 'HD',
            maUrl: '',
            contentId: 'e5f6',
            storedEntry: null,
        }

        const { rows } = merge([], [notInCollection], '2027-01-12')

        expect(rows[0]).toMatchObject({
            Title: '101 Dalmatians',
            Year: 1996,
            'Collection quality': '',
            'MA link': '',
            'Detail page': '',
            Edit: 'https://movies.derrikengel.com/admin/add',
            'Stored entry': '',
        })
    })

    it('keeps the row of an issue still found, refreshing its values and Last found', () => {
        const january = merge([], [dune], '2027-01-12').rows
        const stillHd = { ...dune, maQuality: 'HD', collectionQuality: 'SD' }

        const { rows, counts } = merge(january, [stillHd], '2027-03-01')

        expect(rows).toHaveLength(1)
        expect(rows[0]).toMatchObject({
            Done: false,
            'Collection quality': 'SD',
            'MA quality': 'HD',
            'First found': '2027-01-12',
            'Last found': '2027-03-01',
            Fixed: '',
        })
        expect(counts).toEqual({ added: 0, fixed: 0, reopened: 0 })
    })

    it('marks an open row fixed on the run date when its issue is no longer found', () => {
        const january = merge([], [dune, topGun], '2027-01-12').rows

        const { rows, counts } = merge(january, [topGun], '2027-03-01')

        expect(rowFor(rows, 'Quality changed|dune')).toMatchObject({
            Done: false,
            'Last found': '2027-01-12',
            Fixed: '2027-03-01',
        })
        expect(rowFor(rows, 'Add to Movies Anywhere|top-gun').Fixed).toBe('')
        expect(counts).toEqual({ added: 0, fixed: 1, reopened: 0 })
    })

    it('unticks a ticked row the run still finds and notes it "still found"', () => {
        const january = merge([], [knivesOut], '2027-01-12').rows
        january[0].Done = true

        const { rows, counts } = merge(january, [knivesOut], '2027-03-01')

        expect(rows).toHaveLength(1)
        expect(rows[0]).toMatchObject({
            Done: false,
            Note: 'still found',
            'Last found': '2027-03-01',
            Fixed: '',
        })
        expect(counts).toEqual({ added: 0, fixed: 0, reopened: 1 })
    })

    it('reopens a row an earlier run marked fixed when its issue comes back', () => {
        const january = merge([], [dune], '2027-01-12').rows
        const february = merge(january, [], '2027-02-01').rows

        const { rows, counts } = merge(february, [dune], '2027-03-01')

        expect(rows).toHaveLength(1)
        expect(rows[0]).toMatchObject({
            Done: false,
            Note: 'still found',
            'Last found': '2027-03-01',
            Fixed: '',
        })
        expect(counts).toEqual({ added: 0, fixed: 0, reopened: 1 })
    })

    it('keeps a ticked row ticked and sets Fixed when its issue is no longer found', () => {
        const january = merge([], [topGun], '2027-01-12').rows
        january[0].Done = true

        const { rows, counts } = merge(january, [], '2027-03-01')

        expect(rows[0]).toMatchObject({ Done: true, Fixed: '2027-03-01', Note: '' })
        expect(counts).toEqual({ added: 0, fixed: 1, reopened: 0 })
    })

    it('never drops a row, and leaves a column the admin added alone', () => {
        const january = merge([], [topGun, dune, knivesOut], '2027-01-12').rows
            .map((row) => ({ ...row, 'My notes': `checked ${row.Title}` }))
        const gladiator = issue({
            key: 'Add to Movies Anywhere|gladiator-ii',
            movieId: 'gladiator-ii',
            slug: 'gladiator-ii-2024',
            title: 'Gladiator II',
            year: 2024,
        })

        const { rows } = merge(january, [dune, gladiator], '2027-03-01')

        expect(rows.map((row) => [row.Title, row['My notes']])).toEqual([
            ['Top Gun: Maverick', 'checked Top Gun: Maverick'],
            ['Dune', 'checked Dune'],
            ['Knives Out', 'checked Knives Out'],
            ['Gladiator II', undefined],
        ])
        expect(rowFor(rows, 'Add to Movies Anywhere|gladiator-ii').Done).toBe(false)
    })

    it('changes nothing when the same issues are merged twice on the same date', () => {
        const january = merge([], [topGun, dune], '2027-01-12').rows
        january[0].Done = true
        const first = merge(january, [dune, knivesOut], '2027-03-01')

        const second = merge(first.rows, [dune, knivesOut], '2027-03-01')

        expect(second.rows).toEqual(first.rows)
        expect(second.counts).toEqual({ added: 0, fixed: 0, reopened: 0 })
    })
})

describe('gridFromRows', () => {
    it('quotes export text that Sheets would read as a formula, a number or a quote prefix', () => {
        const formula = issue({ key: 'a', title: '=IMPORTXML("x")', contentId: '1e10' })
        const quoted = issue({ key: 'b', title: '\'Salem\'s Lot', contentId: '0012' })
        const { rows } = merge([], [formula, quoted], '2027-01-12')

        const [header, ...body] = gridFromRows(rows)
        const cells = body.map((cells) => [cells[header.indexOf('Title')], cells[header.indexOf('MA ID')]])

        expect(cells).toEqual([
            ['\'=IMPORTXML("x")', '\'1e10'],
            ['\'\'Salem\'s Lot', '\'0012'],
        ])
    })


    it('writes a header row, then each row with links as HYPERLINK formulas and Done as a checkbox', () => {
        const { rows } = merge([], [knivesOut, topGun], '2027-01-12')
        rows[0].Done = true

        expect(gridFromRows(rows)).toEqual([
            [
                'Done', 'Issue', 'Title', 'Year', 'Collection quality', 'MA quality', 'MA link', 'MA ID',
                'Detail page', 'Edit', 'Stored entry', 'First found', 'Last found', 'Fixed', 'Note', 'Key',
            ],
            [
                true, 'Possibly removed', 'Knives Out', 2019, 'HD', '', '', '',
                '=HYPERLINK("https://movies.derrikengel.com/knives-out-2019","Detail page")',
                '=HYPERLINK("https://movies.derrikengel.com/admin/edit/knives-out-2019","Edit")',
                'link', '2027-01-12', '2027-01-12', '', '', 'Possibly removed|knives-out',
            ],
            [
                false, 'Add to Movies Anywhere', 'Top Gun: Maverick', 2022, '', '4K',
                '=HYPERLINK("https://moviesanywhere.com/movie/top-gun-maverick","Movies Anywhere")',
                'a1b2',
                '=HYPERLINK("https://movies.derrikengel.com/top-gun-maverick-2022","Detail page")',
                '=HYPERLINK("https://movies.derrikengel.com/admin/edit/top-gun-maverick-2022","Edit")',
                '', '2027-01-12', '2027-01-12', '', '', 'Add to Movies Anywhere|top-gun',
            ],
        ])
    })
})

// The Issues tab as `values.get` returns it with valueRenderOption=FORMULA: checkboxes as booleans,
// numbers as numbers, links as their formulas. The admin added "My notes" between Title and Year.
const sheetGrid = [
    [
        'Done', 'Issue', 'Title', 'My notes', 'Year', 'Collection quality', 'MA quality', 'MA link',
        'MA ID', 'Detail page', 'Edit', 'Stored entry', 'First found', 'Last found', 'Fixed', 'Note', 'Key',
    ],
    [
        true, 'Possibly removed', 'Knives Out', 'asked on the forum', 2019, 'HD', '', '', '',
        '=HYPERLINK("https://movies.derrikengel.com/knives-out-2019","Detail page")',
        '=HYPERLINK("https://movies.derrikengel.com/admin/edit/knives-out-2019","Edit")',
        'link', '2027-01-12', '2027-01-12', '', '', 'Possibly removed|knives-out',
    ],
    [
        false, 'Not in the collection', '101 Dalmatians', '', 1996, '', 'HD',
        '=HYPERLINK("https://moviesanywhere.com/movie/101-dalmatians-1996","Movies Anywhere")',
        'e5f6', '', '=HYPERLINK("https://movies.derrikengel.com/admin/add","Edit")',
        '', '2027-01-12', '2027-01-12', '2027-02-01', '', 'Not in the collection|e5f6',
    ],
]

describe('rowsFromGrid', () => {
    it('reads back a sheet grid that gridFromRows turns into the same grid', () => {
        const rows = rowsFromGrid(sheetGrid)

        expect(gridFromRows(rows, sheetGrid[0])).toEqual(sheetGrid)
    })

    it('gives rows the merge understands: Done ticked, and links as their URLs', () => {
        const { rows, counts } = merge(rowsFromGrid(sheetGrid), [knivesOut], '2027-03-01')

        expect(rowFor(rows, 'Possibly removed|knives-out')).toMatchObject({
            Done: false,
            Note: 'still found',
            'My notes': 'asked on the forum',
        })
        expect(rowFor(rows, 'Not in the collection|e5f6')).toMatchObject({
            'MA link': 'https://moviesanywhere.com/movie/101-dalmatians-1996',
            Edit: 'https://movies.derrikengel.com/admin/add',
            Fixed: '2027-02-01',
        })
        expect(counts).toEqual({ added: 0, fixed: 0, reopened: 1 })
    })

    // The Done column is checkboxes all the way down, and the API reads an empty checkbox as FALSE.
    it('skips the empty checkbox rows below the issues, but keeps a row the admin wrote in', () => {
        const [header, knivesOutRow] = sheetGrid
        const adminRow = [false, '', '', 'check the 4K box set']
        const rows = rowsFromGrid([header, knivesOutRow, [false], adminRow, [false], ['FALSE']])

        expect(rows.map((row) => row.Title)).toEqual(['Knives Out', ''])
        expect(rows[1]['My notes']).toBe('check the 4K box set')
    })
})

describe('openRowRanges', () => {
    // Ticking Done hides a row (sheet-on-edit.gs). A row the run reopens is unticked, so it must show again.
    it('gives the sheet rows of every unticked row, as runs below the header row', () => {
        const rows = [
            { Done: false, Title: 'Snatch' },
            { Done: false, Title: 'Joker' },
            { Done: true, Title: 'Heat' },
            { Done: false, Title: 'Fargo' },
        ]

        // Sheet row 0 is the header, so the rows above sit at 1, 2, 3 and 4; end is exclusive.
        expect(openRowRanges(rows)).toEqual([{ start: 1, end: 3 }, { start: 4, end: 5 }])
    })

    it('gives nothing when every row is ticked', () => {
        expect(openRowRanges([{ Done: true }, { Done: true }])).toEqual([])
    })
})
