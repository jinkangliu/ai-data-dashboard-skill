# AI Data Dashboard

Guide the user through building the **natural language → SQL → `show-widget` generative UI + preset questions** pattern, in two phases.

**Triggers:** "搭建数据看板", "接入AI数据分析", "build dashboard", "/ai-data-dashboard"

---

## HARD GATE

Do NOT generate any files until the user has answered all 5 questions AND confirmed the generated system prompt draft. This applies without exception.

---

## Phase 1 — Business Context Collection

Ask the following questions **one at a time**, in order. Wait for the user's answer before asking the next.

### Question 1 — Database table

Ask:
> "请告诉我你的数据库表名，以及每个核心字段的语义（每行一个字段，格式：字段名：说明）。"

Store answer as: `TABLE_SCHEMA`

### Question 2 — Enum fields for grounding

Ask:
> "哪些字段的值是有限枚举？请提供字段名和对应的查询 SQL（用于启动时加载防幻觉）。例如：dept_name → SELECT DISTINCT dept_name FROM your_table"

Store answer as: `ENUM_FIELDS`

### Question 3 — Business rules

Ask:
> "有哪些核心业务规则需要 AI 知道？例如：计算公式、异常判断条件、重要约束。"

Store answer as: `BUSINESS_RULES`

### Question 4 — IM integration

Ask:
> "需要接入即时通讯工具吗？
> A. 钉钉
> B. 企业微信
> C. 不需要"

Store answer as: `IM_TYPE` (`dingtalk` | `wecom` | `none`)

### Question 5 — Frontend stack

Ask:
> "前端技术栈是什么？
> A. Vue 3
> B. React
> C. 纯 HTML（无构建工具）"

Store answer as: `FRONTEND` (`vue3` | `react` | `html`)

---

### System Prompt Draft

After all 5 answers, generate and show this draft. Ask the user to confirm or edit before proceeding to Phase 2.

```
# 业务上下文
你是 [业务助手名称]，专注于 [领域] 数据分析。

## 数据表说明
数据库表：[TABLE_SCHEMA 中的表名]
[TABLE_SCHEMA 中的字段列表，每行格式：- field_name：说明]

## 有效枚举值（严禁使用以下列表之外的名称）
[ENUM_FIELDS 中每个枚举字段，格式：
- field_name：[值列表在启动时动态填充]]

## 核心分析规则
[BUSINESS_RULES 中的规则，逐条列出]

## 回答规范
- 涉及数据时调用 execute_sql 工具查询实时数据
- ⚠️ 严禁编造数据！所有名称、金额、数量必须来自 execute_sql 查询结果
- 可使用 show-widget 代码围栏输出交互图表
```

Say: "以上是根据你的描述生成的 system prompt 草稿。请确认（或告诉我需要修改的地方），确认后我将生成所有文件。"

Wait for confirmation before proceeding.

---

## Phase 2 — File Generation

Generate all files below. Substitute placeholders with values from Phase 1.

`CONFIRMED_SYSTEM_PROMPT` = the confirmed system prompt from Phase 1.
`TABLE_NAME` = table name from TABLE_SCHEMA.
`ENUM_QUERIES` = queries from ENUM_FIELDS.

### Generate: `server/lib/sql-guard.ts`

```typescript
/**
 * SQL read-only guard — prevents injection and write operations.
 * Apply this before passing any LLM-generated SQL to the database.
 */

const WRITE_KEYWORDS = /\b(INSERT|UPDATE|DELETE|DROP|CREATE|ALTER|TRUNCATE|REPLACE|GRANT|REVOKE)\b/i

export interface SqlGuardResult {
  safe: boolean
  error?: string
  sql: string
}

/**
 * Validates and sanitizes an LLM-generated SQL string.
 * - Must start with SELECT
 * - No write/DDL keywords
 * - No multi-statement (semicolon in middle)
 * - Auto-appends LIMIT 500 if missing
 */
export function guardSql(raw: string): SqlGuardResult {
  const trimmed = raw.trim()

  if (!trimmed.toUpperCase().startsWith('SELECT')) {
    return { safe: false, error: '只允许 SELECT 语句', sql: raw }
  }

  if (WRITE_KEYWORDS.test(trimmed)) {
    return { safe: false, error: '不允许数据修改或权限操作语句', sql: raw }
  }

  // Semicolon anywhere except at the very end = multi-statement
  const withoutTrailing = trimmed.replace(/;\s*$/, '')
  if (withoutTrailing.includes(';')) {
    return { safe: false, error: '不允许多语句查询', sql: raw }
  }

  const safeSql = /LIMIT\s+\d+/i.test(trimmed)
    ? trimmed
    : `${withoutTrailing} LIMIT 500`

  return { safe: true, sql: safeSql }
}
```

