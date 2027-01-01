import test, { beforeEach } from 'node:test'
import assert from 'node:assert/strict'
import { element, hidden, hooks, observers, page, reads, shadowStore, storage, tick } from './mock-page.mjs'

const { UidFilter, uidEditor, uidFilters, normalizeUid, uidFromSpaceUrl } = await import('@/modules/filters/core/uid')
const uid = '90071992547409931'
const href = '//space.bilibili.com/' + uid + '/dynamic?from=fixture'
const nickname = '模拟昵称'
const legacy = [nickname, uid]
const { uidListKey } = await import('@/utils/uid')

beforeEach(() => {
    storage.clear()
    observers.clear()
    shadowStore.clear()
    hooks.length = 0
    reads.length = 0
    document.querySelectorAll = () => []
})

test('精确解析 UID 和空间链接，拒绝无效值、精度丢失和伪装域名', () => {
    assert.equal(normalizeUid(123), '123')
    assert.equal(normalizeUid(' 000' + uid + ' '), uid)
    const invalid = [0, -1, 0.1, Infinity, null, undefined, {}, Number(uid), '', '00', '1e2', '-1', '12a', nickname]
    for (const bad of invalid) {
        assert.equal(normalizeUid(bad), undefined)
    }
    for (const prefix of ['', 'https:', 'http:']) assert.equal(uidFromSpaceUrl(prefix + href), uid)
    const badLinks = ['//space.bilibili.com/123abc', '//space.bilibili.com.evil/12', '//example.org/?q=' + href, '/video/123']
    for (const bad of badLinks) {
        assert.equal(uidFromSpaceUrl(bad), undefined)
    }
})

const keys = {
    video: 'global-uploader-filter-value',
    article: 'global-article-author-filter-value',
    comment: 'global-comment-username-filter-value',
    dynamic: 'dyn-uploader-filter-value',
}

test('四类共用 UID 编辑器，只读取当前脚本的共享名单', () => {
    assert.equal(uidEditor.id, uidListKey)
    const filter = new UidFilter('video')
    filter.enable()
    assert.deepEqual(reads, [uidListKey])
    assert.equal(storage.size, 0)
})

for (const scope of Object.keys(keys)) {
    test(scope + ' 旧昵称隔离、去重、添加、重新加载、移除和编辑', async () => {
        const filter = new UidFilter(scope)
        const editor = uidEditor
        storage.set(keys[scope], legacy)
        const menus = []
        filter.addMenu(menus, uid, nickname)
        assert.equal(menus.length, 0)
        filter.enable()
        assert.equal(filter.matches(uid), false)
        filter.addMenu(menus, undefined, uid)
        filter.addMenu(menus, uid, nickname)
        assert.equal(menus.length, 1)
        assert.match(menus[0].name, /^屏蔽/)
        storage.set(editor.id, ['17'])
        menus[0].fn()
        menus[0].fn()
        assert.deepEqual(storage.get(editor.id), [uid, '17'])
        const reloaded = new UidFilter(scope)
        reloaded.enable()
        assert.equal(reloaded.matches(uid), true)
        assert.equal(reloaded.matches(nickname), false)
        reloaded.addMenu(menus, uid, '新昵称')
        assert.match(menus[1].name, /^解除屏蔽/)
        menus[1].fn()
        assert.deepEqual(storage.get(editor.id), ['17'])
        editor.saveFn()
        assert.equal(filter.matches(uid), false)
        assert.equal(filter.matches('17'), true)
        assert.equal(editor.normalizeLine(' 017 '), '17')
        assert.equal(editor.normalizeLine(nickname), undefined)
        assert.ok(!reads.includes(keys[scope]))
        assert.deepEqual(storage.get(keys[scope]), legacy)
    })
}

const ownerSelector = '.bili-video-card__info--owner'
const authorSelector = '.bili-video-card__info--author'

function fixture(owner, url = href, name = nickname) {
    const card = element()
    const link = element({ href: url, tag: 'a' }, name)
    const label = element({}, name)
    label.parents[owner] = link
    link.parents.a = link
    link.nodes[authorSelector] = card.nodes[authorSelector] = label
    link.nodes['.bili-video-card__text:last-child'] = label
    card.nodes[owner] = link
    return { card, link, label }
}

