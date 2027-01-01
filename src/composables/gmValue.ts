import { onScopeDispose, ref } from 'vue'
import { watchDebounced } from '@vueuse/core'
import {
    GM_addValueChangeListener,
    GM_getValue,
    GM_removeValueChangeListener,
    GM_setValue,
    type GmValueListenerId,
} from 'vite-plugin-monkey/dist/client'

export const useGMValue = <T>(
    key: string,
    initialValue: T,
    options: {
        deep?: boolean
        syncFromStorage?: boolean
        debounce?: number
    } = {},
) => {
    const { deep = true, syncFromStorage = true, debounce = 1000 } = options
    const state = ref(GM_getValue(key, initialValue))

    watchDebounced(
        state,
        (value) => {
            GM_setValue(key, value)
        },
        {
            deep,
            debounce: debounce > 200 ? debounce : 200,
        },
    )

    let listenerId: GmValueListenerId | undefined
    if (syncFromStorage) {
        listenerId = GM_addValueChangeListener(key, (_name, _oldValue, newValue) => {
            state.value = newValue as T
        })
    }

    onScopeDispose(() => {
        if (listenerId != null) {
            GM_removeValueChangeListener(listenerId)
        }
    })

    return state
}
