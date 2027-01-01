import { GM_addValueChangeListener, GM_getValue, GM_setValue } from '$'
import { ref } from 'vue'
import { uidFilters } from './core/uid'

const createSwitch = (scope: keyof typeof uidFilters, name: string, defaultEnable: boolean) => {
    const id = `uid-filter-${scope}-enabled`
    const filter = uidFilters[scope]
    const enabled = ref(false)
    const error = ref('')

    const apply = (value: boolean) => {
        enabled.value = value
        error.value = ''
        if (value === filter.isEnable) return
        if (value) filter.enable()
        else filter.disable()
    }

    const load = () => {
        try {
            const saved = GM_getValue<unknown>(id, defaultEnable)
            if (typeof saved === 'boolean') {
                apply(saved)
            } else {
                error.value = '开关设置格式异常，请核对脚本存储。'
            }
        } catch {
            error.value = '读取开关失败，请稍后重试。'
        }
    }

    const setEnabled = (value: boolean) => {
        try {
            GM_setValue(id, value)
            apply(value)
        } catch {
            error.value = '保存开关失败，请稍后重试。'
        }
    }

    return { id, name, enabled, error, load, setEnabled }
}

export const filterSwitches = {
    video: createSwitch('video', '视频 UP 主', true),
    comment: createSwitch('comment', '评论和回复', false),
    dynamic: createSwitch('dynamic', '动态发布人（全部动态和顶栏）', false),
    article: createSwitch('article', '专栏作者', true),
}

export const loadFilterSettings = () => {
    for (const item of Object.values(filterSwitches)) {
        item.load()
        if (typeof window !== 'undefined') window.addEventListener('focus', item.load)
        try {
            GM_addValueChangeListener(item.id, (_key, _old, _next, remote) => {
                if (remote) item.load()
            })
        } catch {
            continue
        }
    }
}
