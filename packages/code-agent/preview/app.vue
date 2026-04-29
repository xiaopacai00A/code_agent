<script setup lang="ts">
// This starter template is using Vue 3 <script setup> SFCs
// Check out https://vuejs.org/api/sfc-script-setup.html#script-setup
import { ref, onMounted } from 'vue';
import demoPage from '../pages/demo-page.json';

const schemaContent = ref(JSON.stringify(demoPage, null, '\t'));
const schema = ref<any>({});
function loadSchema() {
    const schemaObject = JSON.parse(JSON.stringify(demoPage, null, '\t'));
    schema.value = schemaObject;
}

function clearSchema() {
    schema.value = {};
}
onMounted(() => {
    loadSchema()
})

</script>
<template>
    <div style="display: flex; width: 100%">
        <div style="width: 1280px; height: 768px; position: relative">
            <f-dynamic-view :schema="schema"></f-dynamic-view>
        </div>
    </div>
</template>
