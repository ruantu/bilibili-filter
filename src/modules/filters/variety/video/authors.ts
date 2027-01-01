import { copySpaceLink, uidFilters, uidFromSpaceUrl } from '@/modules/filters/core/uid'
import type { FilterContextMenu } from '@/types/filter'

type AuthorSource = {
    work: string
    owner: string
    innerCard?: string
    singleUid?: (card: Element) => string | undefined
}

const authorLinks = (owner: Element) => {
    const parent = owner.closest('a')
    return parent ? [parent] : Array.from(owner.querySelectorAll('a'))
}

const collectAuthors = (card: Element, source: AuthorSource) => {
    const owners = Array.from(card.querySelectorAll(source.owner)).filter((node) => {
        const work = node.closest(source.work)
        return !work || work === card
    })
    const links = owners.flatMap(authorLinks)
    const uids = new Set<string>()
    for (const link of links) {
        const uid = uidFromSpaceUrl(link.getAttribute('href'))
        if (uid) uids.add(uid)
    }
    // 只有单作者且没有链接时才读取卡片数据。链接损坏或有未识别的合作者时不猜。
    const noLink = !links.length || (links.length === 1 && links[0].getAttribute('href') === null)
    const singleUid = owners.length <= 1 && noLink ? source.singleUid?.(card) : undefined
    if (singleUid) uids.add(singleUid)
    return { uids: [...uids], singleUid }
}

const filter = uidFilters.video

export class VideoAuthors {
    private readonly source: AuthorSource

    constructor(source: AuthorSource) {
        this.source = source
    }

    uids = (video: HTMLElement) => {
        const { innerCard } = this.source
        const card = innerCard && !video.matches(innerCard) ? video.querySelector(innerCard) ?? video : video
        return collectAuthors(card, this.source).uids
    }

    addAuthorMenu(
        menus: FilterContextMenu[],
        target: HTMLElement,
        owner: Element,
        name: string | undefined,
        source = this.source,
    ) {
        if (!filter.isEnable) return
        const card = owner.closest(source.work)
        const group = card ? collectAuthors(card, source) : undefined
        const links = authorLinks(owner)
        // 同一作者栏可能只有部分名字带链接，不能把相邻的链接当作点击目标。
        const clicked = target.closest('a') ?? owner.closest('a')
        if (clicked && !links.includes(clicked)) return
        const uid = uidFromSpaceUrl(clicked?.getAttribute('href')) ?? group?.singleUid
        if (!uid) return
        filter.addMenu(menus, uid, links.length > 1 ? clicked?.textContent?.trim() : name)
        if (group && group.uids.length > 1 && group.uids.includes(uid)) {
            filter.addGroupMenu(menus, group.uids)
        }
        menus.push(copySpaceLink(uid))
    }
}
