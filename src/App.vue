<template>
    <div class="text-base">
        <RulePanelView></RulePanelView>
        <FilterPanelView></FilterPanelView>
        <ContextMenuView></ContextMenuView>
    </div>
</template>

<script setup lang="ts">
import ContextMenuView from './views/ContextMenuView.vue'
import FilterPanelView from './views/FilterPanelView.vue'
import RulePanelView from './views/RulePanelView.vue'
</script>
