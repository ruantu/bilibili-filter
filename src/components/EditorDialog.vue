<template>
    <PanelComp
        v-bind="{
            title: currentItem?.editorTitle ?? '',
            widthPercent: 28,
            heightPercent: 85,
            minWidth: 360,
            minHeight: 600,
        }"
        v-if="isEditorShow"
        @close="closeEditor"
    >
        <div class="mx-2 mb-2 flex flex-1 flex-col p-1 text-black">
            <DescriptionComp
                class="mb-3"
                v-if="currentItem?.editorDescription?.length"
                :description="currentItem.editorDescription"
            ></DescriptionComp>
            <textarea
                v-model="editorData"
                :readonly="readOnly"
                @keydown.stop
                @input="errorMessage = ''"
                class="flex-1 resize-none overscroll-none rounded-md border-2 border-gray-300 bg-white p-2 text-[15px] outline-hidden focus:border-gray-400"
                style="scrollbar-width: thin; scrollbar-color: #999 #00000000"
                spellcheck="false"
                :placeholder="currentItem?.normalizeLine ? '每行输入一个 UID' : '请输入内容...'"
            ></textarea>
            <p v-if="errorMessage" role="alert" class="mt-2 text-sm text-red-700">{{ errorMessage }}</p>
            <div v-if="currentItem?.normalizeLine && !readOnly" class="mt-2 flex justify-end gap-4 text-sm">
                <button type="button" @click="dismiss">放弃修改</button>
                <button type="button" class="text-blue-800" @click="closeEditor">保存并关闭</button>
            </div>
        </div>
    </PanelComp>
</template>

<script setup lang="ts">
import { IEditorItem } from '@/types/item'
import { logger } from '@/utils/logger'
import { readUidList } from '@/utils/uid'
import { GM_getValue, GM_setValue } from '$'
import { uniq } from 'es-toolkit/array'
import { onUnmounted, ref, type WatchStopHandle } from 'vue'
import { watchDebounced } from '@vueuse/core'
import PanelComp from './PanelComp.vue'
import DescriptionComp from './items/DescriptionComp.vue'

const isEditorShow = ref(false)
const editorData = ref('')
const currentItem = ref<IEditorItem | null>(null)
const readOnly = ref(false)
const errorMessage = ref('')

let stopWatch: WatchStopHandle | null = null
let original = ''

const readEditor = (item: IEditorItem) => {
    if (item.normalizeLine) return readUidList()
    try {
        const data = GM_getValue<unknown>(item.id, [])
        if (Array.isArray(data) && data.every((entry) => typeof entry === 'string')) {
            return { values: data as string[], valid: true }
        }
    } catch {}
    return { values: [], valid: false }
}

const asText = (values: string[]) => (values.length ? values.join('\n') + '\n' : '')

const save = (item: IEditorItem, value: string) => {
    try {
        const lines: string[] = []
        for (const [index, line] of value.split('\n').entries()) {
            if (!line.trim()) {
                continue
            }
            const normalized = item.normalizeLine ? item.normalizeLine(line) : line
            if (normalized === undefined) {
                errorMessage.value = `第 ${index + 1} 行不是有效的 UID。请填写正整数，本次修改尚未保存。`
                return false
            }
            lines.push(normalized)
        }
        if (item.normalizeLine) {
            const latest = readEditor(item)
            if (!latest.valid || asText(latest.values) !== original) {
                errorMessage.value = '名单异常或已在其他地方修改。请先复制需保留的内容，放弃本次修改后重新打开。'
                return false
            }
        }
        GM_setValue(item.id, uniq(lines))
        item.saveFn()
        return true
    } catch (err) {
        errorMessage.value = '保存失败，请重试。'
        logger.error(`EditorDialog ${item.id} saveData error`, err)
        return false
    }
}

const dismiss = () => {
    stopWatch?.()
    stopWatch = null
    currentItem.value = null
    readOnly.value = false
    errorMessage.value = ''
    original = ''
    editorData.value = ''
    isEditorShow.value = false
}

const closeEditor = () => {
    const item = currentItem.value
    const changed = item && (!item.normalizeLine || editorData.value !== original)
    if (item && changed && !readOnly.value && !save(item, editorData.value)) {
        return
    }
    dismiss()
}

const openEditor = (item: IEditorItem) => {
    if (isEditorShow.value) {
        closeEditor()
        if (isEditorShow.value) {
            return
        }
    }
    currentItem.value = item
    const data = readEditor(item)
    readOnly.value = !data.valid
    if (readOnly.value) {
        errorMessage.value = '名单格式异常或读写失败。仅显示可识别的条目，已暂停写入，请先备份并核对脚本存储。'
    }
    original = asText(data.values)
    editorData.value = original

    // 避免逐字输入长 UID 时误存前几位。其他编辑器仍保留自动保存。
    if (!item.normalizeLine && !readOnly.value) {
        const stop = watchDebounced(
            editorData,
            (value) => {
                if (stopWatch === stop) {
                    save(item, value)
                }
            },
            { debounce: 1000 },
        )
        stopWatch = stop
    }
    isEditorShow.value = true
}

onUnmounted(dismiss)

defineExpose({ openEditor })
</script>
