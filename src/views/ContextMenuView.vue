<template>
    <div
        v-if="show"
        class="fixed z-100000 block cursor-pointer overflow-hidden rounded-md bg-white text-[15px] text-black shadow-lg shadow-black/20"
        :style="{ left: pos.left + 'px', top: pos.top + 'px' }"
    >
        <div v-for="(menu, index) in menuList" :key="index">
            <div @click="runMenu(menu)" class="px-2.5 py-1 hover:bg-[#00aeec] hover:text-white">
                <span class="mr-0.5">◎</span>
                {{ menu.name }}
            </div>
            <hr class="border-gray-300" v-if="index < menuList.length - 1" />
        </div>
    </div>
</template>
<script setup lang="ts">
import { filterContextMenuHandlers } from '@/modules/filters'
import { FilterContextMenu } from '@/types/filter'
import { logger } from '@/utils/logger'
import { useEventListener } from '@vueuse/core'
import { reactive, ref } from 'vue'

const show = ref(false)
const pos = reactive({
    left: -9999,
    top: -9999,
})
const menuList = ref<FilterContextMenu[]>([])

const dismiss = () => {
    show.value = false
    menuList.value = []
}

const runMenu = async (menu: FilterContextMenu) => {
    // Vue 更新 DOM 前到达的旧点击也不能操作上一个目标。
    if (!show.value || !menuList.value.includes(menu)) return
    dismiss()
    try {
        await menu.fn()
    } catch {
        logger.error('ContextMenuView 执行菜单操作失败')
    }
}

useEventListener(window, 'wheel', dismiss)
useEventListener(document, 'click', dismiss)
useEventListener(window, 'blur', dismiss)

useEventListener(window, 'contextmenu', (e: MouseEvent) => {
    dismiss()
    const target = e.composedPath()[0]
    if (!(e.target instanceof HTMLElement) || !(target instanceof HTMLElement)) return
    if (target.closest('.bilibili-app-recommend-root')) return

    for (const handler of filterContextMenuHandlers) {
        try {
            menuList.value.push(...handler(target))
        } catch (err) {
            logger.error('ContextMenuView handleTarget failed', err)
        }
    }
    if (!menuList.value.length) return
    e.preventDefault()
    pos.left = e.x
    pos.top = e.y
    show.value = true
})
</script>
