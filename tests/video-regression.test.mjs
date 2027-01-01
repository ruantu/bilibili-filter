import assert from 'node:assert/strict'
import test, { beforeEach } from 'node:test'
import { element, GM_setValue, hidden, observers, page, reads, storage, tick, unsafeWindow } from './mock-page.mjs'

const { uidListKey: key } = await import('@/utils/uid')
const owner = '.bili-video-card__info--owner'
const homeWork = '.bili-video-card, .feed-card, .bili-feed-card'
const homeCards = ':is(.feed-card, .bili-video-card.is-rcmd, .bili-feed-card)'
const recommendations = '.video-page-card-small, .video-page-operator-card-small, .recommend-video-card'
const view = (name, root) => page('video/pages/' + name.toLowerCase(), 'videoFilter' + name, root)

beforeEach(() => {
    storage.clear()
    observers.clear()
    reads.length = 0
    document.querySelectorAll = () => []
})

function author(uid, name) {
    const link = element({ tag: 'a', href: uid && '//space.bilibili.com/' + uid }, name)
    link.parents.a = link
    link.nodes['.bili-video-card__info--author'] = link.nodes['.bili-video-card__text:last-child'] = link
    return link
}

function cardWithAuthors(work, selector, links) {
    const card = element()
    for (const link of links) {
        link.parents[work] = card
        link.parents[selector] = link
        if (work === recommendations) {
            link.parents['.upname, .up-name'] = link
            link.parents['.right-container, .recommend-list-container, .up-panel-container'] = card
        }
    }
    card.nodes[selector] = links[0]
    card.querySelectorAll = (s) => s === selector ? links : []
    return card
}

for (const [route, work, selector] of [
    ['Homepage', homeWork, owner],
    ['Channel', '.bili-video-card, .feed-card', '.bili-video-card__author'],
    ['Search', '.bili-video-card, .video-list-item, .video-list > div', owner],
    ['Video', recommendations, '.info > .upname'],
    ['Popular', '.video-card, .rank-item', '.up-name'],
]) {
    test(route + ' 点第二作者只操作本人，批量屏蔽限定同作品、去重且不解除已有屏蔽', async () => {
        const a = author('111', '作者甲')
        const b = author('222', '作者乙')
        const unknown = author(null, '111')
        const foreign = author('333', '另一作品')
        const card = cardWithAuthors(work, selector, [a, b, unknown, author('222', '别名'), foreign])
        const another = cardWithAuthors(work, selector, [foreign])
        card.__vue__ = { videoData: { owner: { mid: 111 } } }
        const root = { querySelectorAll: (s) => s === '.user-list' ? [] : [card, another] }
        const { handler, editor, toggle } = await view(route, root)
        assert.equal(editor.id, key)
        assert.deepEqual(handler(unknown), [])
        const [single, group, copy] = handler(b)
        assert.match(single.name, /作者乙.*UID 222\)/)
        assert.match(group.name, /111、222/)
        assert.equal(copy.name, '复制主页链接')
        single.fn()
        await tick()
        assert.deepEqual(storage.get(key), ['222'])
        assert.deepEqual([hidden(card), hidden(another)], [true, false])
        const batch = handler(a).find((menu) => menu.name.includes('作品'))
        assert.match(batch.name, /111、222/)
        GM_setValue(key, ['222', '444'], true)
        batch.fn()
        await tick()
        assert.deepEqual(storage.get(key).sort(), ['111', '222', '444'])
        assert.ok(!handler(b).some((menu) => menu.name.includes('作品')))
        const remove = handler(b)[0]
        assert.match(remove.name, /^解除屏蔽.*222/)
        remove.fn()
        await tick()
        assert.deepEqual(storage.get(key).sort(), ['111', '444'])
        assert.equal(hidden(card), true)
        toggle.setEnabled(false)
        await tick()
        assert.equal(hidden(card), false)
        assert.deepEqual(handler(a), [])
        toggle.setEnabled(true)
        await tick()
        assert.equal(hidden(card), true)
        GM_setValue(key, [], true)
        await tick()
        assert.equal(hidden(card), false)
    })
}

