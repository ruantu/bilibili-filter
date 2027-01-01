import assert from 'node:assert/strict'
import { beforeEach, test } from 'node:test'
import { element, GM_setValue, hidden, listeners, observers, page, storage, tick } from './mock-page.mjs'

const { UidFilter, uidFromSpaceUrl } = await import('@/modules/filters/core/uid')
const { checkCards, scheduleCheck } = await import('@/modules/filters/core/core')
const { uidListKey } = await import('@/utils/uid')

beforeEach(() => storage.clear())

test('空间地址不能借助路径回退、更换域名、控制字符或反斜杠把来源指向另一账号', () => {
    const base = 'https://space.bilibili.com/111/'
    for (const path of ['../222', '.%2e/222', '%2E./222', '%2e%2E/222', '..\\222', 'a/../../222', '.\t./222']) {
        assert.equal(new URL(base + path).pathname, '/222')
        assert.equal(uidFromSpaceUrl(base + path), undefined)
    }
    for (const link of ['//space.bilibili.com@invalid.test/11', '//space.bilibili.com/11%2f12', 123, {}, null]) {
        assert.equal(uidFromSpaceUrl(link), undefined)
    }
    assert.equal(uidFromSpaceUrl(base + 'dynamic?link=../222#../222'), '111')
    assert.equal(uidFromSpaceUrl(base + '..\u0000'), undefined)
    assert.equal(uidFromSpaceUrl(' //SPACE.BILIBILI.COM/00111#222 '), '111')
})

test('跨标签更新去重，同名单订阅者都刷新，失焦期间漏掉的通知在聚焦或启用时补读', async () => {
    const filter = new UidFilter('video')
    const key = uidListKey
    const focus = []
    const updates = []
    const refresh = () => updates.push('main')
    globalThis.window = { addEventListener: (type, fn) => { if (type === 'focus') focus.push(fn) } }
    try {
        filter.load(refresh)
        filter.load(refresh)
        filter.load(() => updates.push('other'))
        filter.enable()
        assert.equal(listeners.get(key).size, 1)
        updates.length = 0
        assert.equal(focus.length, 1)
        GM_setValue(key, ['111'], true)
        GM_setValue(key, ['0111', 111], true)
        assert.deepEqual(updates, ['main', 'other'])
        assert.equal(filter.matches('111'), true)
        storage.set(key, ['222'])
        focus[0]()
        assert.deepEqual(updates, ['main', 'other', 'main', 'other'])
        assert.equal(filter.matches('111'), false)
        assert.equal(filter.matches('222'), true)
        filter.disable()
        storage.set(key, ['333'])
        filter.enable()
        assert.equal(filter.matches('222'), false)
        assert.equal(filter.matches('333'), true)
    } finally {
        delete globalThis.window
    }
})

test('专栏添加、评论移除同一个 UID，菜单、内存和持久化保持一致', async () => {
    const a = new UidFilter('article')
    const b = new UidFilter('comment')
    a.enable()
    b.enable()
    const add = []
    a.addMenu(add, 111, '模拟昵称')
    add[0].fn()
    await tick()
    assert.equal(b.matches('111'), true)
    const remove = []
    b.addMenu(remove, '111', '改名后')
    assert.match(remove[0].name, /^解除屏蔽/)
    remove[0].fn()
    await tick()
    assert.equal(a.matches('111'), false)
    assert.deepEqual(storage.get(uidListKey), [])
})

