<template>
  <div style="max-width: 800px; margin: 0 auto; padding: 24px;">
    <PresetQuestions :questions="presets" @select="askQuestion" />

    <div v-for="(seg, i) in segments" :key="i" style="margin-top: 16px;">
      <div v-if="seg.type === 'text'" style="white-space: pre-wrap;">{{ seg.content }}</div>
      <WidgetRenderer v-else :widget-code="seg.data.widget_code" :title="seg.data.title" />
    </div>

    <div v-if="isStreaming" style="color: #94a3b8; margin-top: 8px;">Thinking…</div>
    <div v-if="error" style="color: #ef4444; margin-top: 8px;">{{ error }}</div>

    <form @submit.prevent="askQuestion(input)" style="margin-top: 16px; display: flex; gap: 8px;">
      <input v-model="input" placeholder="Ask a question…" style="flex: 1; padding: 8px; border: 1px solid #e2e8f0; border-radius: 6px;" />
      <button type="submit" :disabled="isStreaming">Send</button>
    </form>
  </div>
</template>

<script setup lang="ts">
import { ref, computed } from 'vue'
import { nanoid } from 'nanoid'
import { useChat } from './composables/useChat'
import { parseAllShowWidgets } from './lib/widget-parser'
import PresetQuestions from './components/PresetQuestions.vue'
import WidgetRenderer from './components/WidgetRenderer.vue'

const { content, isStreaming, error, send } = useChat()
const input = ref('')
const conversationKey = nanoid()

const presets = ['What data is in the database?', 'Show me a summary chart', 'Analyze trends']

const segments = computed(() => parseAllShowWidgets(content.value))

async function askQuestion(question: string) {
  if (!question.trim() || isStreaming.value) return
  input.value = ''
  await send({ conversationKey, question })
}
</script>
