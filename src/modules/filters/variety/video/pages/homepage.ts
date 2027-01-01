import { uidFilters } from '@/modules/filters/core/uid'
import type { ContextMenuTargetHandler, FilterContextMenu } from '@/types/filter'
import { isPageHomepage } from '@/utils/pageType'
import { VideoAuthors } from '../authors'
import { observeFeed } from '../observeFeed'

const cardSelector = ':is(.feed-card, .bili-video-card.is-rcmd, .bili-feed-card)'
const ownerSelector = '.bili-video-card__info--owner'
const authors = new VideoAuthors({
    work: '.bili-video-card, .feed-card, .bili-feed-card',
    owner: ownerSelector,
    innerCard: '.bili-video-card',
})

export const videoFilterHomepageEntry = () => {
    if (location.pathname.startsWith('/index.html')) {
        const warn = () => {
            if (uidFilters.video.isEnable) {
                alert('[bili-uid-cleaner] 视频过滤在当前首页不生效\n请使用无后缀首页 https://www.bilibili.com/')
            }
        }
        if (document.readyState === 'complete') warn()
        else window.addEventListener('load', warn, { once: true })
    }
    return observeFeed('.container', cardSelector, ownerSelector, authors, true)
}

export const videoFilterHomepageHandler: ContextMenuTargetHandler = (target) => {
    if (!isPageHomepage()) return []
    const menus: FilterContextMenu[] = []
    const owner = target.closest(ownerSelector)
    if (owner) {
        const uploader = owner.querySelector('.bili-video-card__info--author')?.textContent?.trim()
        authors.addAuthorMenu(menus, target, owner, uploader)
    }
    return menus
}
