import { checkCards, observeList } from '@/modules/filters/core/core'
import { copySpaceLink, uidFilters, uidFromSpaceUrl } from '@/modules/filters/core/uid'
import type { ContextMenuTargetHandler, FilterContextMenu } from '@/types/filter'
import { isPageSearch } from '@/utils/pageType'
import { VideoAuthors } from '../authors'

const soleUserLink = (container: Element | null) => {
    const links = container?.querySelectorAll('a.user-name')
    return links?.length === 1 ? links[0] : undefined
}

const userCardUid = (card: Element | null) => uidFromSpaceUrl(soleUserLink(card)?.getAttribute('href'))

const filter = uidFilters.video
const ownerSelector = '.bili-video-card__info--owner'
const authors = new VideoAuthors({
    work: '.bili-video-card, .video-list-item, .video-list > div',
    owner: ownerSelector,
    innerCard: '.bili-video-card',
    singleUid: (video) => (video.querySelector(ownerSelector) ? undefined : userCardUid(video.closest('.user-list'))),
})

export const videoFilterSearchEntry = () =>
    observeList(filter, '.search-layout', (root) => {
        const selector = ':where(.video.search-all-list, .search-page-video) .video-list > div'
        checkCards(root.querySelectorAll<HTMLElement>('.user-list'), filter, userCardUid)
        checkCards(root.querySelectorAll<HTMLElement>(selector), filter, authors.uids)
        checkCards(document.querySelectorAll<HTMLElement>('.user-list .video-list-item'), filter, authors.uids)
    })

export const videoFilterSearchHandler: ContextMenuTargetHandler = (target) => {
    if (!isPageSearch() || !filter.isEnable) return []
    const menus: FilterContextMenu[] = []
    const owner = target.closest(ownerSelector)
    if (owner) {
        const uploader = owner.querySelector('.bili-video-card__info--author')?.textContent?.trim()
        authors.addAuthorMenu(menus, target, owner, uploader)
        return menus
    }

    const info = target.closest('div.user-list .info-card')
    if (info) {
        const link = target.closest('a.user-name') ?? soleUserLink(info.closest('div.user-list'))
        const uid = uidFromSpaceUrl(link?.getAttribute('href'))
        if (uid) {
            filter.addMenu(menus, uid, link?.textContent?.trim())
            menus.push(copySpaceLink(uid))
        }
    }
    return menus
}
