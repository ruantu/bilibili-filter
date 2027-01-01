import config from '@/config'
import { checkCards, hasReusedCards, scheduleCheck, waitForList } from '@/modules/filters/core/core'
import type { ContextMenuTargetHandler, FilterContextMenu } from '@/types/filter'
import { isPageDynamic } from '@/utils/pageType'
import { dynamicUid, publisherTitle, registerFeed, uploaderFilter } from '../uid'

const row = '.bili-dyn-list__item'

export const dynamicFilterDynamicEntry = async () => {
    let root: HTMLElement | null = null
    let allPublishers = false
    const refresh = scheduleCheck((incremental) => {
        if (!root) return
        const all = !!root.querySelector('.bili-dyn-list-tabs')
        let selector = row
        if (incremental && all === allPublishers) selector += `:not([${config.filterVisitSign}])`
        allPublishers = all

        const cards = root.querySelectorAll<HTMLElement>(selector)
        checkCards(cards, uploaderFilter, (card) =>
            all && card.querySelector('.bili-dyn-item__body, .bili-dyn-item__header') ? dynamicUid(card) : undefined,
        )
    })

    registerFeed('all', refresh)
    root = await waitForList('.bili-dyn-home--member')
    if (!root) return
    uploaderFilter.load(refresh)

    new MutationObserver((changes) => {
        if (!uploaderFilter.isEnable) {
            if (hasReusedCards(changes)) refresh()
            return
        }
        for (const { target, addedNodes } of changes) {
            if (target instanceof Element && !target.closest('.bili-dyn-content')) {
                target.closest(row)?.removeAttribute(config.filterVisitSign)
            }
            for (const node of addedNodes ?? []) {
                if (!(node instanceof Element)) continue
                if (node.matches(row)) node.removeAttribute(config.filterVisitSign)
                const visited = node.querySelectorAll(`${row}[${config.filterVisitSign}]`)
                for (const card of visited) card.removeAttribute(config.filterVisitSign)
            }
        }
        refresh(true)
    }).observe(root, {
        childList: true,
        subtree: true,
        attributeFilter: ['href', 'data-uid', 'data-mid', 'data-did'],
    })
}

export const dynamicFilterDynamicHandler: ContextMenuTargetHandler = (target: HTMLElement): FilterContextMenu[] => {
    if (!isPageDynamic() || !uploaderFilter.isEnable) return []

    const menus: FilterContextMenu[] = []
    const title = target.closest('.bili-dyn-title__text')
    const card = title?.closest<HTMLElement>(row)
    if (card && title && title === publisherTitle(card)) {
        uploaderFilter.addMenu(menus, dynamicUid(card), title.textContent?.trim())
    }
    return menus
}
