import assert from 'node:assert/strict'
import { beforeEach, test } from 'node:test'
import { element, GM_setValue, hidden, page, reads, shadowStore, storage, tick } from './mock-page.mjs'

const { uidListKey } = await import('@/utils/uid')
const shadow = (await import('@/utils/shadow')).default
const observers = new Map()
shadow.addShadowObserver = (tag, observer) => observers.set(tag, observer)
const thread = 'BILI-COMMENT-THREAD-RENDERER'
const reply = 'BILI-COMMENT-REPLY-RENDERER'
const blocked = '456'

beforeEach(() => {
    storage.clear()
    reads.length = 0
    shadowStore.clear()
    observers.clear()
    storage.set(uidListKey, [blocked])
})

function comment(tag, data) {
    const host = Object.assign(element(), { tagName: tag, __data: data })
    if (!shadowStore.has(tag)) shadowStore.set(tag, new Set())
    shadowStore.get(tag).add({ host })
    return host
}

function nameOf(host) {
    const target = element({}, '模拟昵称')
    target.parentElement = { id: 'user-name', getRootNode: () => ({ host }) }
    return target
}

async function render(host, tag = 'BILI-COMMENT-USER-INFO') {
    const target = nameOf(host)
    observers.get(tag).callback([{ target }, { target }])
    await tick()
}

const setup = () => page('comment/pages/common', 'commentFilterCommon')

test('主楼首轮缺 UID，容器变化时补查，复用宿主时立即解除旧作者的屏蔽', async () => {
    const late = comment(thread, { member: { uname: '模拟昵称' } })
    const stable = comment(thread, { mid: 117 })
    const { handler } = await setup()
    assert.equal(hidden(late), false)
    assert.deepEqual(handler(nameOf(late)), [])
    let writes = 0
    stable.setAttribute = () => writes++
    late.__data.member.mid = blocked
    observers.get('BILI-COMMENTS').callback()
    await tick()
    assert.equal(hidden(late), true)
    assert.match(handler(nameOf(late))[0].name, /^解除屏蔽/)
    late.__data = { member: { mid: '117', uname: '模拟昵称' } }
    await render(late)
    assert.equal(hidden(late), false)
    assert.match(handler(nameOf(late))[0].name, /UID 117/)
    assert.equal(writes, 0)
})

test('回复 UID 晚到和冲突均按最近宿主处理，黑名单与右键使用相同来源', async () => {
    const root = comment(thread, { mid: 999 })
    const sub = comment(reply, { member: {}, parent_reply_member: { mid: blocked } })
    sub.parentElement = root
    const { handler } = await setup()
    assert.deepEqual(handler(nameOf(sub)), [])
    sub.__data.member.mid = blocked
    await render(sub, reply)
    assert.equal(hidden(sub), true)
    assert.equal(hidden(root), false)
    sub.__data.mid = 777
    await render(sub)
    assert.equal(hidden(sub), false)
    assert.deepEqual(handler(nameOf(sub)), [])
    sub.__data.member.mid = '777'
    await render(sub)
    assert.match(handler(nameOf(sub))[0].name, /UID 777/)
})

test('同一宿主切换评论 ID 时重查，作者暂时不可读时恢复显示', async () => {
    const host = comment(thread, { rpid_str: '101', mid: blocked })
    const { handler } = await setup()
    assert.equal(hidden(host), true)
    host.style.removeProperty('display')
    host.__data = { rpid_str: '102', mid: blocked }
    await render(host, 'BILI-COMMENT-RENDERER')
    assert.equal(hidden(host), true)
    host.__data = {
        get member() {
            throw new Error('模拟组件重载')
        },
    }
    await render(host, thread)
    assert.equal(hidden(host), false)
    assert.deepEqual(handler(nameOf(host)), [])
})

