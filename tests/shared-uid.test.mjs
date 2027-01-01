import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { beforeEach, test } from 'node:test'
import { runInNewContext } from 'node:vm'
import { element, GM_setValue, hidden, listeners, observers, reads, shadowStore, storage, tick } from './mock-page.mjs'

const { readUidList, uidListKey } = await import('@/utils/uid')
const { uidEditor, uidFilters } = await import('@/modules/filters/core/uid')
const { filterSwitches } = await import('@/modules/filters/settings')
const { filterContextMenuHandlers, loadFilters } = await import('@/modules/filters/index')

beforeEach(() => {
    storage.clear()
    reads.length = 0
})

test('脚本标识、下载和更新地址指向 bilibili-filter 的正式版本', () => {
    const source = readFileSync(new URL('../vite.config.ts', import.meta.url), 'utf8')
    const metadata = source.match(/userscript:\s*(\{[^]*?\n            \}),/)[1]
    const script = runInNewContext('(' + metadata + ')')
    assert.equal(script.name, 'bilibili 过滤大师')
    const repo = 'https://github.com/ruantu/bilibili-filter'
    assert.equal(script.namespace, repo)
    assert.equal(script.homepage, repo)
    assert.equal(script.downloadURL, `${repo}/releases/latest/download/bilibili-filter.user.js`)
    assert.equal(script.updateURL, `${repo}/releases/latest/download/bilibili-filter.meta.js`)
})

test('启动只读取当前脚本的共享名单和四个开关，不导入、修改或删除其他数据', () => {
    const previous = new Map([
        ['global-uploader-uid-filter-value', ['11']],
        ['global-comment-uid-filter-value', ['22']],
        ['dyn-uploader-uid-filter-value', ['33']],
        ['global-article-author-uid-filter-value', ['44']],
        ['BILICLEANER_global-uploader-filter-value', ['55', '模拟昵称']],
        ['global-comment-username-filter-value', ['66']],
        ['homepage-uploader-filter-status', false],
        ['global-uploader-uid-filter-status', false],
        ['video-comment-username-filter-status', true],
        ['dyn-uploader-filter-status', true],
        ['search-article-author-filter-status', false],
    ])
    for (const [key, value] of previous) storage.set(key, structuredClone(value))
    for (const item of Object.values(filterSwitches)) item.load()
    assert.deepEqual(readUidList(), { valid: true, values: [] })
    assert.deepEqual(Object.values(filterSwitches).map((item) => item.enabled.value), [true, false, false, true])
    assert.deepEqual(new Set(reads), new Set([uidListKey, ...Object.values(filterSwitches).map((item) => item.id)]))
    assert.deepEqual(storage, previous)
    const menus = []
    uidFilters.video.addMenu(menus, '11')
    assert.match(menus[0].name, /^屏蔽/)
    menus[0].fn()
    assert.deepEqual(storage.get(uidListKey), ['11'])
    for (const [key, value] of previous) assert.deepEqual(storage.get(key), value)
})

test('共享名单只读取当前记录，归一化去重且不自动改写原始数据', () => {
    const list = ['0011', 22, '11', '90071992547409931']
    storage.set(uidListKey, list.slice())
    assert.deepEqual(readUidList(), { valid: true, values: ['11', '22', '90071992547409931'] })
    assert.deepEqual(storage.get(uidListKey), list)
    assert.deepEqual(reads, [uidListKey])
})

test('名单数据异常时保留可识别部分，只读直到修复', () => {
    const broken = ['44', 0, {}, Number.MAX_SAFE_INTEGER + 1]
    storage.set(uidListKey, structuredClone(broken))
    assert.deepEqual(readUidList(), { valid: false, values: ['44'] })
    assert.deepEqual(storage.get(uidListKey), broken)
    storage.set(uidListKey, null)
    assert.deepEqual(readUidList(), { valid: false, values: [] })
    assert.equal(storage.get(uidListKey), null)
    storage.set(uidListKey, ['44'])
    assert.deepEqual(readUidList(), { valid: true, values: ['44'] })
})

