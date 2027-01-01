<template>
    <SwitchControl v-model="enabled" :name="name" :description="description" />
</template>

<script setup lang="ts">
import { ISwitchItem } from '@/types/item'
import { logger } from '@/utils/logger'
import { GM_getValue, GM_setValue } from '$'
import { ref, watch } from 'vue'
import SwitchControl from './SwitchControl.vue'

const item = defineProps<ISwitchItem>()

const enabled = ref(GM_getValue(item.id, item.defaultEnable ?? false))

watch(enabled, () => {
    try {
        if (enabled.value) {
            if (!item.noStyle) {
                document.documentElement.setAttribute(item.attrName ?? item.id, '')
            }
            if (item.enableFn) {
                item.enableFn()?.catch(() => {})
            }
            GM_setValue(item.id, true)
        } else {
            if (!item.noStyle) {
                document.documentElement.removeAttribute(item.attrName ?? item.id)
            }
            if (item.disableFn) {
                item.disableFn()?.catch((err) => {
                    throw err
                })
            }
            GM_setValue(item.id, false)
        }
    } catch (err) {
        logger.error(`SwitchComp ${item.id} error`, err)
    }
})
</script>
