import { checkCards, hasReusedCards, scheduleCheck, waitForList } from '@/modules/filters/core/core'
import type { ContextMenuTargetHandler, FilterContextMenu } from '@/types/filter'
import { isPageLive } from '@/utils/pageType'
import { headerUid, registerFeed, uploaderFilter } from '../uid'

const headerCard = '#biliHeaderDynScrollCon .dynamic-all > a'

export const dynamicFilterHeaderEntry = async () => {
    let root: HTMLElement | null = null
    const refresh = scheduleCheck(() => {
        if (!root) return
        const cards = root.querySelectorAll<HTMLElement>(headerCard)
        checkCards(cards, uploaderFilter, headerUid, 'style')
    })

    registerFeed('nav', refresh)
    root = await waitForList('.right-entry')
    if (!root) return
    uploaderFilter.load(refresh)

    new MutationObserver((changes) => {
        if (uploaderFilter.isEnable || hasReusedCards(changes)) refresh()
    }).observe(root, {
        childList: true,
        subtree: true,
        attributeFilter: ['href', 'data-uid', 'data-mid'],
    })
}

export const dynamicFilterHeaderHandler: ContextMenuTargetHandler = (target) => {
    if (isPageLive() || !uploaderFilter.isEnable) return []
    const author = target.closest('.user-name')
    const card = author?.closest<HTMLElement>(headerCard)
    if (!card || !author || card.querySelector('.user-name') !== author) return []

    const menus: FilterContextMenu[] = []
    uploaderFilter.addMenu(menus, headerUid(card), author.textContent?.trim())
    return menus
}
