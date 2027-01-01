import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { stripTypeScriptTypes } from 'node:module'
import { beforeEach, test } from 'node:test'
import { runInNewContext } from 'node:vm'
import { GM_getValue, GM_setValue, reads, storage } from './mock-page.mjs'

const { UidFilter, uidEditor } = await import('@/modules/filters/core/uid')
const { readUidList } = await import('@/utils/uid')
const noop = () => {}

beforeEach(() => {
    storage.clear()
    reads.length = 0
})

function setup(path, bindings, expose) {
    const text = readFileSync(new URL('../src/' + path + '.vue', import.meta.url), 'utf8')
    const script = text.split('<script setup lang="ts">')[1].split('</script>')[0].replace(/^import .*$/gm, '')
    return runInNewContext(stripTypeScriptTypes(script) + '\n;({' + expose + '})', {
        ref: (value) => ({ value }),
        logger: { error: noop },
        ...bindings,
    })
}

function dialog() {
    const pending = []
    const api = setup('components/EditorDialog', {
        GM_getValue, GM_setValue, readUidList, onUnmounted: noop, defineExpose: noop,
        watchDebounced: (_ref, fn) => { pending.push(fn); return noop },
        uniq: (values) => [...new Set(values)],
    }, 'openEditor, closeEditor, isEditorShow, editorData, dismiss, errorMessage, readOnly')
    return { ...api, pending }
}

test('新脚本编辑器从空名单开始，未编辑时不创建存储记录', () => {
    const view = dialog()
    view.openEditor(uidEditor)
    assert.deepEqual(reads, [uidEditor.id])
    assert.equal(view.editorData.value, '')
    assert.equal(view.readOnly.value, false)
    assert.equal(view.pending.length, 0)
    view.closeEditor()
    assert.equal(storage.size, 0)
})

test('UID 编辑器整批校验，去重且保留长 UID', () => {
    const item = uidEditor
    storage.set(item.id, ['999'])
    const view = dialog()
    view.openEditor(item)
    assert.equal(view.editorData.value, '999\n')
    assert.equal(view.pending.length, 0)
    view.editorData.value = '17\n0055\n0\n'
    view.closeEditor()
    assert.equal(view.isEditorShow.value, true)
    assert.match(view.errorMessage.value, /第 3 行/)
    assert.deepEqual(storage.get(item.id), ['999'])
    view.editorData.value = '17\n0055\n55\n\n 90071992547409931 '
    view.closeEditor()
    assert.deepEqual(storage.get(item.id), ['17', '55', '90071992547409931'])
    view.openEditor(item)
    assert.equal(view.editorData.value, '17\n55\n90071992547409931\n')
})

test('编辑器放弃修改保留原值，清空保存后重开仍为空', () => {
    const view = dialog()
    storage.set(uidEditor.id, ['17'])
    view.openEditor(uidEditor)
    view.editorData.value = ''
    view.dismiss()
    assert.deepEqual(storage.get(uidEditor.id), ['17'])
    view.openEditor(uidEditor)
    view.editorData.value = ''
    view.closeEditor()
    assert.deepEqual(storage.get(uidEditor.id), [])
    view.openEditor(uidEditor)
    assert.equal(view.editorData.value, '')
})

test('异常存储只读，既不覆盖源数据也不将已舍入的数字转为 UID', async () => {
    const filter = new UidFilter('video')
    const item = uidEditor
    const view = dialog()
    const large = Number('90071992547409931')
    for (const bad of ['17', null, { ids: ['17'] }, [large, '55', {}, '17\n18', false]]) {
        storage.set(item.id, bad)
        filter.enable()
        assert.equal(filter.matches(String(large)), false)
        if (Array.isArray(bad)) assert.equal(filter.matches('55'), true)
        const menus = []
        filter.addMenu(menus, '17', undefined)
        filter.addGroupMenu(menus, ['17', '55'])
        assert.deepEqual(menus, [])
        view.openEditor(item)
        assert.equal(view.readOnly.value, true)
        assert.match(view.errorMessage.value, /暂停写入/)
        assert.equal(view.editorData.value, Array.isArray(bad) ? '55\n' : '')
        view.editorData.value = '123'
        view.closeEditor()
        assert.deepEqual(storage.get(item.id), bad)
    }
})

test('存储暂时不可读时保留已加载的 UID，停写且可在读回后恢复操作', async (t) => {
    const filter = new UidFilter('video')
    const item = uidEditor
    storage.set(item.id, ['17'])
    filter.enable()
    const menus = []
    filter.addMenu(menus, 55, '模拟昵称')
    const getter = t.mock.method(storage, 'get', () => { throw new Error('模拟读取失败') })
    menus[0].fn()
    filter.disable()
    filter.enable()
    assert.equal(filter.matches('17'), true)
    const view = dialog()
    view.openEditor(item)
    assert.equal(view.readOnly.value, true)
    view.closeEditor()
    getter.mock.restore()
    assert.deepEqual(storage.get(item.id), ['17'])
    const restored = []
    filter.addMenu(restored, 55, '模拟昵称')
    restored[0].fn()
    assert.deepEqual(storage.get(item.id), ['55', '17'])
})