### Generate: `server/lib/conversation-store.ts`

```typescript
/**
 * In-memory multi-turn conversation history.
 *
 * For horizontal scaling, replace the Map with Redis — the interface is stable.
 * TTL and MAX_TURNS are configurable via environment variables.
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

// GC expired sessions every 5 minutes.
// .unref() prevents this timer from keeping the process alive.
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
  // Drop oldest turn (2 messages) when over limit
  while (entry.messages.length > MAX_TURNS * 2) {
    entry.messages.splice(0, 2)
  }
  entry.lastActive = Date.now()
  store.set(conversationId, entry)
}

export function clearHistory(conversationId: string): void {
  store.delete(conversationId)
}
```

### Generate: `server/lib/enum-loader.ts`

```typescript
/**
 * Enum grounding — loads valid enum values at startup and exposes them
 * for injection into the system prompt. Prevents LLM from hallucinating
 * department names, business modes, or other finite-value fields.
 *
 * To add periodic refresh: wrap loadEnums() in setInterval(...).unref()
 * and call it on startup. Not included by default — startup load is enough
 * for most deployments.
 */

import { readonlyQuery } from '../db'

// Populated by ENUM_QUERIES from Phase 1
// Example shape: { dept_name: ['华东', '华南', ...], biz_mode: ['现货', '期货'] }
const enumValues: Record<string, string[]> = {}

/**
 * Call once at server startup.
 * queries is an array of { field, sql } objects generated from Phase 1.
 */
export async function loadEnums(
  queries: Array<{ field: string; sql: string }>,
): Promise<void> {
  await Promise.all(
    queries.map(async ({ field, sql }) => {
      try {
        const rows = await readonlyQuery(sql)
        enumValues[field] = rows.map((r: any) => String(Object.values(r)[0]))
        console.log(`[enum-loader] ${field}: ${enumValues[field].length} values loaded`)
      } catch (err) {
        console.error(`[enum-loader] Failed to load ${field}:`, err)
      }
    }),
  )
}

/**
 * Returns the enum section to inject into the system prompt.
 * Returns empty string if no enums loaded yet.
 */
export function getEnumSection(): string {
  const entries = Object.entries(enumValues)
  if (entries.length === 0) return ''
  const lines = entries.map(([field, values]) => `- ${field}：${values.join('、')}`)
  return `\n## 有效枚举值（严禁使用以下列表之外的名称）\n${lines.join('\n')}\n`
}
```

### Generate: `server/lib/system-prompt.ts`

```typescript
/**
 * Builds the system prompt by combining the confirmed base prompt
 * (from Phase 1) with the dynamically loaded enum section.
 */

import { getEnumSection } from './enum-loader'

// Paste the confirmed system prompt from Phase 1 here.
const BASE_PROMPT = `CONFIRMED_SYSTEM_PROMPT`

export function buildSystemPrompt(): string {
  return BASE_PROMPT + getEnumSection()
}
```

### Generate: `server/routes/chat-stream.ts`

```typescript
/**
 * POST /api/chat-stream
 *
 * SSE streaming endpoint. Each chunk is JSON-serialized to prevent
 * newlines inside chunk text from breaking the SSE frame format.
 *
 * Request body: { conversationKey: string, question: string }
 * SSE frames:   data: <JSON-encoded string>\n\n
 * End frame:    data: [DONE]\n\n
 */

import { Router } from 'express'
import { createOpenAI } from '@ai-sdk/openai'
import { streamText, tool, jsonSchema, stepCountIs } from 'ai'
import { readonlyQuery } from '../db'
import { buildSystemPrompt } from '../lib/system-prompt'
import { getHistory, appendHistory } from '../lib/conversation-store'
import { guardSql } from '../lib/sql-guard'
import 'dotenv/config'

const router = Router()

const openaiClient = createOpenAI({
  apiKey: process.env.AI_API_KEY!,
  baseURL: process.env.AI_BASE_URL,
})

