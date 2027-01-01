import config from '@/config'
import { checkCards, hasReusedCards, scheduleCheck, waitForList } from '@/modules/filters/core/core'
import { uidFilters } from '@/modules/filters/core/uid'
import type { VideoAuthors } from './authors'

export const observeFeed = async (
    container: string,
    card: string,
    owner: string,
    authors: VideoAuthors,
    directChild = false,
) => {
    const root = await waitForList(container)
    if (!root) return

    const filter = uidFilters.video
    const refresh = scheduleCheck((incremental) => {
        let selector = directChild ? `:scope > ${card}` : card
        if (incremental) selector += `:not([${config.filterVisitSign}])`
        checkCards(root.querySelectorAll<HTMLElement>(selector), filter, authors.uids)
    })
    filter.load(refresh)

    const invalidate = (node: Element) => {
        // 首页只检查容器的直接子卡。内层 .is-rcmd 也可能命中，不能只清最近一层。
        let current = node.closest(card)
        while (current && current !== root) {
            current.removeAttribute(config.filterVisitSign)
            current = current.parentElement?.closest(card) ?? null
        }
    }

    new MutationObserver((changes) => {
        if (!filter.isEnable) {
            if (hasReusedCards(changes)) refresh()
            return
        }
        let changed = false
        for (const { target, type, addedNodes, removedNodes } of changes) {
            if (!(target instanceof Element)) continue
            const wrapsOwner = type === 'attributes' && target.querySelector(owner)
            if (target.matches(owner) || target.closest(owner) || wrapsOwner) {
                invalidate(target)
                changed = true
            }
            if (type !== 'childList') continue
            for (const node of addedNodes) {
                if (!(node instanceof Element)) continue
                if (node.matches(card)) {
                    node.removeAttribute(config.filterVisitSign)
                    changed = true
                }
                for (const nested of node.querySelectorAll(card)) {
                    nested.removeAttribute(config.filterVisitSign)
                    changed = true
                }
            }
            const ownerChanged = [...addedNodes, ...removedNodes].some(
                (node) => node instanceof Element && (node.matches(owner) || node.querySelector(owner)),
            )
            if (ownerChanged) {
                invalidate(target)
                changed = true
            }
        }
        if (changed) refresh(true)
    }).observe(root, { childList: true, subtree: true, attributeFilter: ['href'] })
}