test('菜单只注册页面净化与过滤设置，能分别打开，直播内嵌页不重复注册', () => {
    const file = readFileSync(new URL('../src/main.ts', import.meta.url), 'utf8')
    const menu = file.slice(file.indexOf('const menu ='), file.indexOf('logger.info('))
    const commands = new Map()
    const toggled = []
    const invoke = (live) => runInNewContext(menu + '\nmenu()', {
        self: {}, top: {}, isPageLive: () => live,
        useRulePanelStore: () => ({ toggle: () => toggled.push('rule') }),
        useFilterPanelStore: () => ({ toggle: () => toggled.push('filter') }),
        GM_registerMenuCommand: (name, fn) => commands.set(name, fn),
    })
    invoke(true)
    assert.equal(commands.size, 0)
    invoke(false)
    assert.deepEqual([...commands.keys()], ['✅ 页面净化', '✅ 过滤设置'])
    for (const fn of commands.values()) fn()
    assert.deepEqual(toggled, ['rule', 'filter'])
})

test('新脚本四个开关独立保存，重新加载只使用各自的设置', () => {
    const items = Object.values(filterSwitches)
    for (const item of items) item.load()
    for (const item of items) item.setEnabled(!item.enabled.value)
    assert.deepEqual(items.map((item) => storage.get(item.id)), [false, true, true, false])
    for (const item of items) item.load()
    assert.deepEqual(items.map((item) => item.enabled.value), [false, true, true, false])
    storage.set(filterSwitches.dynamic.id, false)
    filterSwitches.dynamic.load()
    assert.deepEqual(items.map((item) => item.enabled.value), [false, true, false, false])
    assert.equal(storage.has(uidListKey), false)
})

test('开关存储异常不影响其他范围，失败不改变已生效的状态', (t) => {
    const { video, article } = filterSwitches
    video.load()
    assert.equal(video.enabled.value, true)
    storage.set(video.id, 'invalid')
    video.load()
    assert.match(video.error.value, /格式/)
    const getter = storage.get.bind(storage)
    t.mock.method(storage, 'get', (key) => {
        if (key === video.id) throw Error('读取失败')
        return getter(key)
    })
    video.load()
    assert.match(video.error.value, /读取/)
    article.load()
    assert.equal(article.enabled.value, true)
    t.mock.method(storage, 'set', () => { throw Error('写入失败') })
    video.setEnabled(false)
    assert.match(video.error.value, /保存/)
    assert.equal(video.enabled.value, true)
    assert.equal(uidFilters.video.isEnable, true)
})

