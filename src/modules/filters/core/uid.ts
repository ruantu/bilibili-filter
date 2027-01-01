import type { FilterContextMenu } from '@/types/filter'
import type { IEditorItem } from '@/types/item'
import { normalizeUid, readUidList, uidListKey } from '@/utils/uid'
import { GM_addValueChangeListener, GM_setValue } from '$'

export { normalizeUid, uidFromSpaceUrl } from '@/utils/uid'

const labels = { video: 'UP 主', comment: '评论用户', dynamic: '动态发布人', article: '专栏作者' }

let blocked = new Set<string>()
let listening = false
const subscribers = new Set<UidFilter>()

const sync = (force = false) => {
    const data = readUidList()
    if (data.unavailable) return data
    if (force || blocked.size !== data.values.length || data.values.some((uid) => !blocked.has(uid))) {
        blocked = new Set(data.values)
        subscribers.forEach((filter) => {
            if (filter.isEnable) filter.refresh()
        })
    }
    return data
}

const listen = () => {
    if (listening) return
    listening = true
    try {
        GM_addValueChangeListener(uidListKey, (_key, _old, _next, remote) => {
            if (remote !== false) sync()
        })
    } catch {}
    if (typeof window !== 'undefined') window.addEventListener('focus', () => sync())
}

export const uidEditor: IEditorItem = {
    type: 'editor',
    id: uidListKey,
    name: '编辑 UID 黑名单',
    description: ['添加或移除 UID 会同时影响下方所有已启用的范围。'],
    editorTitle: '共享 UID 黑名单',
    editorDescription: ['每行一个 UID。删除整行可解除屏蔽，关闭时保存并去重。'],
    normalizeLine: normalizeUid,
    saveFn: () => {
        sync(true)
    },
}

export class UidFilter {
    readonly scope: keyof typeof labels
    isEnable = false
    private readonly refreshers = new Set<() => void>()

    constructor(scope: keyof typeof labels) {
        this.scope = scope
    }

    load(refresh: () => void) {
        this.refreshers.add(refresh)
        subscribers.add(this)
        if (this.isEnable) refresh()
    }

    refresh() {
        this.refreshers.forEach((refresh) => refresh())
    }

    enable() {
        listen()
        sync()
        this.isEnable = true
        this.refresh()
    }

    disable() {
        this.isEnable = false
        this.refresh()
    }

    matches(value: string | string[] | undefined) {
        if (!this.isEnable || !value) return false
        return Array.isArray(value) ? value.some((uid) => blocked.has(uid)) : blocked.has(value)
    }

    addMenu(menus: FilterContextMenu[], value: unknown, name?: string) {
        const uid = normalizeUid(value)
        if (!this.isEnable || !uid || !sync().valid) return
        const remove = blocked.has(uid)
        menus.push({
            name: `${remove ? '解除屏蔽' : '屏蔽'}${labels[this.scope]} ${name ? name + ' ' : ''}(UID ${uid})`,
            fn: () => this.update([uid], remove),
        })
    }

    addGroupMenu(menus: FilterContextMenu[], values: string[]) {
        if (!this.isEnable) return
        const uids = [...new Set(values.map(normalizeUid).filter((uid): uid is string => !!uid))]
        if (uids.length < 2 || !sync().valid || uids.every((uid) => blocked.has(uid))) return
        menus.push({
            name: `屏蔽该作品已识别作者 (UID ${uids.join('、')})`,
            fn: () => this.update(uids, false),
        })
    }

    private update(uids: string[], remove: boolean) {
        if (!this.isEnable) return
        const { values, valid } = sync()
        if (!valid) return
        const next = remove ? values.filter((uid) => !uids.includes(uid)) : [...new Set([...uids, ...values])]
        GM_setValue(uidListKey, next)
        sync()
    }
}

export const uidFilters = {
    video: new UidFilter('video'),
    comment: new UidFilter('comment'),
    dynamic: new UidFilter('dynamic'),
    article: new UidFilter('article'),
}

export const copySpaceLink = (uid: string): FilterContextMenu => ({
    name: '复制主页链接',
    fn: () => navigator.clipboard.writeText(`https://space.bilibili.com/${uid}`),
})
