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

// Add your enum queries here after running Phase 1 of the skill
loadEnums([
  // { field: 'dept_name', sql: 'SELECT DISTINCT dept_name FROM your_table WHERE dept_name IS NOT NULL ORDER BY dept_name' },
]).then(() => {
  app.listen(PORT, () => {
    console.log(`[server] running on http://localhost:${PORT}`)
  })
})
