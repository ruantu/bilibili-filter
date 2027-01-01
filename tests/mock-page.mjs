import { registerHooks } from 'node:module'

export const storage = new Map()
export const reads = []
export const hooks = []
export const observers = new Map()
export const shadowStore = new Map()
export const listeners = new Map()
export const GM_addValueChangeListener = (key, fn) => {
    if (!listeners.has(key)) listeners.set(key, new Set())
    listeners.get(key).add(fn)
    return listeners.get(key).size
}
export const GM_getValue = (key, fallback) => {
    reads.push(key)
    return structuredClone(storage.has(key) ? storage.get(key) : fallback)
}
export const GM_setValue = (key, value, remote = false) => {
    const old = storage.get(key)
    storage.set(key, structuredClone(value))
    for (const fn of listeners.get(key) ?? []) fn(key, old, structuredClone(value), remote)
}
export const unsafeWindow = {}

globalThis.document = { readyState: 'complete', querySelectorAll: () => [] }
globalThis.location = new URL('https://search.bilibili.com/')
globalThis.Element = class {
    static [Symbol.hasInstance](node) {
        return !!node?.attributes
    }
}
globalThis.MutationObserver = class {
    constructor(callback) {
        this.callback = callback
    }
    observe(target, options) {
        observers.set(target, { callback: this.callback, options })
    }
}
globalThis.requestAnimationFrame = (fn) => fn()
globalThis.fetch = () => {
    throw Error('测试不应发起请求')
}

const pages = [
    'Live',
    'Homepage',
    'Video',
    'Playlist',
    'Bangumi',
    'Search',
    'Channel',
    'Popular',
    'Dynamic',
    'Space',
    'Festival',
]

const mocks = {
    '$': import.meta.url,
    vue: 'export const ref = value => ({ value })',
    '@/config': 'export default {filterVisitSign:"visited", filterHideSign:"hidden"}',
    '@/utils/fetch': `import {hooks} from '${import.meta.url}'; export default {addPostFn: fn => hooks.push(fn)}`,
    '@/utils/shadow': `import {shadowStore} from '${import.meta.url}'
        export default {shadowStore, addShadowObserver(){}}`,
    '@/utils/pageType': pages.map((page) => `export const isPage${page} = () => ${page !== 'Live'}`).join('\n'),
}

registerHooks({
    resolve(id, context, next) {
        if (Object.hasOwn(mocks, id)) {
            const url = id === '$' ? import.meta.url : 'data:text/javascript,' + encodeURIComponent(mocks[id])
            return { shortCircuit: true, url }
        }
        if (id.startsWith('@/')) {
            return next(new URL('../src/' + id.slice(2) + '.ts', import.meta.url).href, context)
        }
        if (context.parentURL?.endsWith('.ts') && id.startsWith('.')) {
            return next(id + '.ts', context)
        }
        return next(id, context)
    },
})

export const element = (attributes = {}, textContent = '') => ({
    attributes,
    textContent,
    nodes: {},
    parents: {},
    classList: { contains: (name) => attributes.class === name },
    matches: (selector) => selector === attributes.tag,
    querySelector(selector) {
        return this.nodes[selector] ?? null
    },
    querySelectorAll(selector) {
        const node = this.querySelector(selector)
        return node ? [node] : []
    },
    closest(selector) {
        return this.parents[selector] ?? null
    },
    getAttribute: (key) => attributes[key] ?? null,
    hasAttribute: (key) => Object.hasOwn(attributes, key),
    setAttribute: (key, value) => {
        attributes[key] = value
    },
    removeAttribute: (key) => {
        delete attributes[key]
    },
    style: {
        priorities: {},
        getPropertyPriority(key) {
            return this.priorities[key] ?? ''
        },
        setProperty(key, value, priority = '') {
            this[key] = value
            this.priorities[key] = priority
        },
        removeProperty(key) {
            delete this[key]
            delete this.priorities[key]
        },
    },
})

export const tick = () => new Promise((resolve) => setImmediate(resolve))
export const hidden = (card) => card.hasAttribute('hidden') || card.style.display === 'none'

export async function page(path, prefix, target) {
    document.querySelector = () => target
    const module = await import('../src/modules/filters/variety/' + path + '.ts')
    const { uidEditor } = await import('@/modules/filters/core/uid')
    const { filterSwitches } = await import('@/modules/filters/settings')
    const toggle = filterSwitches[path.split('/')[0]]
    toggle.setEnabled(false)
    const handler = module[prefix + 'Handler']
    await module[prefix + 'Entry']()
    toggle.setEnabled(true)
    await tick()
    return { editor: uidEditor, toggle, handler }
}
