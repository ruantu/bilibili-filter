import { unsafeWindow } from '$'
import { Item } from '@/types/item'
import { isEditableEvent, playerGoTo, waitForEle } from '@/utils/tool'
import { wideScreenManager } from '@/utils/widePlayer'
import { useEventListener } from '@vueuse/core'

let preventVolumeTune = false
const origGetBoundingClientRect = Element.prototype.getBoundingClientRect
let cleanUp = () => {}

const isWebScreen = (): boolean => {
    if (unsafeWindow.player?.getManifest()?.screenKind === 2) {
        return true
    }
    return document.body?.classList.contains('webscreen-fix')
}

const isMiniScreen = (): boolean => {
    return unsafeWindow.player?.getManifest()?.screenKind === 3
}

for (const eventName of ['mousewheel', 'DOMMouseScroll', 'wheel']) {
    useEventListener(
        window,
        eventName,
        (e: WheelEvent) => {
            const target = e.target as HTMLElement
            if (target instanceof Element && target.closest('.bpx-player-ctrl-eplist')) {
                return
            }
            if (preventVolumeTune && isWebScreen() && !isMiniScreen()) {
                e.stopImmediatePropagation()
            }
        },
        { capture: true, passive: true },
    )
}

const toggleFullScreen = () => {
    const fullScreenStatus = (): 'ele' | 'f11' | 'not' => {
        if (document.fullscreenElement) {
            return 'ele'
        }
        if (window.innerWidth === screen.width && window.innerHeight === screen.height) {
            return 'f11'
        }
        return 'not'
    }

    switch (fullScreenStatus()) {
        case 'ele':
            document.exitFullscreen().catch(() => {})
            if (isWebScreen()) {
                playerGoTo('normal')
            }
            break
        case 'f11':
            playerGoTo('normal')
            break
        case 'not':
            document.documentElement.requestFullscreen().catch(() => {})
            if (!isWebScreen()) {
                playerGoTo('web')
            }
            window.scrollTo(0, 0)
            break
    }
}

const handleFullScreenClick = (e: MouseEvent) => {
    const target = e.target as HTMLElement
    if (
        target.closest('#bilibili-player .bpx-player-ctrl-full') ||
        (target.classList.contains('bpx-player-ctrl-full') && target.classList.contains('#bilibili-player'))
    ) {
        e.stopImmediatePropagation()
        toggleFullScreen()
    }
}

const handleFullScreenDblClick = (e: MouseEvent) => {
    const target = e.target as HTMLElement
    if (
        target.closest('#bilibili-player .bpx-player-video-perch') ||
        (target.classList.contains('bpx-player-video-perch') && target.closest('#bilibili-player'))
    ) {
        e.stopImmediatePropagation()
        document.querySelector<HTMLVideoElement>('#bilibili-player video')?.pause()
        toggleFullScreen()
    }
}

const handleKeyFPress = (e: KeyboardEvent) => {
    if (e.key.toLocaleLowerCase() !== 'f' || e.ctrlKey || e.altKey || e.metaKey) {
        return
    }
    if (isEditableEvent(e)) {
        return
    }
    e.stopImmediatePropagation()
    e.preventDefault()
    toggleFullScreen()
}