for (const [route, owner] of [
    ['Homepage', ownerSelector],
    ['Channel', '.bili-video-card__author'],
    ['Video', '.info > .upname'],
    ['Search', ownerSelector],
    ['Popular', '.up-name'],
    ['Article', '.atc-author'],
]) {
    test(route + ' 实际菜单、同 UID 改名、同名不同 UID、缺失 UID 和禁用恢复', async () => {
        const { card, label, link } = fixture(owner)
        const renamed = fixture(owner, href, '改名后').card
        const other = fixture(owner, '//space.bilibili.com/17').card
        const missing = fixture(owner, null, uid).card
        const cards = [card, renamed, other, missing]
        const target = element()
        target.querySelectorAll = (selector) => {
            if (selector === '.user-list') return []
            if (selector === 'div.media-list') return [target.nodes[selector]]
            return cards
        }
        target.nodes['div.media-list'] = { children: cards }
        if (route === 'Video') {
            label.attributes.class = 'name'
            label.parents['.right-container, .recommend-list-container, .up-panel-container'] = target
            label.parents['.upname, .up-name'] = link
        }
        if (route === 'Popular') {
            link.parents['.video-card, .rank-item'] = card
            link.attributes.href = null
            card.__vue__ = { videoData: { owner: { mid: uid, name: nickname } } }
            renamed.attributes.class = 'rank-item'
            renamed.attributes['data-rank'] = '2'
            renamed.nodes[owner].attributes.href = null
            renamed.parents['.rank-list-wrap'] = { __vue__: { list: [null, { owner: { mid: uid, name: '改名后' } }] } }
        }
        if (route === 'Article') link.nodes['.lh_xs'] = label
        const article = route === 'Article'
        const { handler, toggle, editor } = await page(
            article ? 'article/pages/searchArticle' : 'video/pages/' + route.toLowerCase(),
            article ? 'articleFilter' : 'videoFilter' + route,
            target,
        )
        assert.deepEqual(cards.map(hidden), [false, false, false, false])
        assert.equal(editor.id, uidListKey)
        const action = handler(label).find((menu) => menu.name.startsWith('屏蔽'))
        assert.ok(action.name.includes(uid))
        action.fn()
        await tick()
        assert.deepEqual(storage.get(editor.id), [uid])
        assert.deepEqual(cards.map(hidden), [true, true, false, false])
        toggle.setEnabled(false)
        await tick()
        assert.ok(!cards.some(hidden))
    })
}

test('延迟插入或更换作者链接时，仅重查受影响的首页卡片', async () => {
    storage.set(uidListKey, [uid])
    const target = element()
    const { card, link } = fixture(ownerSelector)
    const selector = ':is(.feed-card, .bili-video-card.is-rcmd, .bili-feed-card)'
    delete card.nodes[ownerSelector]
    target.querySelectorAll = (query) => query.includes(':not') && card.hasAttribute('visited') ? [] : [card]
    await page('video/pages/homepage', 'videoFilterHomepage', target)
    assert.equal(hidden(card), false)
    const { callback, options } = observers.get(target)
    assert.ok(options.subtree && options.attributeFilter.includes('href'))
    link.matches = (sel) => sel === ownerSelector
    link.parents[selector] = card.parents[selector] = card
    card.nodes[ownerSelector] = link
    callback([{ target: card, type: 'childList', addedNodes: [link], removedNodes: [] }])
    await tick()
    assert.equal(hidden(card), true)
    link.attributes.href = '//space.bilibili.com/17'
    callback([{ target: link, type: 'attributes' }])
    await tick()
    assert.equal(hidden(card), false)
})

test('旧视频白名单、BV 号和昵称关键词均不再影响 UID 过滤', async () => {
    const { card } = fixture(ownerSelector)
    card.nodes['.bili-video-card__info--tit a'] = element({ href: '/video/BV1ABCD' })
    const missing = fixture(ownerSelector, null, '测试关键词').card
    const target = { querySelectorAll: () => [card, missing] }
    storage.set(uidListKey, [uid])
    storage.set('global-uploader-whitelist-filter-value', [nickname])
    storage.set('global-uploader-keyword-filter-value', ['关键词'])
    storage.set('global-bvid-filter-value', ['BV1ABCD'])
    storage.set('homepage-uploader-whitelist-filter-status', true)
    storage.set('homepage-uploader-keyword-filter-status', true)
    storage.set('homepage-bvid-filter-status', true)
    await page('video/pages/homepage', 'videoFilterHomepage', target)
    assert.deepEqual([hidden(card), hidden(missing)], [true, false])
    assert.ok(!reads.includes('global-bvid-filter-value'))
    assert.ok(!reads.includes('global-uploader-keyword-filter-value'))
})

