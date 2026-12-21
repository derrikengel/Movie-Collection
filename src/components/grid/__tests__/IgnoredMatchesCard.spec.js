// @vitest-environment jsdom
import { describe, expect, it } from 'vitest'
import { mount } from '@vue/test-utils'
import { createMemoryHistory, createRouter } from 'vue-router'
import IgnoredMatchesCard from '@/components/grid/IgnoredMatchesCard.vue'

function makeRouter() {
    return createRouter({
        history: createMemoryHistory(),
        routes: [
            { path: '/', name: 'home', component: { template: '<div />' } },
            { path: '/user/:name/ignored', name: 'ignored', component: { template: '<div />' } },
        ],
    })
}

const ignoredSaw = { name: 'ignored', params: { name: 'derrik' }, query: { q: 'saw' } }

function mountCard(props) {
    return mount(IgnoredMatchesCard, { props, global: { plugins: [makeRouter()] } })
}

describe('IgnoredMatchesCard', () => {
    it('reads "+3 ignored movies" for three matches', () => {
        const wrapper = mountCard({ count: 3, to: ignoredSaw })

        expect(wrapper.find('a').text()).toBe('+3 ignored movies')
    })

    it('reads "+1 ignored movie" for a single match', () => {
        const wrapper = mountCard({ count: 1, to: ignoredSaw })

        expect(wrapper.find('a').text()).toBe('+1 ignored movie')
    })

    it('reads "4 ignored movies", without the plus, when it is the only result', () => {
        const wrapper = mountCard({ count: 4, to: ignoredSaw, onlyResult: true })

        expect(wrapper.find('a').text()).toBe('4 ignored movies')
    })

    it('links to the Ignored list location it was given', () => {
        const wrapper = mountCard({ count: 3, to: ignoredSaw })

        expect(wrapper.find('a').attributes('href')).toBe('/user/derrik/ignored?q=saw')
    })
})
