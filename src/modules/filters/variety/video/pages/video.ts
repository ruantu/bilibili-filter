import { checkCards, observeList } from '@/modules/filters/core/core'
import { uidFilters } from '@/modules/filters/core/uid'
import type { ContextMenuTargetHandler, FilterContextMenu } from '@/types/filter'
import { isPageBangumi, isPagePlaylist, isPageVideo } from '@/utils/pageType'
import { VideoAuthors } from '../authors'

const filter = uidFilters.video
const authors = new VideoAuthors({
    work: '.video-page-card-small, .video-page-operator-card-small, .recommend-video-card',
    owner: '.info > .upname',
})
const panelAuthors = { work: '.up-panel-container', owner: '.staff-info .staff-name, .up-name' }

export const videoFilterVideoEntry = () =>
    observeList(filter, '#reco_list, .recommend-list-v1, .recommend-list-container', (root) => {
        const selector = `:is(.next-play, .rec-list) :is(.video-page-card-small, .video-page-operator-card-small),
            .recommend-video-card`
        checkCards(root.querySelectorAll<HTMLElement>(selector), filter, authors.uids)
    })

export const videoFilterVideoHandler: ContextMenuTargetHandler = (target) => {
    if (!(isPageVideo() || isPagePlaylist() || isPageBangumi())) return []
    const menus: FilterContextMenu[] = []
    const staff = target.closest('.staff-info')
    const names = staff?.querySelectorAll('.staff-name')
    const staffName = target.closest('.staff-name') ?? (names?.length === 1 ? names[0] : undefined)
    const owner = staffName ?? staff ?? target.closest('.upname, .up-name')
    if (owner && target.closest('.right-container, .recommend-list-container, .up-panel-container')) {
        const uploader = staffName?.textContent?.trim() || target.textContent?.trim() || owner.textContent?.trim()
        const source = owner.closest(panelAuthors.work) ? panelAuthors : undefined
        authors.addAuthorMenu(menus, target, owner, uploader, source)
    }
    return menus
}
