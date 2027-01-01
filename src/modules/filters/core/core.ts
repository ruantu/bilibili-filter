import config from '@/config'
import { hideEle, showEle, waitForEle } from '@/utils/tool'
import type { UidFilter } from './uid'

type Author = (card: HTMLElement) => string | string[] | undefined

export const checkCards = (
    cards: Iterable<HTMLElement>,
    filter: UidFilter,
    author: Author,
    mode: 'sign' | 'style' = 'sign',
) => {
    for (const card of cards) {
        let hide = false
        try {
            hide = filter.isEnable && filter.matches(author(card))
        } catch {
            hide = false
        }
        if (hide) hideEle(card, mode)
        else showEle(card, mode)
        if (filter.isEnable) card.setAttribute(config.filterVisitSign, '')
        else card.removeAttribute(config.filterVisitSign)
    }
}

export const scheduleCheck = (check: (incremental: boolean) => void) => {
    let pending = false
    let full = false
    return (incremental = false) => {
        if (!incremental) full = true
        if (pending) return
        pending = true
        requestAnimationFrame(() => {
            const runFull = full
            full = pending = false
            check(!runFull)
        })
    }
}

export const waitForList = (selector: string) =>
    waitForEle(document, selector, (node) => node.matches(selector) || !!node.querySelector(selector))

export const hasReusedCards = (changes: MutationRecord[]) => {
    for (const { addedNodes } of changes) {
        for (const node of addedNodes ?? []) {
            if (!(node instanceof Element)) continue
            if (node.hasAttribute(config.filterVisitSign) || node.querySelector(`[${config.filterVisitSign}]`)) {
                return true
            }
        }
    }
    return false
}

export const observeList = async (
    filter: UidFilter,
    selector: string,
    check: (root: HTMLElement) => void,
    attributes = ['href'],
) => {
    const root = await waitForList(selector)
    if (!root) return
    const refresh = scheduleCheck(() => check(root))
    filter.load(refresh)
    new MutationObserver((changes) => {
        if (filter.isEnable || hasReusedCards(changes)) refresh()
    }).observe(root, { childList: true, subtree: true, attributeFilter: attributes })
}