test('旧白名单、昵称、内容和等级设置不再参与判定，评论开关可恢复主楼和回复', async () => {
    const old = {
        'video-comment-root-whitelist-status': true,
        'video-comment-sub-whitelist-status': true,
        'video-comment-uploader-whitelist-status': true,
        'video-comment-username-keyword-filter-status': true,
        'global-comment-username-keyword-filter-value': ['昵称'],
        'video-comment-content-filter-status': true,
        'global-comment-content-filter-value': ['关键词'],
        'video-comment-level-filter-status': true,
        'global-comment-level-filter-value': 6,
    }
    for (const [key, value] of Object.entries(old)) storage.set(key, value)
    const root = comment(thread, { mid: blocked, member: { uname: '模拟昵称' } })
    const sub = comment(reply, { mid: 456, member: { mid: '00456' } })
    const other = comment(reply, {
        member: { uname: '模拟昵称', level_info: { current_level: 1 } },
        content: { message: '模拟关键词' },
    })
    root.__upMid = sub.__upMid = 456
    root.__user = { uname: '模拟昵称' }
    const { toggle, handler } = await setup()
    assert.deepEqual([root, sub, other].map(hidden), [true, true, false])
    assert.ok(!reads.some((key) => Object.hasOwn(old, key)))
    toggle.setEnabled(false)
    await tick()
    assert.ok(![root, sub, other].some(hidden))
    assert.deepEqual(handler(nameOf(root)), [])
    sub.__data = { mid: 17 }
    await render(sub, reply)
    toggle.setEnabled(true)
    await tick()
    assert.deepEqual([root, sub, other].map(hidden), [true, false, false])
})

test('二级回复只匹配自身 UID，不连带隐藏对该回复的评论', async () => {
    storage.set('video-comment-chain-filter-status', true)
    const parent = comment(reply, { rpid_str: '101', member: {} })
    const child = comment(reply, { rpid_str: '102', parent_str: '101', mid: 777 })
    await setup()
    parent.__data.member.mid = blocked
    observers.get('BILI-COMMENT-REPLIES-RENDERER').callback()
    await tick()
    assert.deepEqual([hidden(parent), hidden(child)], [true, false])
    parent.__data.member.mid = '123'
    await render(parent)
    assert.deepEqual([hidden(parent), hidden(child)], [false, false])
})

test('右键和共享编辑器同时刷新一级评论与二级回复，不识别数字昵称或 @ 对象', async () => {
    const root = comment(thread, { mid: '17', member: { uname: '改名前' } })
    const sub = comment(reply, { member: { mid: 17, uname: '改名后' } })
    const other = comment(reply, { member: { uname: '17' }, content: { members: [{ mid: 17 }] } })
    const { handler, editor } = await setup()
    assert.equal(editor.id, uidListKey)
    assert.deepEqual(handler(nameOf(other)), [])
    handler(nameOf(sub))[0].fn()
    await tick()
    assert.deepEqual([root, sub, other].map(hidden), [true, true, false])
    assert.deepEqual(storage.get(uidListKey), ['17', blocked])
    handler(nameOf(root))[0].fn()
    await tick()
    assert.deepEqual([root, sub, other].map(hidden), [false, false, false])
    assert.deepEqual(storage.get(uidListKey), [blocked])
    GM_setValue(editor.id, ['17'])
    editor.saveFn()
    await tick()
    assert.deepEqual([root, sub, other].map(hidden), [true, true, false])
})

test('跨标签更新共享黑名单时立即重查主楼和回复，长 UID 不取舍入值', async () => {
    const long = '90071992547409931'
    const root = comment(thread, { member: { mid: long }, mid: Number(long) })
    const sub = comment(reply, { mid: long })
    const unsafe = comment(reply, { mid: Number(long) })
    const { handler } = await setup()
    assert.equal(hidden(root), false)
    GM_setValue(uidListKey, [long], true)
    await tick()
    assert.deepEqual([root, sub, unsafe].map(hidden), [true, true, false])
    assert.deepEqual(handler(nameOf(unsafe)), [])
    GM_setValue(uidListKey, [], true)
    await tick()
    assert.deepEqual([root, sub].map(hidden), [false, false])
})