const executeSqlTool = tool({
  description: `Execute a read-only SQL SELECT query against TABLE_NAME for data analysis.
Only SELECT is allowed. Use aggregations (SUM/AVG/COUNT/GROUP BY). No SELECT *.
Returns at most 500 rows.`,
  inputSchema: jsonSchema<{ sql: string; description: string }>({
    type: 'object',
    properties: {
      sql: { type: 'string', description: 'A read-only SQL SELECT statement' },
      description: { type: 'string', description: 'What this query computes' },
    },
    required: ['sql', 'description'],
    additionalProperties: false,
  }),
  execute: async ({ sql }) => {
    const guard = guardSql(sql)
    if (!guard.safe) return { error: guard.error }
    try {
      const rows = await readonlyQuery(guard.sql)
      return { rows, count: rows.length }
    } catch (err) {
      return { error: `SQL error: ${String(err)}` }
    }
  },
})

router.post('/', async (req, res) => {
  const { conversationKey, question } = req.body as {
    conversationKey: string
    question: string
  }

  if (!conversationKey || !question) {
    return res.status(400).json({ error: 'conversationKey and question are required' })
  }

  res.setHeader('Content-Type', 'text/event-stream; charset=utf-8')
  res.setHeader('Cache-Control', 'no-cache')
  res.setHeader('Connection', 'keep-alive')
  res.setHeader('X-Accel-Buffering', 'no')

  const model = process.env.AI_MODEL || 'gpt-4o-mini'
  const history = getHistory(conversationKey)
  const fullChunks: string[] = []

  try {
    const result = streamText({
      model: openaiClient.chat(model),
      system: buildSystemPrompt(),
      messages: [...history, { role: 'user', content: question }],
      tools: { execute_sql: executeSqlTool },
      stopWhen: stepCountIs(5),
    })

    for await (const chunk of result.textStream) {
      fullChunks.push(chunk)
      // JSON.stringify prevents newlines in chunk from breaking SSE frame format
      res.write(`data: ${JSON.stringify(chunk)}\n\n`)
    }

    res.write('data: [DONE]\n\n')
    res.end()

    appendHistory(conversationKey, question, fullChunks.join(''))
  } catch (err) {
    console.error('[chat-stream] error:', err)
    if (!res.headersSent) {
      res.status(500).json({ error: String(err) })
    } else {
      res.write(`data: [ERROR] ${String(err)}\n\n`)
      res.end()
    }
  }
})

export default router
```

### Generate: `server/db.ts`

```typescript
import mysql from 'mysql2/promise'
import 'dotenv/config'

const baseConfig = {
  host: process.env.DB_HOST || '127.0.0.1',
  port: Number(process.env.DB_PORT) || 3306,
  database: process.env.DB_NAME!,
  timezone: '+08:00',
  decimalNumbers: true,
}

export const readonlyPool = mysql.createPool({
  ...baseConfig,
  user: process.env.DB_READONLY_USER!,
  password: process.env.DB_READONLY_PASS!,
  connectionLimit: 5,
})

export async function readonlyQuery<T = Record<string, unknown>>(
  sql: string,
  params?: unknown[],
): Promise<T[]> {
  const [rows] = await readonlyPool.execute(sql, params)
  return rows as T[]
}
```

### Generate: `server/index.ts`

```typescript
import express from 'express'
import 'dotenv/config'
import chatStreamRouter from './routes/chat-stream'
import { loadEnums } from './lib/enum-loader'

const app = express()
const PORT = Number(process.env.PORT) || 3001

app.use(express.json({ limit: '10mb' }))

app.get('/api/health', (_req, res) => {
  res.json({ status: 'ok', time: new Date().toISOString() })
})

app.use('/api/chat-stream', chatStreamRouter)

// Load enum grounding from Phase 1 ENUM_QUERIES
// Replace the array below with your actual enum queries
loadEnums([
  // { field: 'dept_name', sql: 'SELECT DISTINCT dept_name FROM your_table WHERE dept_name IS NOT NULL ORDER BY dept_name' },
]).then(() => {
  app.listen(PORT, () => {
    console.log(`[server] running on http://localhost:${PORT}`)
  })
})
```

### Generate: `.env.example`

```
# AI provider
AI_API_KEY=your_api_key_here
AI_BASE_URL=https://api.openai.com/v1
AI_MODEL=gpt-4o-mini

# Database (read-only account)
DB_HOST=127.0.0.1
DB_PORT=3306
DB_NAME=your_database
DB_READONLY_USER=readonly_user
DB_READONLY_PASS=readonly_pass

# Conversation history
CONV_TTL_MINUTES=60
CONV_MAX_TURNS=10

