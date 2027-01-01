import { checkCards, observeList } from '@/modules/filters/core/core'
import { normalizeUid, uidFilters } from '@/modules/filters/core/uid'
import type { ContextMenuTargetHandler, FilterContextMenu } from '@/types/filter'
import { isPagePopular } from '@/utils/pageType'
import { matchBvid } from '@/utils/tool'
import { VideoAuthors } from '../authors'

type VideoData = { bvid?: string; owner?: { mid?: string | number } }
type VideoElement = Element & { __vue__?: { videoData?: VideoData; list?: VideoData[] } }

const getVideoData = (video: VideoElement) => {
    if (!video.classList.contains('rank-item')) return video.__vue__?.videoData
    const rank = video.getAttribute('data-rank')
    if (rank && /^\d+$/.test(rank) && Number(rank) > 0) {
        return video.closest<VideoElement>('.rank-list-wrap')?.__vue__?.list?.[Number(rank) - 1]
    }
}

const singleUploaderUid = (video: Element) => {
    try {
        const data = getVideoData(video)
        const href = video
            .querySelector('a.video-name, .info a[href*="/video/"], .video-card__content > a')
            ?.getAttribute('href')
        const bvid = href && matchBvid(href)
        if (bvid && data?.bvid !== bvid) return undefined
        return normalizeUid(data?.owner?.mid)
    } catch {
        return undefined
    }
}

const filter = uidFilters.video
const authors = new VideoAuthors({
    work: '.video-card, .rank-item',
    owner: '.up-name',
    singleUid: singleUploaderUid,
})

export const videoFilterPopularEntry = () =>
    observeList(
        filter,
        '#app',
        (root) => {
            const selector = '.card-list .video-card, .video-list .video-card, .rank-list:not(.pgc-list) .rank-item'
            checkCards(root.querySelectorAll<HTMLElement>(selector), filter, authors.uids)
        },
        ['href', 'data-rank'],
    )

export const videoFilterPopularHandler: ContextMenuTargetHandler = (target) => {
    if (!isPagePopular()) return []
    const menus: FilterContextMenu[] = []
    const owner = target.closest('.up-name')
    if (owner) authors.addAuthorMenu(menus, target, owner, owner.textContent?.trim())
    return menus
}
