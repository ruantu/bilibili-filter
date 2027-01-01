import config from '@/config'
import { logger } from '@/utils/logger'
import {
    isPageBangumi,
    isPageChannel,
    isPageDynamic,
    isPageFestival,
    isPageHomepage,
    isPageLive,
    isPagePlaylist,
    isPagePopular,
    isPageSearch,
    isPageSpace,
    isPageVideo,
} from '@/utils/pageType'
import { loadFilterSettings } from './settings'
import { articleFilterEntry, articleFilterHandler } from './variety/article/pages/searchArticle'
import { commentFilterCommonEntry, commentFilterCommonHandler } from './variety/comment/pages/common'
import { dynamicFilterDynamicEntry, dynamicFilterDynamicHandler } from './variety/dynamic/pages/dynamic'
import { dynamicFilterHeaderEntry, dynamicFilterHeaderHandler } from './variety/dynamic/pages/header'
import { videoFilterChannelEntry, videoFilterChannelHandler } from './variety/video/pages/channel'
import { videoFilterHomepageEntry, videoFilterHomepageHandler } from './variety/video/pages/homepage'
import { videoFilterPopularEntry, videoFilterPopularHandler } from './variety/video/pages/popular'
import { videoFilterSearchEntry, videoFilterSearchHandler } from './variety/video/pages/search'
import { videoFilterVideoEntry, videoFilterVideoHandler } from './variety/video/pages/video'

const filters = [
    { checkFn: isPageHomepage, entry: videoFilterHomepageEntry },
    { checkFn: () => isPageVideo() || isPagePlaylist(), entry: videoFilterVideoEntry },
    { checkFn: isPagePopular, entry: videoFilterPopularEntry },
    { checkFn: isPageChannel, entry: videoFilterChannelEntry },
    { checkFn: isPageSearch, entry: videoFilterSearchEntry },
    {
        checkFn: () =>
            isPageVideo() ||
            isPageBangumi() ||
            isPagePlaylist() ||
            isPageDynamic() ||
            isPageSpace() ||
            isPageFestival(),
        entry: commentFilterCommonEntry,
    },
    { checkFn: isPageDynamic, entry: dynamicFilterDynamicEntry },
    { checkFn: () => !isPageLive(), entry: dynamicFilterHeaderEntry },
    { checkFn: isPageSearch, entry: articleFilterEntry },
]

export const loadFilters = () => {
    loadFilterSettings()
    for (const filter of filters) {
        if (filter.checkFn()) {
            filter.entry().catch((err) => logger.error(`loadFilters ${filter.entry.name} error`, err))
        }
    }
}

export const loadFilterStyle = () => {
    const style = document.createElement('style')
    style.className = `bili-uid-cleaner-css filter`
    style.textContent = `:is(body, #app, #i_cecream) [${config.filterHideSign}] {display: none !important;}`
    document.documentElement?.appendChild(style)
}

export const filterContextMenuHandlers = [
    videoFilterVideoHandler,
    videoFilterSearchHandler,
    videoFilterChannelHandler,
    videoFilterPopularHandler,
    videoFilterHomepageHandler,
    dynamicFilterDynamicHandler,
    dynamicFilterHeaderHandler,
    commentFilterCommonHandler,
    articleFilterHandler,
]