test('同一帧跨列表重查互不覆盖，卡片复用和名单更改取最新值', () => {
    const prior = globalThis.requestAnimationFrame
    const frames = []
    globalThis.requestAnimationFrame = (fn) => frames.push(fn)
    try {
        const filter = new UidFilter('video')
        storage.set(uidListKey, ['111'])
        filter.enable()
        const first = element({ mid: '111' })
        const reused = element({ mid: '111' })
        const other = element({ mid: '222' })
        const mid = (el) => el.getAttribute('mid')
        const fullChecks = []
        const check = scheduleCheck((incremental) => {
            fullChecks.push(!incremental)
            checkCards([first, reused], filter, mid)
        })
        const otherCheck = scheduleCheck(() => checkCards([other], filter, mid, 'style'))
        check(true)
        check()
        otherCheck()
        check(true)
        assert.equal(frames.length, 2)
        reused.attributes.mid = '222'
        GM_setValue(uidListKey, ['222'], true)
        for (const fn of frames.splice(0).reverse()) fn()
        assert.deepEqual(fullChecks, [true])
        assert.deepEqual([first, reused, other].map(hidden), [false, true, true])
        check()
        otherCheck()
        filter.disable()
        for (const fn of frames.splice(0)) fn()
        assert.deepEqual([first, reused, other].map(hidden), [false, false, false])
        assert.equal(first.hasAttribute('visited'), false)
    } finally {
        globalThis.requestAnimationFrame = prior
    }
})

test('作者数据读取失败时恢复当前卡片，不影响相邻作品或页面原有隐藏样式', () => {
    const filter = new UidFilter('comment')
    storage.set(uidListKey, ['111'])
    filter.enable()
    for (const mode of ['style', 'sign']) {
        const card = element()
        const other = element()
        checkCards([card], filter, () => '111', mode)
        assert.equal(hidden(card), true)
        checkCards([card, other], filter, (current) => {
            if (current === card) throw Error('暂时不可用')
            return '111'
        }, mode)
        assert.deepEqual([hidden(card), hidden(other)], [false, true])
    }
    const siteHidden = element()
    siteHidden.style.display = 'none'
    checkCards([siteHidden], filter, () => undefined, 'style')
    assert.equal(hidden(siteHidden), true)
    const flex = element()
    flex.style.display = 'flex'
    checkCards([flex], filter, () => '111', 'style')
    checkCards([flex], filter, () => undefined, 'style')
    assert.equal(flex.style.display, 'flex')
})

test('专栏搜索逐列表识别作者，跳过非空间链接，右键批量操作不包含相邻作品，外部改动和复用均重判', async () => {
    const target = element()
    const make = (uids) => {
        const card = element()
        const author = card.nodes['.atc-author'] = element()
        const links = uids.map((uid) => element({ href: uid ? '//space.bilibili.com/' + uid : '/read/cv2' }, '作者' + uid))
        author.querySelectorAll = (s) => s === 'a[href]' ? links : []
        author.parents['div.media-list > *'] = card
        for (const link of links) {
            link.parents['.atc-author'] = author
            link.parents['a[href]'] = link
        }
        return { card, links }
    }
    const first = make(['111'])
    const second = make([null, '222', '333'])
    const third = make([null])
    const lists = [{ children: [first.card] }, { children: [second.card, third.card] }]
    target.querySelectorAll = (s) => s === 'div.media-list' ? lists : []
    const { handler, editor } = await page('article/pages/searchArticle', 'articleFilter', target)
    assert.deepEqual(handler(second.links[0]), [])
    const unknown = element({}, '未识别的合作者')
    unknown.parents['.atc-author'] = first.card.nodes['.atc-author']
    assert.deepEqual(handler(unknown), [])
    const [single, group] = handler(second.links[2])
    assert.match(single.name, /作者333.*UID 333/)
    group.fn()
    await tick()
    assert.deepEqual(storage.get(editor.id), ['222', '333'])
    assert.deepEqual([first.card, second.card, third.card].map(hidden), [false, true, false])
    GM_setValue(editor.id, ['111'], true)
    await tick()
    assert.deepEqual([first.card, second.card, third.card].map(hidden), [true, false, false])
    first.links[0].attributes.href = '//space.bilibili.com/222'
    observers.get(target).callback()
    await tick()
    assert.equal(hidden(first.card), false)
})
