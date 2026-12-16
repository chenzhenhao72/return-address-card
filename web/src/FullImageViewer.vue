<script setup lang="ts">
import { ref, watch } from 'vue'
const props = defineProps<{src:string;label:string;finalImage:boolean}>()
const dialog = ref<HTMLDialogElement>(), closeButton = ref<HTMLButtonElement>()
const visible = ref(false), zoom = ref(false)
let opener: HTMLElement | null = null
function open(event: MouseEvent) {
  opener = event.currentTarget as HTMLElement
  zoom.value = false
  visible.value = true
  dialog.value?.showModal()
  closeButton.value?.focus()
}
function closed() {
  visible.value = false
  opener?.focus()
  opener = null
}
watch(() => props.src, () => { zoom.value = false })
defineExpose({open})
</script>
<template>
<dialog ref="dialog" class="image-dialog" aria-labelledby="viewer-title" @close="closed">
  <header class="viewer-tools">
    <h2 id="viewer-title">{{ label }}</h2>
    <button class="soft" type="button" :aria-pressed="zoom" @click="zoom=!zoom">{{ zoom ? '适应整图' : '放大' }}</button>
    <button ref="closeButton" class="soft" type="button" @click="dialog?.close()">关闭</button>
  </header>
  <div class="viewer-stage" :class="{zoom}" tabindex="0" role="region" aria-label="整图浏览区域">
    <img v-if="visible" :src="src" :alt="label+'整图'">
  </div>
  <p class="caption">{{ finalImage ? '可长按图片保存 PNG 原图。' : '此图仅供核对，生成并保存后可获得 PNG 原图。' }}</p>
</dialog>
</template>
