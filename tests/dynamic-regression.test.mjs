import assert from 'node:assert/strict'
import { beforeEach, test } from 'node:test'
import { element, GM_setValue, hidden, hooks, listeners, observers, page, reads, storage, tick } from './mock-page.mjs'

const { dynamicUid, headerUid, registerFeed, uploaderFilter } = await import('@/modules/filters/variety/dynamic/uid')
const { uidListKey } = await import('@/utils/uid')
const tabs = '.bili-dyn-list-tabs'
const row = '.bili-dyn-list__item'
const publisher = '.bili-dyn-title__text'

beforeEach(() => {
    hooks.length = 0
    reads.length = 0
    observers.clear()
    storage.clear()
    storage.set(uidListKey, ['17'])
})

const post = (id, mid) => ({ id_str: id, modules: { module_author: { mid } } })

async function feed(kind, items) {
    const response = Response.json({ data: { items } })
    for (const hook of hooks) await hook('https://api.bilibili.com/x/polymer/web-dynamic/v1/feed/' + kind, {}, response)
    assert.equal(response.bodyUsed, false)
    await tick()
}

async function list(attributes = {}) {
    const root = element()
    const card = element({ ...attributes, tag: row })
    const name = element({}, '模拟同名')
    root.nodes[tabs] = element()
    root.querySelectorAll = (selector) =>
        selector.includes(':not([visited])') && card.hasAttribute('visited') ? [] : [card]
    card.nodes['.bili-dyn-item__body, .bili-dyn-item__header'] = element()
    card.nodes[publisher] = name
    card.parents[row] = name.parents[row] = card
    name.parents[publisher] = name
    const { handler } = await page('dynamic/pages/dynamic', 'dynamicFilterDynamic', root)
    const mutate = async (target, addedNodes = []) => {
        observers.get(root).callback([{ target, addedNodes }])
        await tick()
    }
    return { root, card, name, mutate, menu: () => handler(name) }
}

test('动态节点复用时不按旧组件的 UID 隐藏或提供右键操作', async () => {
    const { card, mutate, menu } = await list({ 'data-did': '9999' })
    const old = post('9999', 17)
    const current = post('8888', 71)
    card.__vue__ = { item: old }
    await feed('all', [old, current])
    assert.equal(hidden(card), true)
    card.attributes['data-did'] = '8888'
    await mutate(card)
    assert.equal(hidden(card), false)
    assert.deepEqual(menu(), [])
    card.__vue__.item = post(undefined, 17)
    assert.equal(dynamicUid(card), '71')
    card.attributes['data-did'] = '7777'
    assert.equal(dynamicUid(card), undefined)
    card.attributes['data-did'] = '8888'
    card.__vue__.item = current
    await mutate(card)
    assert.equal(dynamicUid(card), '71')
    const [action] = menu()
    assert.match(action.name, /UID 71/)
    await action.fn()
    await tick()
    assert.deepEqual(storage.get(uidListKey), ['71', '17'])
    assert.equal(hidden(card), true)
})

test('只有动态 ID 或顶栏作品链接先换，原作者节点不能直接证明新作品的归属', async () => {
    const { card, name, mutate, menu } = await list({ 'data-did': '5051' })
    name.attributes['data-mid'] = '17'
    await mutate(name)
    assert.equal(hidden(card), true)
    card.attributes['data-did'] = '5052'
    await mutate(card)
    assert.equal(hidden(card), false)
    assert.deepEqual(menu(), [])
    await feed('all', [post('5052', '17')])
    assert.equal(hidden(card), true)
    const link = element({ href: '//www.bilibili.com/video/BV12ABC' })
    const publisher = link.nodes['.user-name'] = element({ 'data-uid': '17' })
    assert.equal(headerUid(link), '17')
    link.attributes.href = '//www.bilibili.com/video/BV34ABC'
    assert.equal(headerUid(link), undefined)
    publisher.attributes['data-uid'] = '71'
    assert.equal(headerUid(link), '71')
})

test('动态作者、头像和空间链接冲突时不猜 UID，旧标题过滤和白名单不再影响结果', async () => {
    storage.set('dyn-title-keyword-filter-status', true)
    storage.set('global-title-keyword-filter-value', ['测试'])
    storage.set('dyn-video-title-white-filter-status', true)
    storage.set('global-title-keyword-whitelist-filter-value', ['保留'])
    const { card, name, mutate, menu } = await list()
    name.attributes['data-mid'] = '17'
    const avatar = element({ 'data-uid': '71' })
    card.nodes['.bili-dyn-item__avatar'] = avatar
    await mutate(name)
    assert.equal(hidden(card), false)
    assert.deepEqual(menu(), [])
    avatar.attributes['data-uid'] = '17'
    name.parents['a[href]'] = element({ href: '//space.bilibili.com/71' })
    assert.equal(dynamicUid(card), undefined)
    card.nodes['.bili-dyn-card-video__title'] = element({}, '测试标题')
    await mutate(name)
    assert.equal(hidden(card), false)
    name.parents['a[href]'].attributes.href = '//space.bilibili.com/17'
    card.nodes['.bili-dyn-card-video__title'].textContent = '保留标题'
    await mutate(name)
    assert.equal(hidden(card), true)
    assert.ok(!reads.includes('global-title-keyword-filter-value'))
    assert.ok(!reads.includes('global-title-keyword-whitelist-filter-value'))
})

