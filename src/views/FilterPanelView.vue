<template>
    <PanelComp
        v-bind="{ title: '过滤设置', widthPercent: 28, heightPercent: 40, minWidth: 360, minHeight: 360 }"
        v-show="store.isShow"
        @close="store.hide"
    >
        <div class="mx-2 my-1 text-black">
            <h3 class="mb-1 rounded-lg bg-blue-50 px-3 py-2 font-bold text-blue-900">共享 UID 黑名单</h3>
            <EditorComp v-bind="uidEditor" @edit="editorDialogRef?.openEditor($event)" />
            <h3 class="mt-3 mb-1 rounded-lg bg-blue-50 px-3 py-2 font-bold text-blue-900">过滤范围</h3>
            <div v-for="item in filterSwitches" :key="item.id">
                <SwitchControl
                    :name="item.name"
                    :model-value="item.enabled.value"
                    @update:model-value="item.setEnabled"
                />
                <p v-if="item.error.value" role="alert" class="ml-2 text-sm text-red-700">{{ item.error.value }}</p>
            </div>
            <p class="mt-2 text-sm text-gray-600">右键单击作者名，核对 UID 后选择屏蔽或解除屏蔽。</p>
        </div>
    </PanelComp>
    <EditorDialog ref="editorDialogRef" />
</template>

<script setup lang="ts">
import EditorDialog from '@/components/EditorDialog.vue'
import EditorComp from '@/components/items/EditorComp.vue'
import SwitchControl from '@/components/items/SwitchControl.vue'
import PanelComp from '@/components/PanelComp.vue'
import { uidEditor } from '@/modules/filters/core/uid'
import { filterSwitches } from '@/modules/filters/settings'
import { useFilterPanelStore } from '@/stores/view'
import { ref } from 'vue'

const store = useFilterPanelStore()
const editorDialogRef = ref<InstanceType<typeof EditorDialog> | null>(null)
</script>
