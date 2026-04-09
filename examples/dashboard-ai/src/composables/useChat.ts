import { ref } from 'vue'

export function useChat() {
  const content = ref('')
  const isStreaming = ref(false)
  const error = ref<string | null>(null)

  async function send({
    conversationKey,
    question,
  }: {
    conversationKey: string
    question: string
  }) {
    content.value = ''
    error.value = null
    isStreaming.value = true

    try {
      const res = await fetch('/api/chat-stream', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ conversationKey, question }),
      })

      if (!res.ok) throw new Error(`HTTP ${res.status}`)
      if (!res.body) throw new Error('No response body')

      const reader = res.body.getReader()
      const decoder = new TextDecoder()
      let buffer = ''

      while (true) {
        const { done, value } = await reader.read()
        if (done) break

        buffer += decoder.decode(value, { stream: true })
        const lines = buffer.split('\n')
        buffer = lines.pop() ?? ''

        for (const line of lines) {
          if (!line.startsWith('data: ')) continue
          const payload = line.slice(6)
          if (payload === '[DONE]') break
          if (payload.startsWith('[ERROR]')) {
            error.value = payload.slice(8)
            break
          }
          try {
            content.value += JSON.parse(payload)
          } catch {
            // ignore malformed frames
          }
        }
      }
    } catch (err) {
      error.value = String(err)
    } finally {
      isStreaming.value = false
    }
  }

  return { content, isStreaming, error, send }
}