test('搜索用户卡片和卡内视频共用该卡作者', async () => {
    const target = element()
    const user = target.nodes['.user-list'] = element()
    user.nodes['a.user-name'] = element({ href }, nickname)
    const clip = element()
    clip.parents['.user-list'] = user
    target.querySelectorAll = (selector) => selector === '.user-list' ? [user] : []
    document.querySelectorAll = () => [clip]
    storage.set(uidListKey, [uid])
    const { handler } = await page('video/pages/search', 'videoFilterSearch', target)
    assert.deepEqual([hidden(user), hidden(clip)], [true, true])
    const avatar = element()
    avatar.parents['div.user-list .info-card'] = avatar
    avatar.parents['div.user-list'] = user
    handler(avatar)[0].fn()
    await tick()
    assert.deepEqual([hidden(user), hidden(clip)], [false, false])
})

test('评论与回复按最近的作者过滤，不取父楼、被回复者或 @ 对象的 UID', async () => {
    const comment = (tagName, data) => {
        const host = Object.assign(element(), { tagName, __data: data })
        const roots = shadowStore.get(tagName) ?? new Set()
        roots.add({ host })
        shadowStore.set(tagName, roots)
        return host
    }
    const root = comment('BILI-COMMENT-THREAD-RENDERER', { mid: 17, member: { uname: nickname } })
    const reply = comment('BILI-COMMENT-REPLY-RENDERER', { member: { mid: uid, uname: nickname } })
    const missing = comment('BILI-COMMENT-REPLY-RENDERER', {
        member: { uname: uid },
        parent_reply_member: { mid: uid },
        content: { members: [{ mid: uid, uname: nickname }] },
    })
    const label = (host) => {
        const target = element({}, nickname)
        target.parentElement = { id: 'user-name', getRootNode: () => ({ host }) }
        return target
    }
    reply.parentElement = missing.parentElement = root
    storage.set('video-comment-uploader-whitelist-status', true)
    const { handler, editor } = await page('comment/pages/common', 'commentFilterCommon')
    assert.deepEqual(handler(label(missing)), [])
    handler(label(reply))[0].fn()
    await tick()
    assert.deepEqual([root, reply, missing].map(hidden), [false, true, false])
    handler(label(root))[0].fn()
    await tick()
    assert.deepEqual([root, reply, missing].map(hidden), [true, true, false])
    assert.deepEqual(storage.get(editor.id), ['17', uid])
    handler(label(reply))[0].fn()
    await tick()
    assert.deepEqual([root, reply, missing].map(hidden), [true, false, false])
    root.__upMid = 17
    editor.saveFn()
    await tick()
    assert.equal(hidden(root), true)
})

test('动态只取发布人，保留全部动态范围，支持已加载数据延迟补齐 UID', async () => {
    const target = element()
    const tab = '.bili-dyn-list-tabs'
    target.nodes[tab] = element()
    const title = '.bili-dyn-title__text'
    const row = () => {
        const card = element()
        card.nodes['.bili-dyn-item__body, .bili-dyn-item__header'] = element()
        const name = card.nodes[title] = element({}, nickname)
        name.parents[title] = name
        name.parents['.bili-dyn-list__item'] = card
        return card
    }
    const own = row()
    const repost = row()
    const delayed = row()
    const same = row()
    own.nodes[title].attributes['data-mid'] = uid
    repost.nodes[title].attributes['data-mid'] = uid
    repost.nodes[title].parents['.bili-dyn-content, .bili-dyn-content__orig'] = element()
    delayed.attributes['data-did'] = '888888888888888888'
    const cards = [own, repost, delayed, same]
    target.querySelectorAll = () => cards
    const { handler, editor } = await page('dynamic/pages/dynamic', 'dynamicFilterDynamic', target)
    assert.deepEqual(handler(repost.nodes[title]), [])
    assert.deepEqual(handler(same.nodes[title]), [])
    handler(own.nodes[title])[0].fn()
    await tick()
    assert.deepEqual(cards.map(hidden), [true, false, false, false])
    await feed('all', [{ id_str: delayed.attributes['data-did'], modules: { module_author: { mid: uid } } }])
    assert.deepEqual(cards.map(hidden), [true, false, true, false])
    await feed('all', Array.from({ length: 520 }, (_, i) => ({
        id_str: String(10000 + i), modules: { module_author: { mid: 17 } },
    })))
    assert.equal(hidden(delayed), true)
    delayed.attributes['data-did'] = '777777777777777777'
    editor.saveFn()
    await tick()
    assert.equal(hidden(delayed), false)
    delete target.nodes[tab]
    editor.saveFn()
    await tick()
    assert.ok(!cards.some(hidden))
})

