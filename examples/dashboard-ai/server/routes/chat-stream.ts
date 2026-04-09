/**
 * POST /api/chat-stream — SSE streaming endpoint.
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
  description: `Execute a read-only SQL SELECT query against your_table for data analysis.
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
