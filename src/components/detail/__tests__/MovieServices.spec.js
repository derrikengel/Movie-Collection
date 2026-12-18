// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { mount } from '@vue/test-utils'
import MovieServices from '@/components/detail/MovieServices.vue'

const APPLE_TV_URL = 'https://tv.apple.com/us/movie/example/umc.cmc.example'

const fallout = {
    title: 'Mission: Impossible - Fallout',
    disc_format: null,
    movie_services: [
        { id: 1, service: 'apple_tv', quality: '4K', url: APPLE_TV_URL },
        { id: 2, service: 'fandango_at_home', quality: '4K', url: null },
    ],
}

const gladiator = {
    title: 'Gladiator',
    disc_format: '4K Blu-Ray',
    movie_services: [
        { id: 3, service: 'apple_tv', quality: '4K', url: APPLE_TV_URL },
    ],
}

const sinners = {
    title: 'Sinners',
    disc_format: null,
    movie_services: [
        { id: 4, service: 'movies_anywhere', quality: '4K', url: 'https://moviesanywhere.com/movie/sinners' },
    ],
}

const noLinks = {
    title: 'Heat',
    disc_format: '4K Blu-Ray',
    movie_services: [
        { id: 5, service: 'fandango_at_home', quality: 'HD', url: null },
    ],
}

// jsdom has no Popover API. These stand-ins mark the element they were called on,
// so a test can tell which element was opened or closed.
const originalShowPopover = HTMLElement.prototype.showPopover
const originalHidePopover = HTMLElement.prototype.hidePopover

beforeEach(() => {
    HTMLElement.prototype.showPopover = function () {
        this.dataset.testOpen = 'true'
    }
    HTMLElement.prototype.hidePopover = function () {
        delete this.dataset.testOpen
    }
})

afterEach(() => {
    HTMLElement.prototype.showPopover = originalShowPopover
    HTMLElement.prototype.hidePopover = originalHidePopover
    document.body.innerHTML = ''
})

function mountServices(movie) {
    return mount(MovieServices, { props: { movie }, attachTo: document.body })
}

function findPopover(wrapper) {
    return wrapper.find('[popover]')
}

function outsidePopover(elements) {
    return elements.filter(el => !el.element.closest('[popover]'))
}

function findOtherOptionsButton(wrapper) {
    return outsidePopover(wrapper.findAll('button')).find(btn => btn.text() === 'Other watch options')
}

function findWatchNowLink(wrapper) {
    return outsidePopover(wrapper.findAll('a')).find(link => link.text().includes('Watch Now'))
}

describe('MovieServices "Other watch options"', () => {
    it('shows for Fallout, whose Fandango entry has a quality but no link', () => {
        const wrapper = mountServices(fallout)

        expect(findWatchNowLink(wrapper)).toBeDefined()
        expect(findWatchNowLink(wrapper).attributes('href')).toBe(APPLE_TV_URL)
        expect(findOtherOptionsButton(wrapper)).toBeDefined()
    })

    it('shows for Gladiator, which has one linked service plus a disc', () => {
        const wrapper = mountServices(gladiator)

        expect(findWatchNowLink(wrapper)).toBeDefined()
        expect(findWatchNowLink(wrapper).attributes('href')).toBe(APPLE_TV_URL)
        expect(findOtherOptionsButton(wrapper)).toBeDefined()
    })

    it('does not show for Sinners, whose only watch option is Movies Anywhere', () => {
        const wrapper = mountServices(sinners)

        expect(findOtherOptionsButton(wrapper)).toBeUndefined()
    })

    it('does not show when no service has a link, even with two watch options', () => {
        const wrapper = mountServices(noLinks)

        const mainButton = outsidePopover(wrapper.findAll('button'))[0]
        expect(mainButton.text()).toBe('Watch Options')
        expect(findOtherOptionsButton(wrapper)).toBeUndefined()
    })
})

describe('MovieServices accessibility', () => {
    it('names the Watch Now service for screen readers', () => {
        const wrapper = mountServices(fallout)

        const serviceImage = findWatchNowLink(wrapper).find('[role="img"]')
        expect(serviceImage.attributes('aria-label')).toBe('Apple TV')
    })

    it('labels the Watch Options dialog with its heading', () => {
        const wrapper = mountServices(fallout)

        const dialog = wrapper.find('[role="dialog"]')
        const labelId = dialog.attributes('aria-labelledby')
        expect(document.getElementById(labelId)?.textContent).toBe('Watch Options')
    })

    it('moves focus into the dialog when it opens', async () => {
        const wrapper = mountServices(fallout)

        await findOtherOptionsButton(wrapper).trigger('click')

        expect(findPopover(wrapper).attributes('data-test-open')).toBe('true')
        expect(findPopover(wrapper).element.contains(document.activeElement)).toBe(true)
    })

    it('has a close button named "Close" that closes the dialog', async () => {
        const wrapper = mountServices(fallout)
        await findOtherOptionsButton(wrapper).trigger('click')

        const closeButton = findPopover(wrapper).find('button[aria-label="Close"]')
        await closeButton.trigger('click')

        expect(findPopover(wrapper).attributes('data-test-open')).toBeUndefined()
    })

    it('returns focus to the button that opened the dialog when it closes', async () => {
        const wrapper = mountServices(fallout)
        const trigger = findOtherOptionsButton(wrapper)
        await trigger.trigger('click')

        const toggle = new Event('toggle')
        toggle.newState = 'closed'
        findPopover(wrapper).element.dispatchEvent(toggle)

        expect(document.activeElement).toBe(trigger.element)
    })
})