async function feed(kind, items, origin = 'https://api.bilibili.com') {
    const response = Response.json({ data: { items } })
    for (const hook of hooks) await hook(origin + '/x/polymer/web-dynamic/v1/feed/' + kind, {}, response)
    assert.equal(response.bodyUsed, false)
    await tick()
}

test('顶栏只关联相同作品，拒绝伪造来源、同名其他作品和冲突的发布人数据', async () => {
    const { dynamicFilterHeaderEntry } = await import('@/modules/filters/variety/dynamic/pages/header')
    const a = element({ href: '//www.bilibili.com/video/BV1ABC/?from=fixture' })
    const b = element({ href: '//www.bilibili.com/video/BV2ABC' })
    for (const card of [a, b]) card.nodes['.user-name'] = element({}, nickname)
    document.querySelector = () => ({ querySelectorAll: () => [a, b] })
    storage.set(uidListKey, [uid])
    uidFilters.dynamic.enable()
    await dynamicFilterHeaderEntry()
    await tick()
    const item = { jump_url: 'https://www.bilibili.com/video/BV1ABC', author: { name: nickname, mid: uid } }
    await feed('nav', [item], 'https://example.org')
    assert.equal(hidden(a), false)
    await feed('nav', [item])
    assert.deepEqual([hidden(a), hidden(b)], [true, false])
    await feed('nav', [{ ...item, author: { mid: 17 } }])
    assert.equal(hidden(a), false)
})

test('专栏仅按 UID 过滤，旧作者白名单和标题关键词无效', async () => {
    const a = fixture('.atc-author').card
    const b = fixture('.atc-author', null).card
    a.nodes['.atc-author .lh_xs'] = element({}, nickname)
    b.nodes['.i_card_title a'] = element({ title: '测试标题' })
    const target = element()
    target.nodes['div.media-list'] = { children: [a, b] }
    storage.set(uidListKey, [uid])
    storage.set('global-article-author-whitelist-filter-value', [nickname])
    storage.set('global-article-title-keyword-filter-value', ['标题'])
    storage.set('search-article-author-whitelist-filter-status', true)
    storage.set('search-article-title-keyword-filter-status', true)
    await page('article/pages/searchArticle', 'articleFilter', target)
    assert.deepEqual([hidden(a), hidden(b)], [true, false])
    assert.ok(!reads.includes('global-article-title-keyword-filter-value'))
    assert.ok(!reads.includes('global-article-author-whitelist-filter-value'))
})

test('动态缺少发布人 UID 时跳过，旧标题和白名单不再读取', async () => {
    const target = element()
    target.nodes['.bili-dyn-list-tabs'] = element()
    const card = element()
    card.nodes['.bili-dyn-item__body, .bili-dyn-item__header'] = element()
    card.nodes['.bili-dyn-card-video__title'] = element({}, '测试标题')
    target.querySelectorAll = () => [card]
    storage.set('global-title-keyword-filter-value', ['标题'])
    storage.set('global-title-keyword-whitelist-filter-value', ['测试'])
    storage.set('dyn-title-keyword-filter-status', true)
    storage.set('dyn-video-title-white-filter-status', true)
    await page('dynamic/pages/dynamic', 'dynamicFilterDynamic', target)
    assert.equal(hidden(card), false)
    assert.ok(!reads.includes('global-title-keyword-filter-value'))
    assert.ok(!reads.includes('global-title-keyword-whitelist-filter-value'))
})
