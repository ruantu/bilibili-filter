<template>
    <SwitchGroup class="m-0.5 h-fit w-full rounded-lg py-1 hover:bg-blue-50/50">
        <div class="flex items-center">
            <SwitchLabel class="flex flex-1 flex-row text-black">
                <Switch
                    v-model="enabled"
                    :class="enabled ? 'bg-[#00AEEC]' : 'bg-gray-200'"
                    class="relative inline-flex h-6 w-11 items-center rounded-full outline-hidden transition-colors"
                >
                    <span
                        :class="enabled ? 'translate-x-6' : 'translate-x-1'"
                        class="inline-block h-4 w-4 transform rounded-full bg-white transition-transform"
                    />
                </Switch>
                <p class="ml-2 flex-1">{{ name }}</p>
            </SwitchLabel>
        </div>
    </SwitchGroup>
    <DescriptionComp class="pl-9" v-if="description?.length" :description="description"></DescriptionComp>
</template>

<script setup lang="ts">
import { Switch, SwitchGroup, SwitchLabel } from '@headlessui/vue'
import DescriptionComp from './DescriptionComp.vue'

defineProps<{
    name: string
    description?: string[]
}>()

const enabled = defineModel<boolean>({ required: true })
</script>