test('菜单和编辑器保存前复核，不能覆盖外部改动或损坏的记录', () => {
    const filter = new UidFilter('comment')
    const item = uidEditor
    const view = dialog()
    filter.enable()
    for (const other of [['99'], 'broken', [17, null]]) {
        storage.set(item.id, ['17'])
        view.openEditor(item)
        const menus = []
        filter.addMenu(menus, '55', undefined)
        GM_setValue(item.id, other, true)
        view.editorData.value = '33'
        view.closeEditor()
        assert.equal(view.isEditorShow.value, true)
        assert.match(view.errorMessage.value, /其他地方/)
        assert.deepEqual(storage.get(item.id), other)
        view.dismiss()
        menus[0].fn()
        assert.deepEqual(storage.get(item.id), other[0] === '99' ? ['55', '99'] : other)
    }
})

test('页面净化编辑器自动保存、保留空格，旧防抖回调不能写到 UID 编辑器', () => {
    const view = dialog()
    view.openEditor({ id: 'words', saveFn: noop })
    const [delayed] = view.pending
    delayed('甲\n甲')
    assert.deepEqual(storage.get('words'), ['甲'])
    view.editorData.value = ' 关键词\n\n /a.*/ '
    view.closeEditor()
    const item = uidEditor
    view.openEditor(item)
    delayed('乙')
    assert.deepEqual(storage.get('words'), [' 关键词', ' /a.*/ '])
    assert.equal(storage.has(item.id), false)
})

test('存储写入失败时编辑内容可重试，菜单不提前改变内存名单', async (t) => {
    const filter = new UidFilter('comment')
    const item = uidEditor
    storage.set(item.id, ['17'])
    filter.enable()
    const view = dialog()
    view.openEditor(item)
    view.editorData.value = '33'
    const menus = []
    filter.addMenu(menus, '55', undefined)
    const setter = t.mock.method(storage, 'set', () => { throw new Error('模拟写入失败') })
    view.closeEditor()
    assert.equal(view.isEditorShow.value, true)
    assert.match(view.errorMessage.value, /保存失败/)
    assert.throws(menus[0].fn, /模拟写入失败/)
    assert.deepEqual(storage.get(item.id), ['17'])
    assert.equal(filter.matches('55'), false)
    assert.equal(filter.matches('17'), true)
    setter.mock.restore()
    view.closeEditor()
    assert.deepEqual(storage.get(item.id), ['33'])
})

test('每次右键清空旧菜单，排除区、非 HTML 目标、空路径和迟到点击均不会写旧 UID', async () => {
    const filter = new UidFilter('article')
    const item = uidEditor
    filter.enable()
    class Target {
        constructor(uid, skip = false) {
            this.uid = uid
            this.skip = skip
        }
        closest() { return this.skip }
    }
    const events = new Map()
    const menu = setup('views/ContextMenuView', {
        reactive: (v) => v,
        HTMLElement: Target,
        document: {}, window: {},
        useEventListener: (_target, type, fn) => {
            assert.equal(events.has(type), false)
            events.set(type, fn)
        },
        filterContextMenuHandlers: [(target) => {
            const menus = []
            filter.addMenu(menus, target.uid, '模拟作者')
            return menus
        }],
    }, 'menuList, show, runMenu')
    const rightClick = (target, path = [target]) => {
        let prevented = false
        events.get('contextmenu')({ target, composedPath: () => path, preventDefault: () => { prevented = true } })
        return prevented
    }
    const first = new Target('17')
    const second = new Target('22')
    for (const [target, path] of [[{}, undefined], [new Target('33', true)], [first, [{}]], [first, []], [new Target()]]) {
        assert.equal(rightClick(first), true)
        const stale = menu.menuList.value[0]
        assert.equal(rightClick(target, path), false)
        assert.equal(menu.show.value, false)
        assert.equal(menu.menuList.value.length, 0)
        await menu.runMenu(stale)
        assert.equal(storage.has(item.id), false)
    }
    for (const type of ['wheel', 'click', 'blur']) {
        rightClick(first)
        events.get(type)()
        assert.equal(menu.menuList.value.length, 0)
    }
    rightClick(first)
    const stale = menu.menuList.value[0]
    rightClick(second)
    await menu.runMenu(stale)
    await menu.runMenu(menu.menuList.value[0])
    assert.deepEqual(storage.get(item.id), ['22'])
    assert.equal(menu.show.value, false)
})
