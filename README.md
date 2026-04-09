# ai-data-dashboard

A Claude Code skill for scaffolding the **natural language → SQL → generative UI dashboard** pattern.

[中文文档](./README-CN.md)

## What it builds

| Component | Description |
|-----------|-------------|
| SSE streaming endpoint | Express + AI SDK v6, JSON-framed chunks |
| `show-widget` renderer | Vue 3 iframe sandbox — text and charts interleaved in stream |
| Read-only SQL tool | Injection guard: SELECT-only, keyword blacklist, auto LIMIT 500 |
| Enum grounding | Loads finite field values at startup to prevent LLM hallucination |
| Conversation store | In-memory multi-turn history, TTL-based GC, Redis-ready interface |
| Preset questions panel | One-click question buttons to lower the barrier for end users |

## How it works

The skill runs in **two phases**:

**Phase 1 — Context collection:** Claude asks 5 questions about your database schema, enum fields, business rules, IM integration, and frontend stack. It then generates a customized system prompt for your confirmation.

**Phase 2 — File generation:** After you confirm, Claude generates the complete file set into your project, pre-filled with your business context.

## Install

```bash
# Option 1: As a superpowers plugin (recommended)
git clone https://github.com/jinkangliu/ai-data-dashboard-skill \
  ~/.claude/plugins/ai-data-dashboard

# Option 2: Copy the skill file directly
cp skills/ai-data-dashboard.md ~/.claude/skills/
```

## Usage

In Claude Code, say:

```
搭建数据看板
```

or

```
/ai-data-dashboard
```

Claude will guide you through 5 questions, then generate all backend and frontend files.

## Generated file structure

```
server/
  routes/chat-stream.ts       # SSE streaming endpoint
  lib/
    sql-guard.ts              # Read-only SQL validator
    conversation-store.ts     # Multi-turn history (TTL + GC)
    enum-loader.ts            # Enum grounding loader
    system-prompt.ts          # System prompt builder
  db.ts                       # MySQL pool + readonlyQuery
  index.ts                    # Express entry point

src/
  components/
    WidgetRenderer.vue        # show-widget fence → iframe sandbox
    PresetQuestions.vue       # Preset question button grid
  composables/
    useChat.ts                # SSE consumer + streaming state
  lib/
    widget-parser.ts          # Streaming fence extraction

.env.example                  # All required environment variables
```

## Example

See [`examples/dashboard-ai/`](./examples/dashboard-ai/) for a working demo.

Requirements: Node.js 18+, MySQL database.

```bash
cd examples/dashboard-ai
cp .env.example .env
# Fill in your AI API key and database credentials
npm install
npm run dev
# Open http://localhost:5173
```

## Key design decisions

- **SSE frame format:** `data: ${JSON.stringify(chunk)}\n\n` — JSON-serialized to prevent newlines inside chunks from breaking the SSE frame format.
- **Widget sandbox:** `widget_code` is injected via `iframe srcdoc`, never `innerHTML`, to prevent XSS.
- **SQL safety:** Application-layer keyword blacklist + database-layer read-only account.
- **Enum grounding:** All finite field values are loaded into the system prompt at startup with an explicit "do not use values outside this list" instruction.
- **Conversation TTL:** Configurable via `CONV_TTL_MINUTES` and `CONV_MAX_TURNS` env vars.

## Requirements

- Node.js 18+
- MySQL (or any database with a read-only account)
- An OpenAI-compatible LLM API key

## License

MIT