# Server
PORT=3001
```

---

### Generate: `src/lib/widget-parser.ts`

```typescript
/**
 * Parses show-widget fences from streaming SSE text.
 *
 * A show-widget fence looks like:
 *   ```show-widget
 *   {"title":"chart_id","widget_code":"<html or svg string>"}
 *   ```
 *
 * During streaming the fence may be incomplete. Use extractTruncatedWidget
 * to detect a fence that has started but not yet closed.
 */

const FENCE_RE = /```show-widget\n([\s\S]*?)```/g

export interface ParsedWidget {
  title: string
  widget_code: string
}

export interface TextSegment {
  type: 'text'
  content: string
}

export interface WidgetSegment {
  type: 'widget'
  data: ParsedWidget
}

export type Segment = TextSegment | WidgetSegment

/**
 * Splits fully-closed fences from surrounding text.
 * Returns an ordered array of text and widget segments.
 */
export function parseAllShowWidgets(raw: string): Segment[] {
  const segments: Segment[] = []
  let lastIndex = 0
  let match: RegExpExecArray | null

  FENCE_RE.lastIndex = 0
  while ((match = FENCE_RE.exec(raw)) !== null) {
    if (match.index > lastIndex) {
      segments.push({ type: 'text', content: raw.slice(lastIndex, match.index) })
    }
    try {
      const parsed: ParsedWidget = JSON.parse(match[1].trim())
      segments.push({ type: 'widget', data: parsed })
    } catch {
      // Malformed JSON in fence — treat as text
      segments.push({ type: 'text', content: match[0] })
    }
    lastIndex = match.index + match[0].length
  }

  if (lastIndex < raw.length) {
    segments.push({ type: 'text', content: raw.slice(lastIndex) })
  }

  return segments
}

/**
 * Detects an incomplete (still-streaming) show-widget fence.
 * Returns the partial widget_code string, or null if no open fence.
 */
export function extractTruncatedWidget(raw: string): string | null {
  const openIdx = raw.lastIndexOf('```show-widget')
  if (openIdx === -1) return null
  const afterOpen = raw.slice(openIdx + '```show-widget'.length)
  if (afterOpen.includes('```')) return null // Already closed
  // Try to extract widget_code from partial JSON
  const codeMatch = afterOpen.match(/"widget_code"\s*:\s*"([\s\S]*)$/)
  return codeMatch ? codeMatch[1] : ''
}
```

### Generate: `src/composables/useChat.ts`

```typescript
/**
 * SSE streaming chat composable.
 *
 * Usage:
 *   const { content, isStreaming, error, send } = useChat()
 *   await send({ conversationKey: 'user-123', question: 'show me revenue by dept' })
 */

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
            // Ignore malformed frames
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
```

### Generate: `src/components/WidgetRenderer.vue`

```vue
<!--
  Renders a show-widget widget_code string inside a sandboxed iframe.
  Uses srcdoc injection — never innerHTML — to prevent XSS.
  CDN allowlist: cdn.jsdelivr.net, cdnjs.cloudflare.com, unpkg.com, esm.sh
-->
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

// Build srcdoc: inject widget_code into a minimal HTML shell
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
  // Read content height from iframe document after load
  try {
    const doc = iframeEl.value?.contentDocument
    if (doc) {
      iframeHeight.value = doc.documentElement.scrollHeight || 300
    }
  } catch {
    // Cross-origin: keep default height
  }
}

// Listen for height updates posted by widget scripts
function onMessage(e: MessageEvent) {
  if (e.data?.type === 'widget-height' && typeof e.data.height === 'number') {
    iframeHeight.value = e.data.height
  }
}

onMounted(() => window.addEventListener('message', onMessage))
onUnmounted(() => window.removeEventListener('message', onMessage))
</script>
```

### Generate: `src/components/PresetQuestions.vue`

```vue
<!--
  Displays a grid of preset question buttons.
  Emits 'select' with the question string when clicked.

  Usage:
    <PresetQuestions :questions="['各部门利润？', '本月敞口？']" @select="send" />
-->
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
```

### Generate: `src/App.vue` (minimal wiring example)

```vue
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

// Replace with your actual preset questions
const presets = ['各部门本月利润汇总', '当前敞口风险', '最近30天销售趋势']

const segments = computed(() => parseAllShowWidgets(content.value))

async function askQuestion(question: string) {
  if (!question.trim() || isStreaming.value) return
  input.value = ''
  await send({ conversationKey, question })
}
</script>
```