export const videoPlayerLayoutItems: Item[] = [
    {
        type: 'switch',
        id: 'default-widescreen',
        name: '自动宽屏播放',
        enableFn: () => {
            unsafeWindow.isWide = true
            wideScreenManager.lock()
            const listener = () => {
                window.scrollTo(0, 64)
                waitForEle(document.body, '.bpx-player-ctrl-wide', (node: HTMLElement): boolean => {
                    return node.className.includes('bpx-player-ctrl-wide')
                }).then((wideBtn) => {
                    if (wideBtn) {
                        wideBtn.click()
                        wideScreenManager.unlock()
                    }
                })
            }
            document.readyState !== 'loading' ? listener() : document.addEventListener('DOMContentLoaded', listener)
        },
    },
    {
        type: 'switch',
        id: 'default-webscreen',
        name: '自动网页全屏播放',
        description: ['实验功能，不要与自动宽屏同时启用', '偶尔会出现载入时闪屏'],
        enableFn: () => {
            const id = setInterval(() => {
                if (typeof unsafeWindow.player?.requestStatue === 'function') {
                    unsafeWindow.player
                        .requestStatue(2)
                        .then(() => {
                            clearInterval(id)
                            const id2 = setInterval(() => {
                                const container = document.querySelector<HTMLElement>(
                                    '#bilibili-player .bpx-player-container',
                                )
                                const video = document.querySelector<HTMLElement>('#bilibili-player video')
                                if (container && video && container.getAttribute('data-screen') === 'web') {
                                    const a = container.offsetHeight / innerHeight
                                    const b = container.offsetWidth / innerWidth
                                    const c = video.offsetHeight / innerHeight
                                    if (a > 0.9 && a < 1.1 && b > 0.9 && b < 1.1 && c > 0.9 && c < 1.1) {
                                        clearInterval(id2)
                                        setTimeout(() => {
                                            document.documentElement.classList.add('webscreen-loaded')
                                        }, 1000)
                                    }
                                }
                            }, 200)
                        })
                        .catch(() => {})
                }
            }, 100)
            document.addEventListener(
                'keydown',
                (e) => {
                    if (isWebScreen() && (e.key === 'ArrowUp' || e.key === 'ArrowDown')) {
                        const target = e.target as HTMLElement
                        if (
                            target &&
                            (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable)
                        ) {
                            return
                        }
                        document.querySelector<HTMLElement>('#bilibili-player .bpx-player-dm-root')?.click()
                    }
                },
                true,
            )
        },
    },
    {
        type: 'switch',
        id: 'webscreen-scrollable',
        name: '网页全屏时 页面可滚动',
        description: ['启用后滚轮无法调节音量，刷新生效'],
        enableFn: () => {
            preventVolumeTune = true
        },
        disableFn: () => {
            preventVolumeTune = false
        },
        enableFnRunAt: 'document-end',
    },
    {
        type: 'switch',
        id: 'fullscreen-scrollable',
        name: '网页全屏/真全屏时 页面可滚动',
        description: ['启用后滚轮无法调节音量，刷新生效'],
        enableFn: () => {
            preventVolumeTune = true
            document.addEventListener('click', handleFullScreenClick, true)
            document.addEventListener('dblclick', handleFullScreenDblClick, true)
        },
        disableFn: () => {
            preventVolumeTune = false
            document.removeEventListener('click', handleFullScreenClick, true)
            document.removeEventListener('dblclick', handleFullScreenDblClick, true)
        },
    },
    {
        type: 'switch',
        id: 'fullscreen-key-f-scrollable',
        name: '按 F 键全屏可滚动',
        description: ['需同时启用真全屏页面滚动'],
        enableFn: () => {
            window.addEventListener('keydown', handleKeyFPress, true)
        },
        disableFn: () => {
            window.removeEventListener('keydown', handleKeyFPress, true)
        },
    },
    {
        type: 'switch',
        id: 'screen-scrollable-enable-mini-player',
        name: '网页全屏滚动时 启用小窗播放器',
        description: ['会导致播放器内选集列表滚动失效', '实验功能，不支持真全屏'],
        enableFn: () => {
            Element.prototype.getBoundingClientRect = function () {
                if (
                    !document.fullscreenElement &&
                    isWebScreen() &&
                    (this.id === 'arc_toolbar_report' || this.id === 'playlistToolbar')
                ) {
                    const rect = origGetBoundingClientRect.call(this)
                    return new Proxy(rect, {
                        get(target, prop) {
                            return prop === 'top' ? 999999 : target[prop as keyof DOMRect]
                        },
                    })
                }
                return origGetBoundingClientRect.call(this)
            }

            cleanUp = useEventListener(window, 'scroll', () => {
                if (!document.fullscreenElement && isWebScreen()) {
                    const currIsMiniScreen = isMiniScreen()
                    if (!currIsMiniScreen && scrollY >= innerHeight * 1.05) {
                        playerGoTo('mini')
                    }
                    else if (currIsMiniScreen && scrollY < innerHeight * 1.05) {
                        playerGoTo('web')
                    }
                }
            })
        },
        disableFn: () => {
            Element.prototype.getBoundingClientRect = origGetBoundingClientRect
            cleanUp()
        },
    },
    {
        type: 'switch',
        id: 'screen-scrollable-move-header-bottom',
        name: '全屏滚动时 在视频底部显示顶栏',
        description: ['网页全屏/真全屏滚动时生效'],
    },
    {
        type: 'switch',
        id: 'video-page-exchange-player-position',
        name: '播放器和视频信息 交换位置',
    },
    {
        type: 'number',
        id: 'normalscreen-width',
        name: '普通播放宽度调节（-1禁用）',
        minValue: -1,
        maxValue: 100,
        step: 0.1,
        defaultValue: -1,
        disableValue: -1,
        addonText: 'vw',
        fn: (value: number) => {
            document.documentElement.style.setProperty('--normalscreen-width', `${value}vw`)
        },
    },
]