test('同一 UID 在四类页面和顶栏右键轮流添加、移除，编辑器和跨标签变更刷新全部已启用范围', async () => {
    const link = () => element({ tag: 'a', href: '//space.bilibili.com/123' }, '同一作者')
    const video = element()
    const owner = video.nodes['.info > .upname'] = link()
    owner.parents.a = owner.parents['.upname, .up-name'] = owner
    owner.parents['.right-container, .recommend-list-container, .up-panel-container'] = video
    const recommendations = { querySelectorAll: () => [video] }

    const comment = Object.assign(element(), { tagName: 'BILI-COMMENT-THREAD-RENDERER', __data: { mid: 123 } })
    const user = element({}, '最新昵称')
    user.parentElement = { id: 'user-name', getRootNode: () => ({ host: comment }) }
    shadowStore.set(comment.tagName, new Set([{ host: comment }]))

    const feed = element()
    const post = element()
    const publisher = post.nodes['.bili-dyn-title__text'] = element({ 'data-mid': '0123' })
    publisher.parents['.bili-dyn-title__text'] = publisher
    publisher.parents['.bili-dyn-list__item'] = post
    post.nodes['.bili-dyn-item__body, .bili-dyn-item__header'] = element()
    feed.nodes['.bili-dyn-list-tabs'] = element()
    feed.querySelectorAll = () => [post]

    const nav = element()
    const header = { querySelectorAll: () => [nav] }
    const navUser = nav.nodes['.user-name'] = element({ 'data-uid': '123' })
    navUser.parents['.user-name'] = navUser
    navUser.parents['#biliHeaderDynScrollCon .dynamic-all > a'] = nav

    const article = element()
    const author = article.nodes['.atc-author'] = link()
    author.parents['.atc-author'] = author.parents['a[href]'] = author
    const list = { children: [article] }
    const articles = { querySelectorAll: () => [list] }
    const roots = {
        '#reco_list, .recommend-list-v1, .recommend-list-container': recommendations,
        '.bili-dyn-home--member': feed,
        '.right-entry': header,
        'div.search-content': articles,
    }
    document.querySelector = (selector) => roots[selector] ?? null
    const focus = []
    globalThis.window = { addEventListener: (name, fn) => { if (name === 'focus') focus.push(fn) } }
    try {
        for (const item of Object.values(filterSwitches)) item.setEnabled(false)
        storage.clear()
        loadFilters()
        await tick()
        assert.deepEqual(Object.values(filterSwitches).map((item) => item.enabled.value), [true, false, false, true])
        filterSwitches.comment.setEnabled(true)
        filterSwitches.dynamic.setEnabled(true)
        assert.equal(listeners.get(uidListKey).size, 1)

        const cards = [video, comment, post, nav, article]
        const targets = [owner, user, publisher, navUser, author]
        const menu = (target) => filterContextMenuHandlers.flatMap((handler) => handler(target))
            .filter((item) => item.name.includes('UID'))
        const all = (value) => assert.deepEqual(cards.map(hidden), Array(5).fill(value))
        const click = (target, expected) => {
            const actions = menu(target)
            assert.equal(actions.length, 1, actions.map((item) => item.name).join(' / '))
            assert.match(actions[0].name, expected)
            actions[0].fn()
        }

        for (const [i, target] of targets.entries()) {
            click(target, /^屏蔽.*UID 123/)
            assert.deepEqual(storage.get(uidListKey), ['123'])
            all(true)
            click(targets[(i + 1) % targets.length], /^解除屏蔽.*UID 123/)
            assert.deepEqual(storage.get(uidListKey), [])
            all(false)
        }
        assert.deepEqual(
            new Set(storage.keys()),
            new Set([uidListKey, filterSwitches.comment.id, filterSwitches.dynamic.id]),
        )
        storage.set(uidListKey, ['123'])
        uidEditor.saveFn()
        all(true)
        GM_setValue(filterSwitches.comment.id, false, true)
        assert.equal(filterSwitches.comment.enabled.value, false)
        assert.deepEqual(cards.map(hidden), [true, false, true, true, true])
        assert.deepEqual(menu(user), [])
        storage.set(filterSwitches.comment.id, true)
        for (const fn of focus) fn()
        all(true)
        assert.equal(filterSwitches.comment.enabled.value, true)
        GM_setValue(uidListKey, [], true)
        all(false)

        GM_setValue(uidListKey, ['123'], true)
        all(true)
        list.children = []
        filterSwitches.article.setEnabled(false)
        author.attributes.href = '//space.bilibili.com/555'
        list.children = [article]
        observers.get(articles).callback([{ addedNodes: [article] }])
        assert.equal(hidden(article), false)
        nav.style.setProperty('display', 'flex')
        observers.get(header).callback([])
        assert.equal(hidden(nav), true)
        filterSwitches.dynamic.setEnabled(false)
        assert.equal(nav.style.display, 'flex')
        assert.equal(hidden(post), false)
        assert.deepEqual(menu(navUser), [])
    } finally {
        delete globalThis.window
    }
})
