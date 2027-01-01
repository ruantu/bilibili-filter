import { unsafeWindow } from '$'
import config from '@/config'
import { logger } from './logger'

const bvidPattern = /(BV[1-9A-HJ-NP-Za-km-z]+)/
export const matchBvid = (s: string): string | null => {
    return bvidPattern.exec(s)?.[1] ?? null
}

const avidbvidPattern = /(av\d+|BV[1-9A-HJ-NP-Za-km-z]+)/
export const matchAvidBvid = (s: string): string | null => {
    return avidbvidPattern.exec(s)?.[1] ?? null
}

const hiddenStyles = new WeakMap<HTMLElement, [string, string]>()

export const hideEle = (ele: HTMLElement, hideMode: 'style' | 'sign') => {
    if (hideMode === 'sign') {
        // 避免和 greasyfork.org/scripts/481629 冲突
        ele.setAttribute(config.filterHideSign, '')
    } else {
        const priority = ele.style.getPropertyPriority('display')
        if (!hiddenStyles.has(ele) || ele.style.display !== 'none' || priority !== 'important') {
            hiddenStyles.set(ele, [ele.style.display, priority])
        }
        ele.style.setProperty('display', 'none', 'important')
    }
}

export const showEle = (ele: HTMLElement, hideMode: 'style' | 'sign') => {
    if (hideMode === 'sign') {
        ele.removeAttribute(config.filterHideSign)
    } else {
        const prior = hiddenStyles.get(ele)
        if (!prior) return
        hiddenStyles.delete(ele)
        if (ele.style.display !== 'none' || ele.style.getPropertyPriority('display') !== 'important') return
        if (prior[0]) ele.style.setProperty('display', ...prior)
        else ele.style.removeProperty('display')
    }
}

export const waitForEle = async (
    watchEle: HTMLElement | Document,
    selector: string,
    isTargetNode: (node: HTMLElement) => boolean,
): Promise<HTMLElement | null> => {
    if (!selector) {
        return null
    }
    let ele = watchEle.querySelector(selector) as HTMLElement | null
    if (ele) {
        return ele
    }
    return await new Promise<HTMLElement | null>((resolve) => {
        const observer = new MutationObserver((mutationList) => {
            mutationList.forEach((mutation) => {
                if (mutation.addedNodes) {
                    mutation.addedNodes.forEach((node) => {
                        if (node instanceof HTMLElement && isTargetNode(node)) {
                            observer.disconnect()
                            ele = watchEle.querySelector(selector) as HTMLElement | null
                            resolve(ele)
                        }
                    })
                }
            })
        })
        observer.observe(watchEle, { childList: true, subtree: true })
    })
}

export const playerGoTo = (mode: 'normal' | 'wide' | 'web' | 'mini' | 'full' | 'pip') => {
    const map = {
        normal: 0,
        wide: 1,
        web: 2,
        mini: 3,
        full: 4,
        pip: 5,
    }
    if (typeof unsafeWindow.player?.requestStatue === 'function') {
        unsafeWindow.player.requestStatue(map[mode]).catch((err: unknown) => {
            logger.error(`Failed to switch player mode to ${mode}:`, err)
        })
    }
}

export const isEditableEvent = (event: Event): boolean => {
    return event.composedPath().some((target) => {
        if (!(target instanceof HTMLElement)) {
            return false
        }
        return target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable
    })
}
