# ai-data-dashboard

A Claude Code skill for scaffolding the **natural language → SQL → generative UI dashboard** pattern.

## What it builds

- SSE streaming chat endpoint (Express + AI SDK v6)
- `show-widget` fence renderer (Vue 3 iframe sandbox)
- Read-only SQL tool with injection guard
- Enum grounding to prevent hallucination
- Multi-turn conversation store (in-memory, TTL-based)
- Preset questions panel

## Install

```bash
# As a superpowers plugin
git clone https://github.com/<author>/ai-data-dashboard-skill \
  ~/.claude/plugins/ai-data-dashboard

# Or copy the skill file directly
cp skills/ai-data-dashboard.md ~/.claude/skills/
```

## Usage

In Claude Code, say:
> "搭建数据看板" or "/ai-data-dashboard"

Claude will ask 5 questions about your database and business rules, then generate all files.

## Example

See `examples/dashboard-ai/` for a working demo (MySQL required, no real business data).

## License

MIT
