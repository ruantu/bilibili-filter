import config from '@/config'
import { checkCards } from '@/modules/filters/core/core'
import { normalizeUid, uidFilters } from '@/modules/filters/core/uid'
import type { ContextMenuTargetHandler, FilterContextMenu } from '@/types/filter'
import {
    isPageBangumi,
    isPageDynamic,
    isPageFestival,
    isPagePlaylist,
    isPageSpace,
    isPageVideo,
} from '@/utils/pageType'
import ShadowInstance from '@/utils/shadow'

const filter = uidFilters.comment
const threadTag = 'BILI-COMMENT-THREAD-RENDERER'
const replyTag = 'BILI-COMMENT-REPLY-RENDERER'

// 用户名位于嵌套的 Shadow DOM 内。只认最近的评论，二级回复不能回退到主楼作者。
const findComment = (target: Node): HTMLElement | undefined => {
    let node: Node | undefined = target
    while (node) {
        const tag = (node as Element).tagName
        if (tag === replyTag || tag === threadTag) {
            return node as HTMLElement
        }
        node = node.parentElement ?? (node.getRootNode() as ShadowRoot).host
    }
}

// 复用节点时两个字段可能分批更新。存在两个有效但不同的 UID 时等待下次渲染。
const readComment = (comment: HTMLElement) => {
    try {
        const data = (comment as any).__data
        const member = normalizeUid(data?.member?.mid)
        const mid = normalizeUid(data?.mid)
        const uid = member && mid && member !== mid ? undefined : (member ?? mid)
        return { id: data?.rpid_str ?? data?.rpid, uid }
    } catch {
        return { id: undefined, uid: undefined }
    }
}

const checked = new WeakMap<HTMLElement, ReturnType<typeof readComment>>()

const checkComments = (comments: HTMLElement[], incremental: boolean) => {
    const changed = comments.filter((comment) => {
        if (!filter.isEnable) return true
        const current = readComment(comment)
        const previous = checked.get(comment)
        if (
            incremental &&
            comment.hasAttribute(config.filterVisitSign) &&
            previous &&
            previous.id === current.id &&
            previous.uid === current.uid
        ) {
            return false
        }
        checked.set(comment, current)
        return true
    })
    checkCards(changed, filter, (comment) => checked.get(comment)?.uid, 'style')
}

const checkTag = (tag: string, incremental: boolean) => {
    const comments = Array.from(ShadowInstance.shadowStore.get(tag) ?? [], (v) => v.host as HTMLElement)
    checkComments(comments, incremental)
}

const refresh = () => {
    checkTag(threadTag, false)
    checkTag(replyTag, false)
}

export const commentFilterCommonEntry = async () => {
    filter.load(refresh)
    for (const [container, tag] of [
        ['BILI-COMMENTS', threadTag],
        ['BILI-COMMENT-REPLIES-RENDERER', replyTag],
    ]) {
        ShadowInstance.addShadowObserver(
            container,
            new MutationObserver(() => {
                if (filter.isEnable) checkTag(tag, true)
            }),
            { subtree: true, childList: true },
        )
    }

    const authorObserver = new MutationObserver((changes) => {
        if (!filter.isEnable) return
        const comments = new Set<HTMLElement>()
        for (const { target } of changes) {
            const comment = findComment(target)
            if (comment) comments.add(comment)
        }
        checkComments([...comments], true)
    })
    for (const tag of [threadTag, replyTag, 'BILI-COMMENT-RENDERER', 'BILI-COMMENT-USER-INFO']) {
        ShadowInstance.addShadowObserver(tag, authorObserver, {
            subtree: true,
            childList: true,
            characterData: true,
            attributeFilter: ['href', 'data-mid', 'data-uid'],
        })
    }
}

export const commentFilterCommonHandler: ContextMenuTargetHandler = (target: HTMLElement): FilterContextMenu[] => {
    if (!filter.isEnable) return []
    if (!(
        isPageVideo() ||
        isPagePlaylist() ||
        isPageBangumi() ||
        isPageDynamic() ||
        isPageSpace() ||
        isPageFestival()
    )) {
        return []
    }

    const menus: FilterContextMenu[] = []
    if (
        target.parentElement?.id === 'user-name' ||
        target.classList.contains('user-name') ||
        target.classList.contains('sub-user-name')
    ) {
        const comment = findComment(target)
        if (comment) {
            filter.addMenu(menus, readComment(comment).uid, target.textContent?.trim())
        }
    }
    return menus
}
