import { checkCards, observeList } from '@/modules/filters/core/core'
import { copySpaceLink, uidFilters, uidFromSpaceUrl } from '@/modules/filters/core/uid'
import type { ContextMenuTargetHandler, FilterContextMenu } from '@/types/filter'

const filter = uidFilters.article
const articleCard = 'div.media-list > *'
const authorLinks = (author: Element) =>
    author.matches('a') ? [author] : Array.from(author.querySelectorAll('a[href]'))

const articleUids = (card: Element) =>
    Array.from(card.querySelectorAll('.atc-author'))
        .filter((node) => (node.closest(articleCard) ?? card) === card)
        .flatMap(authorLinks)
        .map((link) => uidFromSpaceUrl(link.getAttribute('href')))
        .filter((uid): uid is string => !!uid)

export const articleFilterEntry = () =>
    observeList(filter, 'div.search-content', (root) => {
        for (const list of root.querySelectorAll('div.media-list')) {
            checkCards(list.children as HTMLCollectionOf<HTMLElement>, filter, articleUids)
        }
    })

export const articleFilterHandler: ContextMenuTargetHandler = (target: HTMLElement): FilterContextMenu[] => {
    if (location.host !== 'search.bilibili.com' || !filter.isEnable) return []

    const authorEl = target.closest('.atc-author')
    if (!authorEl) return []
    const links = authorLinks(authorEl)
    const anchor = target.closest('a[href]')
    const link = anchor && links.includes(anchor) ? anchor : authorEl.matches('a') ? authorEl : undefined
    const uid = uidFromSpaceUrl(link?.getAttribute('href'))
    if (!uid) return []

    const menus: FilterContextMenu[] = []
    const author = links.length > 1 ? link?.textContent?.trim() : authorEl.querySelector('.lh_xs')?.textContent?.trim()
    filter.addMenu(menus, uid, author)
    const card = authorEl.closest(articleCard)
    if (card) filter.addGroupMenu(menus, articleUids(card))
    menus.push(copySpaceLink(uid))
    return menus
}
