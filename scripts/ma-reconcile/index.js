// The reconcile tool's commands. Run as `npm run ma:reconcile -- <command>`.

import { existsSync } from 'node:fs'
import { mkdir, readdir, readFile, writeFile } from 'node:fs/promises'
import { basename, dirname, join, relative } from 'node:path'
import { fileURLToPath } from 'node:url'
import { readDecisions, readMovies, saveDecisions } from './data.js'
import { parseExport } from './export.js'
import {
    clearSheet,
    exportCsv,
    findNewestExport,
    fitTodoView,
    getSheetTitle,
    ISSUES_TAB,
    readSheet,
    setupSheet,
    showRows,
    SUMMARY_TAB,
    writeSheet,
} from './google.js'
import { findIssues } from './issues.js'
import { matchEntries } from './match.js'
import { gridFromRows, mergeSheet, openRowRanges, rowsFromGrid } from './sheet.js'
import { lookupCount, lookupTmdb } from './tmdb.js'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..')
const RUNS = join(ROOT, '_scratch', 'movies-anywhere-reconciliation', 'runs')
const SITE_URL = 'https://movies.derrikengel.com'
const ISSUE_KINDS = [
    'Add to Movies Anywhere',
    'Quality changed',
    'Possibly removed',
    'Missing link',
    'Not in the collection',
    'Awaiting review',
]

function requireEnv(...names) {
    const missing = names.filter((name) => !process.env[name])
    if (missing.length) {
        console.error(`Missing from .env: ${missing.join(', ')}.`)
        console.error('See the Google setup in docs/movies-anywhere-reconciliation.md.')
        process.exit(1)
    }
}

const SUPABASE_ENV = ['VITE_SUPABASE_URL', 'SUPABASE_SECRET_KEY']