test('复制主页链接只使用当前点击的作者 UID', async () => {
    const a = author('111', '同名')
    const b = author('222', '同名')
    const card = cardWithAuthors(homeWork, owner, [a, b])
    const { handler } = await view('Homepage', { querySelectorAll: () => [card] })
    const copied = []
    const descriptor = Object.getOwnPropertyDescriptor(globalThis, 'navigator')
    Object.defineProperty(globalThis, 'navigator', {
        configurable: true,
        value: { clipboard: { writeText: async (url) => copied.push(url) } },
    })
    try {
        await handler(b).find((item) => item.name === '复制主页链接').fn()
        assert.deepEqual(copied, ['https://space.bilibili.com/222'])
        assert.equal(storage.has(key), false)
    } finally {
        if (descriptor) Object.defineProperty(globalThis, 'navigator', descriptor)
        else delete globalThis.navigator
    }
})

test('播放页只按 UID 隐藏推荐，不触碰接下来播放缓存或读取旧规则', async () => {
    const a = author('111', '甲')
    const b = author('222', '乙')
    const cards = [a, b].map((link) => cardWithAuthors(recommendations, '.info > .upname', [link]))
    const related = [{ bvid: 'BV1ABC' }, { bvid: 'BV2ABC' }]
    const expected = structuredClone(related)
    const root = element()
    root.querySelectorAll = () => cards
    root.__vue__ = { $store: { state: { related } } }
    for (let i = 0; i < cards.length; i++) {
        cards[i].nodes['.info > a'] = element({ href: '/video/' + related[i].bvid })
        cards[i].nodes['.pic-box span.duration'] = element({}, '00:10')
        cards[i].nodes['.info > a p'] = element({}, '短视频')
    }
    storage.set(key, ['111'])
    const oldRules = {
        'video-related-filter-status': true,
        'video-duration-filter-status': true,
        'global-duration-filter-value': 60,
        'video-title-keyword-filter-status': true,
        'global-title-keyword-filter-value': ['短视频'],
        'video-bvid-filter-status': true,
        'global-bvid-filter-value': ['BV2ABC'],
    }
    for (const [name, value] of Object.entries(oldRules)) storage.set(name, value)
    unsafeWindow.document = { querySelector: () => root }
    try {
        const { handler } = await view('Video', root)
        assert.deepEqual(cards.map(hidden), [true, false])
        assert.ok(Object.keys(oldRules).every((name) => !reads.includes(name)))
        assert.deepEqual(related, expected)
        const title = element({ class: 'title' })
        title.parents['.right-container, .recommend-list-container'] = root
        title.parentElement = cards[1].nodes['.info > a']
        assert.deepEqual(handler(title), [])
    } finally {
        delete unsafeWindow.document
    }
})

test('播放页同一作者栏含多个链接时按点击的链接取 UID，空白处不推测身份', async () => {
    const a = author('111', '甲')
    const b = author('222', '乙')
    const bar = element({}, '甲、乙')
    bar.querySelectorAll = (s) => s === 'a' ? [a, b] : []
    const card = cardWithAuthors(recommendations, '.info > .upname', [bar])
    const { handler } = await view('Video', { querySelectorAll: () => [card] })
    b.parents['.upname, .up-name'] = bar
    b.parents['.right-container, .recommend-list-container, .up-panel-container'] = card
    assert.deepEqual(handler(bar), [])
    const [single, all] = handler(b)
    assert.match(single.name, /乙.*UID 222\)/)
    assert.match(all.name, /111、222/)
    single.fn()
    await tick()
    assert.equal(hidden(card), true)
    bar.querySelectorAll = (s) => s === 'a' ? [a] : []
    const unknown = element({}, '乙')
    unknown.parents['.upname, .up-name'] = bar
    unknown.parents['.right-container, .recommend-list-container, .up-panel-container'] = card
    assert.deepEqual(handler(unknown), [])
})

