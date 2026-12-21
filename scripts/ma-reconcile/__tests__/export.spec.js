import { describe, it, expect } from 'vitest'
import { parseExport } from '../export.js'

const HEADER = 'Movie,Description,Genre,Runtime (Minutes),Release Year,Release Date,Rating,Quality,Retailer,'
    + 'Purchase Date,URL,Content ID,Rotten Tomatoes Score,Rotten Tomatoes Status,Audio Format,'
    + 'HDR/Color Format,Closed Captions,Audio Language'

const PAPER_MOON = 'Paper Moon,A con man and a girl travel the dust bowl.,Comedy,102,1973,05/09/1973,PG,HD,'
    + 'Vudu,03/14/2021,https://moviesanywhere.com/movie/paper-moon-1973,0a1b2c3d4e5f60718293a4b5c6d7e8f9,'
    + '91,Certified Fresh,Stereo,SDR,Yes,English'

const NIGHT_TRAIN = 'Night Train,Strangers share a sleeper car.,Thriller,95,2019,10/04/2019,R,4K,'
    + 'Apple TV,11/30/2022,https://moviesanywhere.com/movie/night-train-2019,ffeeddccbbaa99887766554433221100,'
    + '74,Fresh,Dolby Atmos,Dolby Vision,Yes,English'

describe('parseExport', () => {
    it('reads each title row into the fields the tool needs', () => {
        const csv = [HEADER, PAPER_MOON, NIGHT_TRAIN].join('\n')

        const { rows } = parseExport(csv, '20261219_macatalog')

        expect(rows).toEqual([
            {
                contentId: '0a1b2c3d4e5f60718293a4b5c6d7e8f9',
                title: 'Paper Moon',
                year: 1973,
                runtime: 102,
                quality: 'HD',
                url: 'https://moviesanywhere.com/movie/paper-moon-1973',
                slug: 'paper-moon-1973',
            },
            {
                contentId: 'ffeeddccbbaa99887766554433221100',
                title: 'Night Train',
                year: 2019,
                runtime: 95,
                quality: '4K',
                url: 'https://moviesanywhere.com/movie/night-train-2019',
                slug: 'night-train-2019',
            },
        ])
    })

    it('keeps the columns after a description that holds commas and quotes in place', () => {
        const quoted = 'Paper Moon,"Moses, a ""Bible salesman,"" meets Addie.",Comedy,102,1973,05/09/1973,PG,HD,'
            + 'Vudu,03/14/2021,https://moviesanywhere.com/movie/paper-moon-1973,0a1b2c3d4e5f60718293a4b5c6d7e8f9,'
            + '91,Certified Fresh,Stereo,SDR,Yes,English'
        const csv = [HEADER, quoted].join('\n')

        const { rows } = parseExport(csv, '20261219_macatalog')

        expect(rows).toEqual([
            {
                contentId: '0a1b2c3d4e5f60718293a4b5c6d7e8f9',
                title: 'Paper Moon',
                year: 1973,
                runtime: 102,
                quality: 'HD',
                url: 'https://moviesanywhere.com/movie/paper-moon-1973',
                slug: 'paper-moon-1973',
            },
        ])
    })

    it('refuses an export that has a header but no titles', () => {
        expect(() => parseExport(HEADER + '\n', '20261219_macatalog')).toThrow('the export has no titles')
    })

    it('refuses an export without a Content ID column, naming the column', () => {
        const header = 'Movie,Runtime (Minutes),Release Year,Quality,URL'
        const row = 'Paper Moon,102,1973,HD,https://moviesanywhere.com/movie/paper-moon-1973'

        expect(() => parseExport([header, row].join('\n'), '20261219_macatalog')).toThrow('Content ID')
    })

    it('reads the slug of a link with a trailing slash or a query string as the bare slug', () => {
        const slashed = PAPER_MOON.replace('paper-moon-1973,', 'paper-moon-1973/,')
        const queried = NIGHT_TRAIN.replace('night-train-2019,', 'night-train-2019?ref=email,')

        const { rows } = parseExport([HEADER, slashed, queried].join('\n'), '20261219_macatalog')

        expect(rows.map((entry) => entry.slug)).toEqual(['paper-moon-1973', 'night-train-2019'])
    })

    it('refuses a title row with no Content ID, naming the title', () => {
        const blank = PAPER_MOON.replace('0a1b2c3d4e5f60718293a4b5c6d7e8f9', '')

        expect(() => parseExport([HEADER, blank].join('\n'), '20261219_macatalog')).toThrow('Paper Moon')
    })

    it('refuses an export listing one Content ID twice, naming the ID', () => {
        const twin = NIGHT_TRAIN.replace('ffeeddccbbaa99887766554433221100', '0a1b2c3d4e5f60718293a4b5c6d7e8f9')

        expect(() => parseExport([HEADER, PAPER_MOON, twin].join('\n'), '20261219_macatalog'))
            .toThrow('0a1b2c3d4e5f60718293a4b5c6d7e8f9')
    })

    it('takes the export date from the start of the file name', () => {
        const csv = [HEADER, PAPER_MOON].join('\n')

        expect(parseExport(csv, '20261219_macatalog').exportDate).toBe('2026-12-19')
    })
})
