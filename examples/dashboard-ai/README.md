# AI Data Dashboard — Example

A minimal working example of the ai-data-dashboard skill output.

## Requirements

- Node.js 18+
- MySQL database with a readable table

## Setup

```bash
cp .env.example .env
# Edit .env with your database credentials and AI API key
npm install
npm run dev
```

Open http://localhost:5173

## What you'll see

- A preset questions panel at the top
- A streaming chat interface
- AI responses that include interactive charts rendered via show-widget fences

## Customizing

1. Edit `server/lib/system-prompt.ts` — replace `BASE_PROMPT` with your business context
2. Edit `server/index.ts` — add your enum grounding queries to `loadEnums([])`
3. Edit `src/App.vue` — replace `presets` array with your business questions