test('只切换全部动态标签或重新插入已访问卡片，也会重新判定', async () => {
    const { root, card, name, mutate } = await list()
    name.attributes['data-mid'] = '17'
    await mutate(name)
    assert.equal(hidden(card), true)
    assert.equal(card.hasAttribute('visited'), true)
    delete root.nodes[tabs]
    await mutate(root)
    assert.equal(hidden(card), false)
    root.nodes[tabs] = element()
    await mutate(root)
    assert.equal(hidden(card), true)
    name.attributes['data-mid'] = '71'
    await mutate(root, [card])
    assert.equal(hidden(card), false)
    name.attributes['data-mid'] = '17'
    const wrapper = element()
    wrapper.nodes[row + '[visited]'] = card
    await mutate(root, [wrapper])
    assert.equal(hidden(card), true)
})

test('顶栏缓存淘汰后仍识别已挂载卡片的冲突，换作品后可正常匹配', async () => {
    uploaderFilter.enable()
    registerFeed('nav', () => {})
    const href = '//www.bilibili.com/video/BV1XXX'
    const card = element({ href })
    const source = (url, mid) => ({ jump_url: url, author: { mid } })
    await feed('nav', [source(href, 17)])
    assert.equal(headerUid(card), '17')
    await feed('nav', Array.from({ length: 513 }, (_, i) => source('//www.bilibili.com/video/BV2' + i, 71)))
    assert.equal(headerUid(card), '17')
    await feed('nav', [source(href, 71)])
    assert.equal(headerUid(card), undefined)
    assert.equal(headerUid(element({ href })), undefined)
    card.nodes['.user-name'] = element({ 'data-mid': '17' })
    assert.equal(headerUid(card), undefined)
    delete card.nodes['.user-name']
    card.attributes.href = '//www.bilibili.com/video/BV2512'
    assert.equal(headerUid(card), '71')
    card.nodes['.user-name'] = element({ 'data-mid': '17' })
    assert.equal(headerUid(card), undefined)
})

test('不从失败响应或互相矛盾的发布人字段建立动态关联', async () => {
    const { card, name, menu } = await list({ 'data-did': '1234' })
    const endpoint = 'https://api.bilibili.com/x/polymer/web-dynamic/v1/feed/all'
    const data = { items: [post('1234', 17)] }
    for (const response of [Response.json({ data }, { status: 500 }), Response.json({ code: -1, data })]) {
        for (const hook of hooks) await hook(endpoint, {}, response)
        assert.equal(response.bodyUsed, false)
        assert.equal(dynamicUid(card), undefined)
    }
    const conflict = post('1234', 17)
    conflict.modules.module_author.jump_url = '//space.bilibili.com/71'
    name.attributes['data-mid'] = '17'
    await feed('all', [conflict])
    assert.equal(hidden(card), false)
    assert.deepEqual(menu(), [])
})

test('外部标签修改共享名单，只注册一次监听并同时更新主列表和顶栏', async () => {
    const { card, name, mutate } = await list()
    name.attributes['data-mid'] = '17'
    await mutate(name)
    const headerCard = element()
    headerCard.nodes['.user-name'] = element({ 'data-mid': '17' })
    document.querySelector = () => ({ querySelectorAll: () => [headerCard] })
    const { dynamicFilterHeaderEntry } = await import('@/modules/filters/variety/dynamic/pages/header')
    uploaderFilter.enable()
    await dynamicFilterHeaderEntry()
    await tick()
    assert.equal(listeners.get(uidListKey).size, 1)
    assert.deepEqual([hidden(card), hidden(headerCard)], [true, true])
    GM_setValue(uidListKey, [], true)
    await tick()
    assert.deepEqual([hidden(card), hidden(headerCard)], [false, false])
    GM_setValue(uidListKey, ['17'], true)
    await tick()
    assert.deepEqual([hidden(card), hidden(headerCard)], [true, true])
    uploaderFilter.disable()
    await tick()
    assert.deepEqual([hidden(card), hidden(headerCard)], [false, false])
    assert.ok(!card.hasAttribute('visited') && !headerCard.hasAttribute('visited'))
})
