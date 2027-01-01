import { GM_registerMenuCommand } from '$'
import { createPinia } from 'pinia'
import { createApp } from 'vue'
import App from './App.vue'
import { loadModules } from './modules'
import { useFilterPanelStore, useRulePanelStore } from './stores/view'
import css from './style.css?style'
import { waitForBody } from './utils/init'
import { logger } from '@/utils/logger'
import { isPageLive } from './utils/pageType'

const redirect = () => {
    if (location.host === 'www.bilibili.com' && location.pathname === '/index.html') {
        window.location.replace('https://www.bilibili.com/')
    }
}

const main = () => {
    const wrap = document.createElement('div')
    wrap.id = 'bili-uid-cleaner'
    const root = wrap.attachShadow({ mode: 'open' })
    root.append(css)
    waitForBody().then(() => document.body.appendChild(wrap))

    const app = createApp(App as any)
    app.config.errorHandler = (err, vm, info) => {
        logger.error('Vue:', err)
        logger.error('Component:', vm)
        logger.error('Info:', info)
    }

    const pinia = createPinia()
    app.use(pinia)

    app.mount(
        (() => {
            const node = document.createElement('div')
            root.appendChild(node)
            return node
        })(),
    )
}

const menu = () => {
    if (isPageLive() && self !== top) {
        return
    }

    const ruleStore = useRulePanelStore()
    const filterStore = useFilterPanelStore()

    GM_registerMenuCommand('✅ 页面净化', () => ruleStore.toggle())
    GM_registerMenuCommand('✅ 过滤设置', () => filterStore.toggle())
}

logger.info(`mode: ${import.meta.env.MODE}, url: ${location.href}`)

for (const fn of [redirect, loadModules, main, menu]) {
    try {
        fn()
    } catch (err) {
        logger.error(`main.ts ${fn.name} error`, err)
    }
}