test('排行榜切榜时作品数据与链接冲突、作者链接损坏均不借用缓存的 UID', async () => {
    storage.set(key, ['111'])
    const link = author(null, '甲')
    const card = cardWithAuthors('.video-card, .rank-item', '.up-name', [link])
    card.attributes.class = 'rank-item'
    card.attributes['data-rank'] = '1'
    card.parents['.rank-list-wrap'] = { __vue__: { list: [{ bvid: 'BV1ABC', owner: { mid: 111 } }] } }
    const work = element({ href: '/video/BV2ABC' })
    card.nodes['a.video-name, .info a[href*="/video/"], .video-card__content > a'] = work
    const root = element()
    root.querySelectorAll = () => [card]
    const { handler } = await view('Popular', root)
    assert.equal(hidden(card), false)
    assert.deepEqual(handler(link), [])
    work.attributes.href = '/video/BV1ABC'
    link.attributes.href = '//space.bilibili.com.invalid/222'
    assert.deepEqual(handler(link), [])
    link.attributes.href = ''
    assert.deepEqual(handler(link), [])
    link.attributes.href = null
    assert.match(handler(link)[0].name, /UID 111\)/)
    Object.defineProperty(card.parents['.rank-list-wrap'], '__vue__', {
        get() {
            throw Error('读取失败')
        },
    })
    assert.deepEqual(handler(link), [])
})

test('播放页联合投稿人面板不混入其他推荐作品', async () => {
    const a = author('111', '甲')
    const b = author('222', '乙')
    const panel = cardWithAuthors('.up-panel-container', '.staff-info .staff-name, .up-name', [a, b])
    const other = cardWithAuthors(recommendations, '.info > .upname', [author('333', '丙')])
    b.parents['.right-container, .recommend-list-container, .up-panel-container'] = panel
    b.parents['.staff-info'] = panel
    b.parents['.staff-name'] = b
    const { handler } = await view('Video', { querySelectorAll: () => [other] })
    const [single, all] = handler(b)
    assert.match(single.name, /乙.*UID 222\)/)
    all.fn()
    await tick()
    assert.deepEqual(storage.get(key), ['111', '222'])
    assert.equal(hidden(other), false)
})

test('多个搜索用户容器分别检测，不能将其他用户当成合作者', async () => {
    const a = author('111', '同名')
    const b = author('222', '同名')
    const users = [a, b].map((link) => {
        const user = element()
        link.parents['div.user-list .info-card'] = link
        link.parents['div.user-list'] = user
        link.parents['a.user-name'] = link
        user.nodes['a.user-name'] = link
        return user
    })
    const root = { querySelectorAll: (s) => s === '.user-list' ? users : [] }
    const { handler } = await view('Search', root)
    assert.ok(!handler(b).some((menu) => menu.name.includes('作品')))
    handler(b)[0].fn()
    await tick()
    assert.deepEqual(users.map(hidden), [false, true])
})

test('首页嵌套推荐卡复用时清理真正检查的外层标记，重新挂载时也重查', async () => {
    storage.set(key, ['111'])
    const link = author('111', '甲')
    const inner = cardWithAuthors(homeWork, owner, [link])
    const outer = element()
    outer.nodes['.bili-video-card'] = inner
    outer.parents[homeCards] = outer
    outer.matches = (s) => s === homeCards
    inner.parentElement = outer
    link.parents[homeCards] = inner
    const root = element()
    root.querySelectorAll = (query) => query.includes(':not') && outer.hasAttribute('visited') ? [] : [outer]
    await view('Homepage', root)
    const { callback } = observers.get(root)
    assert.equal(hidden(outer), true)
    link.attributes.href = '//space.bilibili.com/222'
    callback([{ type: 'attributes', target: link }])
    await tick()
    assert.equal(hidden(outer), false)
    link.attributes.href = '//space.bilibili.com/111'
    callback([{ type: 'childList', target: root, addedNodes: [outer], removedNodes: [] }])
    await tick()
    assert.equal(hidden(outer), true)
})

test('分区卡作者节点外层的空间链接发生变化时重新检查', async () => {
    storage.set(key, ['111'])
    const label = element({}, '甲')
    const anchor = author('111', '甲')
    const card = cardWithAuthors('.bili-video-card, .feed-card', '.bili-video-card__author', [label])
    label.parents.a = anchor
    anchor.nodes['.bili-video-card__author'] = label
    anchor.parents['.feed-card'] = card
    const root = element()
    root.querySelectorAll = (query) => query.includes(':not') && card.hasAttribute('visited') ? [] : [card]
    await view('Channel', root)
    assert.equal(hidden(card), true)
    anchor.attributes.href = '//space.bilibili.com/222'
    observers.get(root).callback([{ type: 'attributes', target: anchor }])
    await tick()
    assert.equal(hidden(card), false)
})
