import type { ContextMenuTargetHandler, FilterContextMenu } from '@/types/filter'
import { isPageChannel } from '@/utils/pageType'
import { VideoAuthors } from '../authors'
import { observeFeed } from '../observeFeed'

const ownerSelector = '.bili-video-card__author'
const authors = new VideoAuthors({
    work: '.bili-video-card, .feed-card',
    owner: ownerSelector,
    innerCard: '.bili-video-card',
})

export const videoFilterChannelEntry = () => observeFeed('#app', '.feed-card', ownerSelector, authors)

export const videoFilterChannelHandler: ContextMenuTargetHandler = (target) => {
    if (!isPageChannel()) return []
    const menus: FilterContextMenu[] = []
    const owner = target.closest(ownerSelector)
    if (owner) {
        const uploader = owner
            .querySelector('.bili-video-card__text:last-child')
            ?.textContent?.split(' · ')[0]
            .trim()
        authors.addAuthorMenu(menus, target, owner, uploader)
    }
    return menus
}
