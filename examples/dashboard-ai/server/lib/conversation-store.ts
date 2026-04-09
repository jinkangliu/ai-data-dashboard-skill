/**
 * In-memory multi-turn conversation history.
 */

export interface ChatMessage {
  role: 'user' | 'assistant'
  content: string
}

interface ConversationEntry {
  messages: ChatMessage[]
  lastActive: number
}

const store = new Map<string, ConversationEntry>()

const TTL_MS = (Number(process.env.CONV_TTL_MINUTES) || 60) * 60 * 1000
const MAX_TURNS = Number(process.env.CONV_MAX_TURNS) || 10

setInterval(() => {
  const now = Date.now()
  for (const [key, entry] of store.entries()) {
    if (now - entry.lastActive > TTL_MS) store.delete(key)
  }
}, 5 * 60 * 1000).unref()

export function getHistory(conversationId: string): ChatMessage[] {
  return store.get(conversationId)?.messages ?? []
}

export function appendHistory(
  conversationId: string,
  userMsg: string,
  assistantMsg: string,
): void {
  const entry = store.get(conversationId) ?? { messages: [], lastActive: 0 }
  entry.messages.push(
    { role: 'user', content: userMsg },
    { role: 'assistant', content: assistantMsg },
  )
  while (entry.messages.length > MAX_TURNS * 2) {
    entry.messages.splice(0, 2)
  }
  entry.lastActive = Date.now()
  store.set(conversationId, entry)
}

export function clearHistory(conversationId: string): void {
  store.delete(conversationId)
}
