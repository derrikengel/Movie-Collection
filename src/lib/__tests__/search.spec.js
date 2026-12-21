import { describe, expect, it } from 'vitest'
import { createMovieSearch } from '@/lib/search'

const movies = [
    { title: '101 Dalmatians', search_keywords: '101 dalmatians one hundred 101dalmatians' },
    {
        title: "101 Dalmatians II: Patch's London Adventure",
        search_keywords: "101 dalmatians ii: patch's london adventure one hundred ii patchs",
    },
    {
        title: 'One Hundred and One Dalmatians',
        search_keywords: 'one hundred and dalmatians onehundredandonedalmatians 101',
    },
    { title: 'Cars', search_keywords: 'cars' },
    { title: 'Ernest Scared Stupid', search_keywords: 'ernest scared stupid ernestscaredstupid' },
]

function titlesFor(query) {
    return createMovieSearch(movies).search(query).map(r => r.item.title)
}

describe('createMovieSearch', () => {
    it('finds a keyword at the end of a long keyword list', () => {
        expect(titlesFor('101')).toContain('One Hundred and One Dalmatians')
    })

    it('finds a keyword in a long keyword list', () => {
        expect(titlesFor('hundred')).toContain("101 Dalmatians II: Patch's London Adventure")
    })

    it('still forgives a misspelling', () => {
        expect(titlesFor('dalmations')).toHaveLength(3)
    })

    it('leaves out loose fuzzy matches', () => {
        expect(titlesFor('cars')).toEqual(['Cars'])
    })
})
