/**
 * System prompt builder — demo version.
 * Replace BASE_PROMPT with your confirmed system prompt from Phase 1.
 */

import { getEnumSection } from './enum-loader'

const BASE_PROMPT = `You are a data analysis assistant. Use the execute_sql tool to query the database and answer questions. You can use show-widget fences to render charts.

## show-widget format
Use this exact format to render charts:
\`\`\`show-widget
{"title":"chart_id","widget_code":"<html or svg string>"}
\`\`\``

export function buildSystemPrompt(): string {
  return BASE_PROMPT + getEnumSection()
}