function today() {
    const now = new Date()
    const pad = (n) => String(n).padStart(2, '0')
    return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`
}

function show(path) {
    return relative(ROOT, path).replaceAll('\\', '/')
}

// The newest run's folder, its saved export and the export parsed.
async function latestRun() {
    const dates = existsSync(RUNS) ? (await readdir(RUNS)).sort().reverse() : []
    for (const date of dates) {
        const folder = join(RUNS, date)
        const csv = (await readdir(folder)).find((name) => name.endsWith('.csv'))
        if (!csv) continue
        const text = await readFile(join(folder, csv), 'utf8')
        return { folder, exportName: basename(csv, '.csv'), ...parseExport(text, csv) }
    }
    throw new Error('No saved export yet. Run `npm run ma:reconcile -- match` first.')
}

// TMDB lookups are remembered per run folder, so `report` and a repeat `match` don't search again.
async function cachedLookup(folder) {
    const file = join(folder, 'tmdb-cache.json')
    const cache = existsSync(file) ? JSON.parse(await readFile(file, 'utf8')) : {}
    let cached = 0
    return {
        lookup: async (title, year) => {
            const key = `${title}|${year}`
            if (key in cache) {
                cached += 1
                return cache[key]
            }
            cache[key] = await lookupTmdb(title, year)
            return cache[key]
        },
        save: () => writeFile(file, `${JSON.stringify(cache, null, 2)}\n`),
        counts: () => ({ live: lookupCount, cached }),
    }
}

function decisionFor(row, movieId, method) {
    return {
        content_id: row.contentId,
        ma_slug: row.slug || null,
        export_title: row.title,
        export_year: row.year,
        export_quality: row.quality || null,
        movie_id: movieId,
        verdict: movieId ? 'match' : 'ignore',
        method,
        decided_at: new Date().toISOString(),
    }
}

function candidateView(movie) {
    return {
        movieId: movie.id,
        title: movie.title,
        year: movie.year,
        runtime: movie.runtime,
        maQuality: movie.maQuality,
        detail: movie.slug ? `${SITE_URL}/${movie.slug}` : null,
    }
}

// The likeliest answer: the candidate closest in year, then in runtime. No candidates means the
// TMDB lookup failed, so there is nothing to suggest.
function suggest(row, candidates) {
    const distance = (a, b) => (a == null || b == null ? 999 : Math.abs(a - b))
    const [best] = [...candidates].sort((a, b) => (
        distance(a.year, row.year) - distance(b.year, row.year)
        || distance(a.runtime, row.runtime) - distance(b.runtime, row.runtime)
    ))
    return best ? best.id : null
}

async function loadExport(args) {
    const flag = args.indexOf('--export')
    if (flag !== -1) {
        const file = args[flag + 1]
        if (!file) throw new Error('--export needs a CSV file path')
        return { name: basename(file).replace(/\.csv$/i, ''), text: await readFile(file, 'utf8') }
    }
    requireEnv('GOOGLE_SERVICE_ACCOUNT_KEY_FILE', 'MA_EXPORT_FOLDER_ID')
    const newest = await findNewestExport(process.env.MA_EXPORT_FOLDER_ID)
    if (!newest) throw new Error('No _macatalog export found in the export folder.')
    return { name: newest.name, text: await exportCsv(newest.id) }
}

const commands = {
    'check-google': async () => {
        requireEnv('GOOGLE_SERVICE_ACCOUNT_KEY_FILE', 'MA_EXPORT_FOLDER_ID', 'MA_SHEET_ID')
        const newest = await findNewestExport(process.env.MA_EXPORT_FOLDER_ID)
        console.log(`Newest export: ${newest ? newest.name : 'none found in the export folder'}`)
        console.log(`Master sheet: ${await getSheetTitle(process.env.MA_SHEET_ID)}`)
    },
    'setup-sheet': async () => {
        requireEnv('GOOGLE_SERVICE_ACCOUNT_KEY_FILE', 'MA_SHEET_ID')
        const changes = await setupSheet(process.env.MA_SHEET_ID)
        if (!changes.length) {
            console.log('The master sheet is already set up. Nothing changed.')
            return
        }
        console.log('Set up the master sheet:')
        for (const change of changes) console.log(`- ${change}`)
    },

    // Matches the newest export (or a local CSV) and saves the confident matches. Uncertain ones
    // go to review.json for the admin.
    match: async (args) => {
        requireEnv(...SUPABASE_ENV, 'VITE_TMDB_TOKEN')
        const source = await loadExport(args)
        const { exportDate, rows } = parseExport(source.text, source.name)
        const folder = join(RUNS, exportDate)
        await mkdir(folder, { recursive: true })
        await writeFile(join(folder, `${source.name}.csv`), source.text)

        const [movies, decisions] = await Promise.all([readMovies(), readDecisions()])
        const tmdb = await cachedLookup(folder)
        let results
        try {
            results = await matchEntries({ rows, movies, decisions, lookupTmdb: tmdb.lookup })
        } finally {
            await tmdb.save()
        }

        const confident = results.filter((result) => result.outcome === 'matched')
        await saveDecisions(confident.map(({ row, movieId, method }) => decisionFor(row, movieId, method)))

        const questions = results
            .filter((result) => result.outcome === 'review')
            .map(({ row, candidates }) => ({
                contentId: row.contentId,
                title: row.title,
                year: row.year,
                runtime: row.runtime,
                quality: row.quality,
                url: row.url || null,
                candidates: candidates.map(candidateView),
                suggested: suggest(row, candidates),
            }))
        const reviewFile = join(folder, 'review.json')
        const review = { exportName: source.name, exportDate, questions }
        await writeFile(reviewFile, `${JSON.stringify(review, null, 2)}\n`)

        const count = (outcome, method) => results.filter((result) => (
            result.outcome === outcome && (!method || result.method === method)
        )).length
        const { live, cached } = tmdb.counts()
        console.log(`Export ${source.name}: ${rows.length} entries`)
        console.log(`  remembered: ${count('remembered')}`)
        console.log(`  ignored (remembered): ${count('ignored')}`)
        console.log(`  matched by link: ${count('matched', 'link')}`)
        console.log(`  matched by TMDB: ${count('matched', 'tmdb')}`)
        console.log(`  matched by title: ${count('matched', 'title')}`)
        console.log(`  awaiting review: ${count('review')}`)
        console.log(`  not in the collection: ${count('none')}`)
        const total = ['remembered', 'ignored', 'matched', 'review', 'none']
            .reduce((sum, outcome) => sum + count(outcome), 0)
        console.log(`  total: ${total}`)
        console.log(`Saved ${confident.length} new matches. TMDB lookups: ${live} live, ${cached} cached.`)
        const failed = results.filter((result) => result.lookupError)
        if (failed.length > 0) {
            console.log(`TMDB lookups failed: ${failed.length}, sent to review (last error: ${failed.at(-1).lookupError})`)
        }
        console.log(`Review questions: ${questions.length}, in ${show(reviewFile)}`)
    },

    // Records one review answer: the movie the entry is, or `ignore`.
    decide: async ([contentId, answer]) => {
        requireEnv(...SUPABASE_ENV)
        if (!contentId || !answer) throw new Error('Usage: decide <contentId> <movieId|ignore>')
        const { rows } = await latestRun()
        const row = rows.find((entry) => entry.contentId === contentId)
        if (!row) throw new Error(`No entry ${contentId} in the latest export.`)
        let movieId = null
        let label = 'ignore'
        if (answer !== 'ignore') {
            const movie = (await readMovies()).find((candidate) => candidate.id === answer)
            if (!movie) throw new Error(`No movie ${answer} in the collection.`)
            movieId = movie.id
            label = `${movie.title} (${movie.year})`
        }
        await saveDecisions([decisionFor(row, movieId, 'review')])
        console.log(`Saved: "${row.title}" (${row.year}, ${row.quality}) → ${label}`)
    },

    // Works out the issues from the latest saved export and merges them into the master sheet.
    report: async () => {
        requireEnv(...SUPABASE_ENV, 'VITE_TMDB_TOKEN', 'GOOGLE_SERVICE_ACCOUNT_KEY_FILE', 'MA_SHEET_ID')
        const sheetId = process.env.MA_SHEET_ID
        const run = await latestRun()
        const [movies, decisions] = await Promise.all([readMovies(), readDecisions()])
        const tmdb = await cachedLookup(run.folder)
        let results
        try {
            results = await matchEntries({ rows: run.rows, movies, decisions, lookupTmdb: tmdb.lookup })
        } finally {
            await tmdb.save()
        }
        const issues = findIssues({ results, movies })

        const runDate = today()
        const grid = await readSheet(sheetId, ISSUES_TAB)
        const { rows, counts } = mergeSheet({
            existingRows: rowsFromGrid(grid),
            issues,
            runDate,
            siteUrl: SITE_URL,
        })
        const merged = gridFromRows(rows, grid[0] ?? [])
        await writeSheet(sheetId, `${ISSUES_TAB}!A1`, merged)
        // Empty rows read from between the issues close up, so clear what the old grid left below.
        if (grid.length > merged.length) await clearSheet(sheetId, `${ISSUES_TAB}!A${merged.length + 1}:ZZ`)
        // A reopened row is unticked, but ticking it hid it: show it again in To do.
        await showRows(sheetId, openRowRanges(rows))
        if (await fitTodoView(sheetId)) console.log('Stretched the "To do" view over every row.')

        const found = (kind) => issues.filter((issue) => issue.kind === kind).length
        const open = (kind) => rows.filter((row) => row.Issue === kind && !row.Done && !row.Fixed).length
        await writeSheet(sheetId, `${SUMMARY_TAB}!A1`, [
            ['Last run', runDate, ''],
            ['Export', run.exportName, ''],
            ['', '', ''],
            ['Issue', 'Found this run', 'Open'],
            ...ISSUE_KINDS.map((kind) => [kind, found(kind), open(kind)]),
            ['', '', ''],
            ['New rows', counts.added, ''],
            ['Marked fixed', counts.fixed, ''],
            ['Reopened', counts.reopened, ''],
        ])

        console.log(`Report for ${run.exportName}, run ${runDate}:`)
        for (const kind of ISSUE_KINDS) console.log(`  ${kind}: ${found(kind)} found, ${open(kind)} open`)
        console.log(`  new rows ${counts.added}, marked fixed ${counts.fixed}, reopened ${counts.reopened}`)
        console.log(`  sheet rows: ${rows.length}`)
    },
}

const [name, ...args] = process.argv.slice(2)
const command = commands[name]
if (!command) {
    console.error(`Usage: npm run ma:reconcile -- <${Object.keys(commands).join(' | ')}>`)
    process.exit(1)
}

try {
    await command(args)
} catch (error) {
    console.error(error.message)
    process.exit(1)
}
