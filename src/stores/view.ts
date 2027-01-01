import { defineStore } from 'pinia'
import { ref } from 'vue'

const panelState = () => {
    const isShow = ref(false)
    const hide = () => {
        isShow.value = false
    }
    const toggle = () => {
        isShow.value = !isShow.value
    }
    return { isShow, hide, toggle }
}

export const useRulePanelStore = defineStore('RulePanel', panelState)
export const useFilterPanelStore = defineStore('FilterPanel', panelState)
