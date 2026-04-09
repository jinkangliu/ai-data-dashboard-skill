<template>
  <div class="preset-questions">
    <button
      v-for="q in questions"
      :key="q"
      class="preset-btn"
      @click="emit('select', q)"
    >
      {{ q }}
    </button>
  </div>
</template>

<script setup lang="ts">
defineProps<{ questions: string[] }>()
const emit = defineEmits<{ select: [question: string] }>()
</script>

<style scoped>
.preset-questions {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  padding: 12px 0;
}
.preset-btn {
  padding: 6px 14px;
  border: 1px solid #e2e8f0;
  border-radius: 9999px;
  background: #f8fafc;
  font-size: 13px;
  cursor: pointer;
  transition: background 0.15s;
}
.preset-btn:hover {
  background: #e2e8f0;
}
</style>
