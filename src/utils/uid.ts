import { GM_getValue } from '$'

// 不把字符串转为 Number，避免长 UID 被舍入。数字来源若已丢失精度则放弃。
export const normalizeUid = (value: unknown): string | undefined => {
    if (typeof value === 'number') {
        return Number.isSafeInteger(value) && value > 0 ? String(value) : undefined
    }
    if (typeof value === 'string') {
        const uid = value.trim().replace(/^0+/, '')
        return /^\d+$/.test(uid) ? uid : undefined
    }
}

export const uidFromSpaceUrl = (url: string | null | undefined): string | undefined => {
    if (typeof url !== 'string') return
    const path = url.trim().split(/[?#]/, 1)[0]
    // 拒绝会被浏览器折叠、改变首段 UID 的路径，包括编码的 ../ 和反斜杠。
    if (/[\\\p{Cc}]/u.test(path) || /\/(?:\.|%2e){1,2}(?:\/|$)/i.test(path)) return
    const match = path.match(/^(?:https?:)?\/\/space\.bilibili\.com\/(\d+)(?:\/|$)/i)
    return normalizeUid(match?.[1])
}

export const uidListKey = 'global-uid-filter-value'

type UidList = { values: string[]; valid: boolean; unavailable?: boolean }

export const readUidList = (): UidList => {
    try {
        const list = GM_getValue<unknown>(uidListKey, [])
        if (!Array.isArray(list)) return { values: [], valid: false }
        const values = new Set<string>()
        let valid = true
        for (const entry of list) {
            const uid = normalizeUid(entry)
            if (uid) values.add(uid)
            else valid = false
        }
        return { values: [...values], valid }
    } catch {
        return { values: [], valid: false, unavailable: true }
    }
}
