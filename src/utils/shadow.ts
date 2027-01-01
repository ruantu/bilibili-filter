import { logger } from '@/utils/logger'
import { isPageBangumi, isPageDynamic, isPageFestival, isPagePlaylist, isPageSpace, isPageVideo } from './pageType'

type TagName = string

export class Shadow {
    private static instance: Shadow

    shadowStore = new Map<TagName, Set<ShadowRoot>>()

    cssStore = new Map<
        TagName,
        Set<{
            className: string
            css: string
        }>
    >()

    observerStore = new Map<TagName, Set<[MutationObserver, MutationObserverInit]>>()

    private constructor() {
        try {
            if (
                isPageVideo() ||
                isPageBangumi() ||
                isPageSpace() ||
                isPageDynamic() ||
                isPagePlaylist() ||
                isPageFestival()
            ) {
                this.hook()
            }
        } catch (err) {
            logger.error('hook shadow failed', err)
        }
    }

    static getInstance() {
        if (!Shadow.instance) {
            Shadow.instance = new Shadow()
        }
        return Shadow.instance
    }

    private hook() {
        // eslint-disable-next-line @typescript-eslint/no-this-alias
        const self = this
        const origAttachShadow = Element.prototype.attachShadow

        Element.prototype.attachShadow = function (init) {
            const shadowRoot = origAttachShadow.call(this, init)
            const tag = this.tagName

            const styles = self.cssStore.get(tag)
            styles?.forEach((v) => {
                const style = document.createElement('style')
                style.textContent = v.css
                style.setAttribute('bili-uid-cleaner-css', v.className)
                shadowRoot.appendChild(style)
            })

            if (self.shadowStore.has(tag)) {
                self.shadowStore.get(tag)!.add(shadowRoot)
            } else {
                self.shadowStore.set(tag, new Set([shadowRoot]))
            }

            if (self.observerStore.has(tag)) {
                for (const [observer, config] of self.observerStore.get(tag)!) {
                    observer.observe(shadowRoot, config)
                }
            }
            return shadowRoot
        }

        const origShadowInnerHTML = Object.getOwnPropertyDescriptor(ShadowRoot.prototype, 'innerHTML')
        Object.defineProperty(ShadowRoot.prototype, 'innerHTML', {
            get() {
                return origShadowInnerHTML!.get!.call(this)
            },
            set(value) {
                const tagName = this.host.tagName
                if (tagName && self.cssStore.has(tagName)) {
                    const shadowStyles = self.cssStore.get(tagName)
                    shadowStyles?.forEach((v) => {
                        value += `<style bili-uid-cleaner-css="${v.className}">${v.css}</style>`
                    })
                }
                origShadowInnerHTML!.set!.call(this, value)
            },
        })
    }

    addShadowStyle(tag: TagName, className: string, css: string) {
        tag = tag.toUpperCase()
        const curr = this.cssStore.get(tag)
        if (curr) {
            curr.add({ className: className, css: css })
        } else {
            this.cssStore.set(tag, new Set([{ className: className, css: css }]))
        }

        if (this.shadowStore.size) {
            const nodes = this.shadowStore.get(tag)
            nodes?.forEach((node) => {
                const style = document.createElement('style')
                style.textContent = css
                style.setAttribute('bili-uid-cleaner-css', className)
                node.appendChild(style)
            })
        }
    }

    removeShadowStyle(tag: TagName, className: string) {
        tag = tag.toUpperCase()
        const curr = this.cssStore.get(tag)
        if (curr) {
            for (const value of curr) {
                if (value.className === className) {
                    curr.delete(value)
                    break
                }
            }
        }

        if (this.shadowStore.size) {
            const nodes = this.shadowStore.get(tag)
            nodes?.forEach((node) => {
                node.querySelectorAll(`style[bili-uid-cleaner-css="${className}"]`).forEach((v) => v.remove())
            })
        }
    }

    addShadowObserver(tag: TagName, observer: MutationObserver, config: MutationObserverInit) {
        tag = tag.toUpperCase()
        const curr = this.observerStore.get(tag)
        if (curr) {
            curr.add([observer, config])
        } else {
            this.observerStore.set(tag, new Set([[observer, config]]))
        }

        if (this.shadowStore.size) {
            const nodes = this.shadowStore.get(tag)
            nodes?.forEach((node) => {
                observer.observe(node, config)
            })
        }
    }
}

const ShadowInstance = Shadow.getInstance()
export default ShadowInstance
