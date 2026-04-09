<template>
  <div style="position: relative; width: 100%;">
    <iframe
      ref="iframeEl"
      sandbox="allow-scripts"
      :srcdoc="srcdoc"
      :title="title || 'Widget'"
      :style="{
        width: '100%',
        height: iframeHeight + 'px',
        border: 'none',
        display: 'block',
        transition: 'height 0.2s ease-out',
      }"
      @load="onLoad"
    />
  </div>
</template>

<script setup lang="ts">
import { ref, computed, onMounted, onUnmounted } from 'vue'

const props = defineProps<{
  widgetCode: string
  title?: string
}>()

const iframeEl = ref<HTMLIFrameElement | null>(null)
const iframeHeight = ref(300)

const srcdoc = computed(() => `<!DOCTYPE html>
<html>
<head>
<meta charset="utf-8">
<style>
  * { box-sizing: border-box; margin: 0; padding: 0; }
  body { background: transparent; font-family: system-ui, sans-serif; }
</style>
</head>
<body>
${props.widgetCode}
</body>
</html>`)

function onLoad() {
  try {
    const doc = iframeEl.value?.contentDocument
    if (doc) {
      iframeHeight.value = doc.documentElement.scrollHeight || 300
    }
  } catch {
    // Cross-origin: keep default height
  }
}

function onMessage(e: MessageEvent) {
  if (e.data?.type === 'widget-height' && typeof e.data.height === 'number') {
    iframeHeight.value = e.data.height
  }
}

onMounted(() => window.addEventListener('message', onMessage))
onUnmounted(() => window.removeEventListener('message', onMessage))
</script>
