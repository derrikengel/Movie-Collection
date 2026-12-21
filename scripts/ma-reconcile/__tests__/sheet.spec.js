import { describe, it, expect } from 'vitest'
import {
    mergeSheet, rowsFromGrid, gridFromRows, rowVisibility, misplacedRows, issueTab, splitIssuesRows,
    everythingGrid, summaryGrid, tabsToAdd, unmovedKeys,
} from '../sheet.js'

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

function addToMa(id, title, year) {
    return issue({
        key: `Add to Movies Anywhere|${id}`,
        movieId: id,
        slug: `${id}-${year}`,
        title,
        year,
        maUrl: `https://moviesanywhere.com/movie/${id}`,
        contentId: `${id}-id`,
    })
}

const gladiator = addToMa('gladiator-ii', 'Gladiator II', 2024)
const barbie = addToMa('barbie', 'Barbie', 2023)

// Possibly removed carries the collection's stored Movies Anywhere link, as there is no export entry.
const knivesOut = issue({
    kind: 'Possibly removed',
    key: 'Possibly removed|knives-out',
    movieId: 'knives-out',
    slug: 'knives-out-2019',
    title: 'Knives Out',
    year: 2019,
    collectionQuality: 'HD',
    maQuality: null,
    maUrl: 'https://moviesanywhere.com/movie/knives-out',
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

const pawPatrol = {
    kind: 'Not in the collection',
    key: 'Not in the collection|e5f6',
    movieId: null,
    slug: null,
    title: 'Paw Patrol: The Movie',
    year: 2021,
    collectionQuality: null,
    maQuality: 'HD',
    maUrl: 'https://moviesanywhere.com/movie/paw-patrol-the-movie',
    contentId: 'e5f6',
    storedEntry: null,
}

function merge(kind, existingRows, issues, runDate) {
    return mergeSheet({ tab: issueTab(kind), existingRows, issues, runDate, siteUrl: SITE })
}

function rowFor(rows, key) {
    return rows.find((row) => row.Key === key)
}

describe('mergeSheet on one issue tab', () => {
    it('gives a new Add to MA row only the Add to MA columns', () => {
        const { rows, counts } = merge('Add to Movies Anywhere', [], [topGun], '2027-01-12')

        expect(rows).toEqual([{
            Done: false,
            Title: 'Top Gun: Maverick',
            Year: 2022,
            'MA quality': '4K',
            'MA link': 'https://moviesanywhere.com/movie/top-gun-maverick',
            'MA ID': 'a1b2',
            'Detail page': 'https://movies.derrikengel.com/top-gun-maverick-2022',
            Edit: 'https://movies.derrikengel.com/admin/edit/top-gun-maverick-2022',
            'First found': '2027-01-12',
            'Last found': '2027-01-12',
            Fixed: '',
            Note: '',
            Key: 'Add to Movies Anywhere|top-gun',
        }])
        expect(counts).toEqual({ added: 1, fixed: 0, reopened: 0 })
    })

    it('links a Not in collection row to the add page under Add, with no Edit or Detail page', () => {
        const { rows } = merge('Not in the collection', [], [pawPatrol], '2027-01-12')

        expect(rows).toEqual([{
            Done: false,
            Title: 'Paw Patrol: The Movie',
            Year: 2021,
            'MA quality': 'HD',
            'MA link': 'https://moviesanywhere.com/movie/paw-patrol-the-movie',
            'MA ID': 'e5f6',
            Add: 'https://movies.derrikengel.com/admin/add',
            'First found': '2027-01-12',
            'Last found': '2027-01-12',
            Fixed: '',
            Note: '',
            Key: 'Not in the collection|e5f6',
        }])
    })

    it('gives a Possibly removed row its stored Movies Anywhere link and Stored entry', () => {
        const { rows } = merge('Possibly removed', [], [knivesOut], '2027-01-12')

        expect(gridFromRows(issueTab('Possibly removed'), rows)).toEqual([
            [
                'Done', 'Title', 'Year', 'Collection quality', 'Stored entry', 'MA link', 'Detail page', 'Edit',
                'First found', 'Last found', 'Fixed', 'Note', 'Key',
            ],
            [
                false, 'Knives Out', 2019, 'HD', 'link',
                '=HYPERLINK("https://moviesanywhere.com/movie/knives-out","Movies Anywhere")',
                '=HYPERLINK("https://movies.derrikengel.com/knives-out-2019","Detail page")',
                '=HYPERLINK("https://movies.derrikengel.com/admin/edit/knives-out-2019","Edit")',
                '2027-01-12', '2027-01-12', '', '', 'Possibly removed|knives-out',
            ],
        ])
    })

    it('takes only the issues of its own kind', () => {
        const { rows, counts } = merge('Add to Movies Anywhere', [], [knivesOut, topGun, dune], '2027-01-12')

        expect(rows.map((row) => row.Key)).toEqual(['Add to Movies Anywhere|top-gun'])
        expect(counts).toEqual({ added: 1, fixed: 0, reopened: 0 })
    })

    it('keeps the row of an issue still found, refreshing its values and Last found', () => {
        const january = merge('Quality changed', [], [dune], '2027-01-12').rows
        const stillHd = { ...dune, maQuality: 'HD', collectionQuality: 'SD' }

        const { rows, counts } = merge('Quality changed', january, [stillHd], '2027-03-01')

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
        const january = merge('Add to Movies Anywhere', [], [topGun, gladiator], '2027-01-12').rows

        const { rows, counts } = merge('Add to Movies Anywhere', january, [gladiator], '2027-03-01')

        expect(rowFor(rows, 'Add to Movies Anywhere|top-gun')).toMatchObject({
            Done: false,
            'Last found': '2027-01-12',
            Fixed: '2027-03-01',
        })
        expect(rowFor(rows, 'Add to Movies Anywhere|gladiator-ii').Fixed).toBe('')
        expect(counts).toEqual({ added: 0, fixed: 1, reopened: 0 })
    })

    it('unticks a ticked row the run still finds and notes it "still found"', () => {
        const january = merge('Possibly removed', [], [knivesOut], '2027-01-12').rows
        january[0].Done = true

        const { rows, counts } = merge('Possibly removed', january, [knivesOut], '2027-03-01')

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
        const january = merge('Quality changed', [], [dune], '2027-01-12').rows
        const february = merge('Quality changed', january, [], '2027-02-01').rows

        const { rows, counts } = merge('Quality changed', february, [dune], '2027-03-01')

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
        const january = merge('Add to Movies Anywhere', [], [topGun], '2027-01-12').rows
        january[0].Done = true

        const { rows, counts } = merge('Add to Movies Anywhere', january, [], '2027-03-01')

        expect(rows[0]).toMatchObject({ Done: true, Fixed: '2027-03-01', Note: '' })
        expect(counts).toEqual({ added: 0, fixed: 1, reopened: 0 })
    })

    it('never drops a row, adds new ones below, and leaves a column the admin added alone', () => {
        const january = merge('Add to Movies Anywhere', [], [topGun, barbie], '2027-01-12').rows
            .map((row) => ({ ...row, 'My notes': `checked ${row.Title}` }))

        const { rows } = merge('Add to Movies Anywhere', january, [barbie, gladiator], '2027-03-01')

        expect(rows.map((row) => [row.Title, row['My notes']])).toEqual([
            ['Top Gun: Maverick', 'checked Top Gun: Maverick'],
            ['Barbie', 'checked Barbie'],
            ['Gladiator II', undefined],
        ])
        expect(rowFor(rows, 'Add to Movies Anywhere|gladiator-ii').Done).toBe(false)
    })

    it('changes nothing when the same issues are merged twice on the same date', () => {
        const january = merge('Add to Movies Anywhere', [], [topGun, barbie], '2027-01-12').rows
        january[0].Done = true
        const first = merge('Add to Movies Anywhere', january, [barbie, gladiator], '2027-03-01')

        const second = merge('Add to Movies Anywhere', first.rows, [barbie, gladiator], '2027-03-01')

        expect(second.rows).toEqual(first.rows)
        expect(second.counts).toEqual({ added: 0, fixed: 0, reopened: 0 })
    })
})

describe('gridFromRows', () => {
    const addTab = issueTab('Add to Movies Anywhere')

    it('quotes export text that Sheets would read as a formula, a number or a quote prefix', () => {
        const formula = issue({ key: 'a', title: '=IMPORTXML("x")', contentId: '1e10' })
        const quoted = issue({ key: 'b', title: '\'Salem\'s Lot', contentId: '0012' })
        const { rows } = merge('Add to Movies Anywhere', [], [formula, quoted], '2027-01-12')

        const [header, ...body] = gridFromRows(addTab, rows)
        const cells = body.map((cells) => [cells[header.indexOf('Title')], cells[header.indexOf('MA ID')]])

        expect(cells).toEqual([
            ['\'=IMPORTXML("x")', '\'1e10'],
            ['\'\'Salem\'s Lot', '\'0012'],
        ])
    })

    it('writes the tab\'s header, then each row with links as HYPERLINK formulas and Done as a checkbox', () => {
        const { rows } = merge('Add to Movies Anywhere', [], [topGun], '2027-01-12')
        rows[0].Done = true

        expect(gridFromRows(addTab, rows)).toEqual([
            [
                'Done', 'Title', 'Year', 'MA quality', 'MA link', 'MA ID', 'Detail page', 'Edit',
                'First found', 'Last found', 'Fixed', 'Note', 'Key',
            ],
            [
                true, 'Top Gun: Maverick', 2022, '4K',
                '=HYPERLINK("https://moviesanywhere.com/movie/top-gun-maverick","Movies Anywhere")',
                'a1b2',
                '=HYPERLINK("https://movies.derrikengel.com/top-gun-maverick-2022","Detail page")',
                '=HYPERLINK("https://movies.derrikengel.com/admin/edit/top-gun-maverick-2022","Edit")',
                '2027-01-12', '2027-01-12', '', '', 'Add to Movies Anywhere|top-gun',
            ],
        ])
    })

    it('keeps the admin\'s header order and appends only the tab\'s missing tool columns', () => {
        const { rows } = merge('Add to Movies Anywhere', [], [topGun], '2027-01-12')
        const adminHeader = ['Title', 'Done', 'My notes', 'Key']

        const [header] = gridFromRows(addTab, rows, adminHeader)

        expect(header).toEqual([
            'Title', 'Done', 'My notes', 'Key',
            'Year', 'MA quality', 'MA link', 'MA ID', 'Detail page', 'Edit',
            'First found', 'Last found', 'Fixed', 'Note',
        ])
    })
})

// The Possibly removed tab as `values.get` returns it with valueRenderOption=FORMULA: checkboxes as
// booleans, numbers as numbers, links as their formulas. The admin added "My notes" between Title and Year.
const sheetGrid = [
    [
        'Done', 'Title', 'My notes', 'Year', 'Collection quality', 'Stored entry', 'MA link', 'Detail page',
        'Edit', 'First found', 'Last found', 'Fixed', 'Note', 'Key',
    ],
    [
        true, 'Knives Out', 'asked on the forum', 2019, 'HD', 'link',
        '=HYPERLINK("https://moviesanywhere.com/movie/knives-out","Movies Anywhere")',
        '=HYPERLINK("https://movies.derrikengel.com/knives-out-2019","Detail page")',
        '=HYPERLINK("https://movies.derrikengel.com/admin/edit/knives-out-2019","Edit")',
        '2027-01-12', '2027-01-12', '', '', 'Possibly removed|knives-out',
    ],
    [
        false, 'Mission: Impossible – Fallout', '', 2018, '4K', 'quality only', '',
        '=HYPERLINK("https://movies.derrikengel.com/mission-impossible-fallout-2018","Detail page")',
        '=HYPERLINK("https://movies.derrikengel.com/admin/edit/mission-impossible-fallout-2018","Edit")',
        '2027-01-12', '2027-01-12', '2027-02-01', '', 'Possibly removed|fallout',
    ],
]

describe('rowsFromGrid', () => {
    it('reads back a tab grid that gridFromRows turns into the same grid', () => {
        const rows = rowsFromGrid(sheetGrid)

        expect(gridFromRows(issueTab('Possibly removed'), rows, sheetGrid[0])).toEqual(sheetGrid)
    })

    it('gives rows the merge understands: Done ticked, and links as their URLs', () => {
        const { rows, counts } = merge('Possibly removed', rowsFromGrid(sheetGrid), [knivesOut], '2027-03-01')

        expect(rowFor(rows, 'Possibly removed|knives-out')).toMatchObject({
            Done: false,
            Note: 'still found',
            'My notes': 'asked on the forum',
            'MA link': 'https://moviesanywhere.com/movie/knives-out',
        })
        expect(rowFor(rows, 'Possibly removed|fallout')).toMatchObject({
            'MA link': '',
            Edit: 'https://movies.derrikengel.com/admin/edit/mission-impossible-fallout-2018',
            Fixed: '2027-02-01',
        })
        expect(counts).toEqual({ added: 0, fixed: 0, reopened: 1 })
    })

    it('reads a Not in collection row\'s Add link back as its URL', () => {
        const { rows } = merge('Not in the collection', [], [pawPatrol], '2027-01-12')

        const [row] = rowsFromGrid(gridFromRows(issueTab('Not in the collection'), rows))

        expect(row.Add).toBe('https://movies.derrikengel.com/admin/add')
    })

    // The Done column is checkboxes all the way down, and the API reads an empty checkbox as FALSE.
    it('skips the empty checkbox rows below the issues, but keeps a row the admin wrote in', () => {
        const [header, knivesOutRow] = sheetGrid
        const adminRow = [false, '', 'check the 4K box set']
        const rows = rowsFromGrid([header, knivesOutRow, [false], adminRow, [false], ['FALSE']])

        expect(rows.map((row) => row.Title)).toEqual(['Knives Out', ''])
        expect(rows[1]['My notes']).toBe('check the 4K box set')
    })
})

describe('rowVisibility', () => {
    // A tab opens on its to-do rows: ticked or fixed rows hide, every other row shows.
    it('hides ticked and fixed rows and shows the rest, as runs below the header row', () => {
        const rows = [
            { Done: false, Title: 'Top Gun: Maverick', Fixed: '' },
            { Done: true, Title: 'Gladiator II', Fixed: '' },
            { Done: false, Title: 'Sinners', Fixed: '2026-12-01' },
            { Done: false, Title: 'Barbie', Fixed: '' },
        ]

        // Sheet row 0 is the header, so the rows above sit at 1, 2, 3 and 4; end is exclusive.
        expect(rowVisibility(rows)).toEqual({
            show: [{ start: 1, end: 2 }, { start: 4, end: 5 }],
            hide: [{ start: 2, end: 4 }],
        })
    })

    it('shows a row the merge reopened', () => {
        const ticked = {
            Done: true,
            Title: 'Top Gun: Maverick',
            'First found': '2026-11-01',
            'Last found': '2026-11-01',
            Fixed: '2026-12-01',
            Note: '',
            Key: topGun.key,
        }
        const { rows } = merge('Add to Movies Anywhere', [ticked], [topGun], '2026-12-21')

        expect(rowVisibility(rows)).toEqual({ show: [{ start: 1, end: 2 }], hide: [] })
    })
})

describe('misplacedRows', () => {
    // A row's Key starts with its issue kind, so it says which tab the row belongs on.
    it('lists a row keyed for another kind, with the tab it belongs on', () => {
        const rows = [
            { Done: false, Title: 'Top Gun: Maverick', Key: 'Add to Movies Anywhere|top-gun' },
            { Done: false, Title: 'Dune', Key: 'Quality changed|dune' },
            { Done: true, Title: 'Barbie', Key: 'Add to Movies Anywhere|barbie' },
        ]

        expect(misplacedRows(issueTab('Add to Movies Anywhere'), rows)).toEqual([
            { row: rows[1], belongsOn: 'Quality changed' },
        ])
    })

    it('lists a row whose Key names no issue kind, with no tab, and passes over rows with no Key', () => {
        const rows = [
            { Done: false, Title: 'Heat', Key: 'Wrong kind|heat' },
            { Done: false, Title: 'check the 4K box set', Key: '' },
        ]

        expect(misplacedRows(issueTab('Add to Movies Anywhere'), rows)).toEqual([
            { row: rows[0], belongsOn: null },
        ])
    })
})

// The old Issues tab, every kind on one tab, as `values.get` returns it. Not in collection's add link
// sat in the Edit column, and the admin added "Checked on".
const OLD_HEADER = [
    'Done', 'Issue', 'Title', 'Year', 'Collection quality', 'MA quality', 'MA link', 'MA ID', 'Detail page',
    'Edit', 'Stored entry', 'First found', 'Last found', 'Fixed', 'Note', 'Checked on', 'Key',
]

const oldTopGun = [
    false, 'Add to Movies Anywhere', 'Top Gun: Maverick', 2022, '', '4K',
    '=HYPERLINK("https://moviesanywhere.com/movie/top-gun-maverick","Movies Anywhere")', 'a1b2',
    '=HYPERLINK("https://movies.derrikengel.com/top-gun-maverick-2022","Detail page")',
    '=HYPERLINK("https://movies.derrikengel.com/admin/edit/top-gun-maverick-2022","Edit")',
    '', '2027-01-12', '2027-02-01', '', '', '', 'Add to Movies Anywhere|top-gun',
]

const oldKnivesOut = [
    true, 'Possibly removed', 'Knives Out', 2019, 'HD', '', '', '',
    '=HYPERLINK("https://movies.derrikengel.com/knives-out-2019","Detail page")',
    '=HYPERLINK("https://movies.derrikengel.com/admin/edit/knives-out-2019","Edit")',
    'link', '2027-01-12', '2027-02-01', '', 'check with Paramount', 'Jan 20', 'Possibly removed|knives-out',
]

const oldPawPatrol = [
    false, 'Not in the collection', 'PAW Patrol: The Movie', 2021, '', 'HD',
    '=HYPERLINK("https://moviesanywhere.com/movie/paw-patrol-the-movie","Movies Anywhere")', 'p4w',
    '', '=HYPERLINK("https://movies.derrikengel.com/admin/add","Edit")',
    '', '2027-01-12', '2027-02-01', '', '', '', 'Not in the collection|p4w',
]

function splitOld(rows, tabRows = {}) {
    return splitIssuesRows(rowsFromGrid([OLD_HEADER, ...rows]), tabRows)
}

describe('splitIssuesRows', () => {
    it('moves each row to the tab its Key names, keeping Done, dates and Note, without the Issue column', () => {
        const tabs = splitOld([oldTopGun, oldKnivesOut])

        expect(tabs['Add to MA']).toEqual([{
            Done: false,
            Title: 'Top Gun: Maverick',
            Year: 2022,
            'MA quality': '4K',
            'MA link': 'https://moviesanywhere.com/movie/top-gun-maverick',
            'MA ID': 'a1b2',
            'Detail page': 'https://movies.derrikengel.com/top-gun-maverick-2022',
            Edit: 'https://movies.derrikengel.com/admin/edit/top-gun-maverick-2022',
            'First found': '2027-01-12',
            'Last found': '2027-02-01',
            Fixed: '',
            Note: '',
            Key: 'Add to Movies Anywhere|top-gun',
        }])
        expect(tabs['Possibly removed']).toHaveLength(1)
        expect(tabs['Possibly removed'][0]).toMatchObject({
            Done: true,
            Title: 'Knives Out',
            'Collection quality': 'HD',
            'Stored entry': 'link',
            'First found': '2027-01-12',
            Note: 'check with Paramount',
            Key: 'Possibly removed|knives-out',
        })
        expect(tabs['Possibly removed'][0]).not.toHaveProperty('Issue')
        expect(tabs['Quality changed']).toEqual([])
    })

    it('moves a Not in the collection row\'s add link from Edit to Add', () => {
        const [row] = splitOld([oldPawPatrol])['Not in collection']

        expect(row.Add).toBe('https://movies.derrikengel.com/admin/add')
        expect(row).not.toHaveProperty('Edit')
        expect(row).not.toHaveProperty('Detail page')
    })

    it('keeps an admin column only on a tab where a moved row has a value in it', () => {
        const tabs = splitOld([oldTopGun, oldKnivesOut, oldPawPatrol])

        expect(tabs['Possibly removed'][0]['Checked on']).toBe('Jan 20')
        expect(tabs['Add to MA'][0]).not.toHaveProperty('Checked on')
        expect(tabs['Not in collection'][0]).not.toHaveProperty('Checked on')
    })

    // A second attempt, after a move that wrote the tabs but stopped before deleting Issues.
    it('doesn\'t add a Key that is already on its tab', () => {
        const [alreadyMoved] = splitOld([oldTopGun])['Add to MA']

        const tabs = splitOld([oldTopGun, oldKnivesOut], { 'Add to MA': [alreadyMoved] })

        expect(tabs['Add to MA'].map((row) => row.Key)).toEqual(['Add to Movies Anywhere|top-gun'])
        expect(tabs['Possibly removed'].map((row) => row.Key)).toEqual(['Possibly removed|knives-out'])
    })

    it('stops on a row with no Key, naming its sheet row', () => {
        const typed = [false, '', 'The Holdovers', 2023]

        // The header is sheet row 1, so the third row below it is row 4.
        expect(() => splitOld([oldTopGun, oldKnivesOut, typed])).toThrow(/row 4\b/i)
    })
})

// The issue tabs after a run: Top Gun to do on Add to MA, Knives Out ticked on Possibly removed, and
// Dune found in February and gone in March, so marked fixed on March 1.
function tabsAfterRuns() {
    const addToMaRows = merge('Add to Movies Anywhere', [], [topGun], '2026-03-01').rows
    const removedRows = merge('Possibly removed', [], [knivesOut], '2026-03-01').rows
        .map((row) => ({ ...row, Done: true }))
    const february = merge('Quality changed', [], [dune], '2026-02-01').rows
    const qualityRows = merge('Quality changed', february, [], '2026-03-01').rows
    return [
        { tab: 'Add to MA', rows: addToMaRows },
        { tab: 'Quality changed', rows: qualityRows },
        { tab: 'Missing link', rows: [] },
        { tab: 'Possibly removed', rows: removedRows },
        { tab: 'Not in collection', rows: [] },
        { tab: 'Awaiting review', rows: [] },
    ]
}

// An Everything grid's body as objects keyed by its header, cells as written.
function everythingRows(grid) {
    const [header, ...body] = grid
    return body.map((cells) => Object.fromEntries(header.map((column, index) => [column, cells[index]])))
}

describe('everythingGrid', () => {
    it('lists every row of every tab, to do, ticked and fixed, each with its tab as Issue', () => {
        const grid = everythingGrid(tabsAfterRuns())

        expect(grid[0][0]).toBe('Issue')
        const rows = everythingRows(grid)
        expect(rows.map((row) => [row.Issue, row.Title])).toEqual([
            ['Add to MA', 'Top Gun: Maverick'],
            ['Quality changed', 'Dune'],
            ['Possibly removed', 'Knives Out'],
        ])
        expect(rows[1].Fixed).toBe('2026-03-01')
        expect(rows[0]['MA link']).toBe(
            '=HYPERLINK("https://moviesanywhere.com/movie/top-gun-maverick","Movies Anywhere")',
        )
    })

    it('looks Done and Note up on the row\'s tab by its Key, so a tick there shows without a run', () => {
        const [topGunRow] = everythingRows(everythingGrid(tabsAfterRuns()))

        for (const [column, cell] of [['Done', topGunRow.Done], ['Note', topGunRow.Note]]) {
            expect(cell).toMatch(/^=/)
            // The Key as a literal, so sorting Everything can't point the formula at another row.
            expect(cell).toContain('"Add to Movies Anywhere|top-gun"')
            // The tab's Key and the looked-up column are found by their header on the tab's row 1.
            expect(cell).toContain('MATCH("Key",\'Add to MA\'!1:1,0)')
            expect(cell).toContain(`MATCH("${column}",'Add to MA'!1:1,0)`)
        }
    })

    it('doubles a quote in a Key', () => {
        const [topGunRow] = tabsAfterRuns()[0].rows
        const quoted = { ...topGunRow, Key: 'Add to Movies Anywhere|say "hi"' }
        const [row] = everythingRows(everythingGrid([{ tab: 'Add to MA', rows: [quoted] }]))

        expect(row.Done).toContain('"Add to Movies Anywhere|say ""hi"""')
        expect(row.Key).toBe('Add to Movies Anywhere|say "hi"')
    })
})

describe('summaryGrid', () => {
    const sheetIds = {
        'Add to MA': 101,
        'Quality changed': 102,
        'Missing link': 103,
        'Possibly removed': 104,
        'Not in collection': 105,
        'Awaiting review': 106,
    }

    function summary(tabRows, issues = []) {
        return summaryGrid({
            runDate: '2026-03-01',
            exportName: '_macatalog_2026-03-01',
            issues,
            tabRows,
            sheetIds,
            counts: { added: 5, fixed: 2, reopened: 1 },
        })
    }

    function tabLine(grid, tab) {
        return grid.find((cells) => String(cells[0]).endsWith(`,"${tab}")`))
    }

    it('shows each tab\'s open rows, leaving out ticked and fixed ones, with a link to the tab', () => {
        const rows = Array.from({ length: 42 }, (_, index) => ({
            Done: index < 3,
            Fixed: index === 3 ? '2026-02-01' : '',
            Key: `Add to Movies Anywhere|movie-${index}`,
        }))
        const grid = summary({ 'Add to MA': rows }, [topGun, gladiator, dune])

        expect(tabLine(grid, 'Add to MA')).toEqual(['=HYPERLINK("#gid=101","Add to MA")', 2, 38])
        expect(tabLine(grid, 'Quality changed')).toEqual(['=HYPERLINK("#gid=102","Quality changed")', 1, 0])
    })

    it('shows 0 open for an empty tab', () => {
        const grid = summary({ 'Awaiting review': [] })

        expect(tabLine(grid, 'Awaiting review')).toEqual(['=HYPERLINK("#gid=106","Awaiting review")', 0, 0])
    })

    it('keeps the run lines and counts', () => {
        const grid = summary({})

        expect(grid).toContainEqual(['Last run', '2026-03-01', ''])
        expect(grid).toContainEqual(['Export', '_macatalog_2026-03-01', ''])
        expect(grid).toContainEqual(['New rows', 5, ''])
        expect(grid).toContainEqual(['Marked fixed', 2, ''])
        expect(grid).toContainEqual(['Reopened', 1, ''])
        expect(grid.filter((cells) => String(cells[0]).startsWith('=HYPERLINK("#gid='))).toHaveLength(6)
    })
})

describe('tabsToAdd', () => {
    const issueTabs = [
        'Add to MA', 'Quality changed', 'Missing link', 'Possibly removed', 'Not in collection', 'Awaiting review',
    ]

    it('places every missing tab in order: Summary, the issue tabs, Everything', () => {
        expect(tabsToAdd(['Issues', 'Summary'])).toEqual([
            { title: 'Add to MA', index: 2 },
            { title: 'Quality changed', index: 3 },
            { title: 'Missing link', index: 4 },
            { title: 'Possibly removed', index: 5 },
            { title: 'Not in collection', index: 6 },
            { title: 'Awaiting review', index: 7 },
            { title: 'Everything', index: 8 },
        ])
    })

    it('puts a recreated tab after the tab before it and leaves the admin\'s order alone', () => {
        const titles = ['Summary', 'Notes', ...issueTabs.filter((tab) => tab !== 'Missing link'), 'Everything']

        expect(tabsToAdd(titles)).toEqual([{ title: 'Missing link', index: 4 }])
    })

    it('puts Summary first when it is missing, and adds nothing when every tab is there', () => {
        expect(tabsToAdd(['Notes', ...issueTabs, 'Everything'])).toEqual([{ title: 'Summary', index: 0 }])
        expect(tabsToAdd(['Summary', ...issueTabs, 'Everything'])).toEqual([])
    })
})

describe('unmovedKeys', () => {
    const issuesRows = [
        { Key: 'Add to Movies Anywhere|top-gun' },
        { Key: 'Possibly removed|knives-out' },
    ]

    it('is empty when every moved Key is on its tab', () => {
        const tabRows = {
            'Add to MA': [{ Key: 'Add to Movies Anywhere|barbie' }, { Key: 'Add to Movies Anywhere|top-gun' }],
            'Possibly removed': [{ Key: 'Possibly removed|knives-out' }],
        }

        expect(unmovedKeys(issuesRows, tabRows)).toEqual([])
    })

    it('names each Key missing from its tab, even when it landed on another tab', () => {
        const tabRows = {
            'Add to MA': [{ Key: 'Possibly removed|knives-out' }],
        }

        expect(unmovedKeys(issuesRows, tabRows)).toEqual([
            { key: 'Add to Movies Anywhere|top-gun', tab: 'Add to MA' },
            { key: 'Possibly removed|knives-out', tab: 'Possibly removed' },
        ])
    })
})
