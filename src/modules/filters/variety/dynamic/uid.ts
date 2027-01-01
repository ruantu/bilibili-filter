import { normalizeUid, uidFilters, uidFromSpaceUrl } from '@/modules/filters/core/uid'
import fetchHook from '@/utils/fetch'

export const uploaderFilter = uidFilters.dynamic

const authors = {
    nav: new Map<string, string | null>(),
    all: new Map<string, string | null>(),
}

// undefined 表示未找到，null 表示多个来源冲突，不能用另一个来源掩盖冲突。
const agree = (...values: (string | null | undefined)[]) => {
    let result: string | undefined
    for (const value of values) {
        if (value === undefined) continue
        if (value === null || (result && result !== value)) return null
        result = value
    }
    return result
}

type FeedAuthor = { mid?: unknown; jump_url?: string }
type FeedPost = { id_str?: string; modules?: { module_author?: FeedAuthor } }

const feedAuthorUid = (author?: FeedAuthor) => agree(normalizeUid(author?.mid), uidFromSpaceUrl(author?.jump_url))

const resolved = new WeakMap<HTMLElement, { key: string; uid: string | null }>()

const lookup = (card: HTMLElement, kind: keyof typeof authors, key: string | null | undefined) => {
    const prior = resolved.get(card)
    if (prior && prior.key !== key) resolved.delete(card)
    if (!key) return
    const cache = authors[kind]
    const current = cache.get(key)
    const uid = agree(current, prior?.key === key ? prior.uid : undefined)
    if (uid === undefined) return
    if (uid === null && current) {
        cache.set(key, null)
    }
    if (prior?.key !== key || prior.uid !== uid) resolved.set(card, { key, uid })
    return uid
}

const contentKey = (href: string | null | undefined) => {
    if (!href) return
    try {
        const url = new URL(href, 'https://www.bilibili.com')
        if (!/^https?:$/.test(url.protocol)) return
        const path = url.pathname.replace(/\/$/, '')
        const work = /^\/(?:video\/(?:BV[\da-zA-Z]+|av\d+)|read\/cv\d+|opus\/\d+)$/
        if (
            (url.host === 'www.bilibili.com' && work.test(path)) ||
            (url.host === 't.bilibili.com' && /^\/\d+$/.test(path))
        ) {
            return url.host + path
        }
    } catch {
        return
    }
}

export const registerFeed = (kind: keyof typeof authors, refresh: () => void) => {
    const cache = authors[kind]
    const endpoint = `/x/polymer/web-dynamic/v1/feed/${kind}`
    fetchHook.addPostFn(async (input, init, resp) => {
        if (!uploaderFilter.isEnable || !resp?.ok) return
        try {
            const request = typeof input === 'string' || input instanceof URL ? undefined : input
            if ((init?.method ?? request?.method ?? 'GET').toUpperCase() !== 'GET') return
            const url = new URL(request?.url ?? String(input), location.origin)
            if (url.origin !== 'https://api.bilibili.com' || url.pathname !== endpoint) return
            const body = await resp.clone().json()
            if (body?.code !== undefined && body.code !== 0) return
            const items = body?.data?.items
            if (!Array.isArray(items) || !uploaderFilter.isEnable) return
            let changed = false
            for (const item of items) {
                const key = kind === 'nav' ? contentKey(item?.jump_url) : item?.id_str
                if (typeof key !== 'string' || !key || (kind === 'all' && !/^[1-9]\d*$/.test(key))) continue
                const uid = feedAuthorUid(kind === 'nav' ? item?.author : item?.modules?.module_author)
                if (uid === undefined) continue
                const previous = cache.get(key)
                if (previous === uid || previous === null) continue
                cache.set(key, previous === undefined ? uid : null)
                if (cache.size > 512) cache.delete(cache.keys().next().value!)
                changed = true
            }
            if (changed) refresh()
        } catch {}
    })
}

const lastPublisher = new WeakMap<Element, { key: string; uid: string }>()
const userUid = (node: Element | null, key: string | undefined, confirmed: string | null | undefined) => {
    if (!node) return
    const uid = agree(
        normalizeUid(node.getAttribute('data-mid')),
        normalizeUid(node.getAttribute('data-uid')),
        uidFromSpaceUrl(node.closest('a[href]')?.getAttribute('href')),
        uidFromSpaceUrl(node.querySelector('a[href]')?.getAttribute('href')),
    )
    if (!uid) return uid
    const prior = lastPublisher.get(node)
    if (prior?.uid === uid && prior.key !== key && confirmed !== uid) return null
    if (key) lastPublisher.set(node, { key, uid })
    return uid
}

export const headerUid = (card: HTMLElement) => {
    const key = contentKey(card.getAttribute('href'))
    const cached = lookup(card, 'nav', key)
    return agree(userUid(card.querySelector('.user-name'), key, cached), cached) ?? undefined
}

const publisherElement = (card: Element, selector: string) => {
    const node = card.querySelector(selector)
    return node?.closest('.bili-dyn-content, .bili-dyn-content__orig') ? null : node
}

export const publisherTitle = (card: HTMLElement) => publisherElement(card, '.bili-dyn-title__text')

const componentPost = (item: Element): FeedPost | undefined => {
    const props = (item as any).__vue__ ?? (item as any).__VUE__?.[0]?.props
    return props?.item ?? props?.data ?? props?.dyn
}

export const dynamicUid = (card: HTMLElement) => {
    const item = publisherElement(card, '.bili-dyn-item') ?? card
    const time = publisherElement(item, '.bili-dyn-item__header .bili-dyn-time')
    const link = time?.closest('a[href]') ?? time?.querySelector('a[href]')
    const key = contentKey(link?.getAttribute('href'))
    const post = componentPost(item)
    const wrapper = item === card ? undefined : componentPost(card)
    const id = agree(
        normalizeUid(card.getAttribute('data-did')),
        normalizeUid(item.getAttribute('data-did')),
        key?.match(/^(?:t\.bilibili\.com\/|www\.bilibili\.com\/opus\/)(\d+)$/)?.[1],
        normalizeUid(post?.id_str),
        normalizeUid(wrapper?.id_str),
    )
    const cached = lookup(card, 'all', id)
    if (id === null) return
    // 页面标出动态 ID 时，无法核对 ID 的组件不能单独证明当前卡片的归属。
    const componentUid = (data?: FeedPost) =>
        !id || normalizeUid(data?.id_str) === id ? feedAuthorUid(data?.modules?.module_author) : undefined
    const confirmed = agree(componentUid(post), componentUid(wrapper), cached)
    const title = userUid(publisherTitle(card), id, confirmed)
    const avatar = userUid(publisherElement(item, '.bili-dyn-item__avatar'), id, confirmed)
    return agree(title, avatar, confirmed) ?? undefined
}
