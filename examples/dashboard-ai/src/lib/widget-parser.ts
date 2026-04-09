/**
 * Parses show-widget fences from streaming SSE text.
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
      segments.push({ type: 'text', content: match[0] })
    }
    lastIndex = match.index + match[0].length
  }

  if (lastIndex < raw.length) {
    segments.push({ type: 'text', content: raw.slice(lastIndex) })
  }

  return segments
}

export function extractTruncatedWidget(raw: string): string | null {
  const openIdx = raw.lastIndexOf('```show-widget')
  if (openIdx === -1) return null
  const afterOpen = raw.slice(openIdx + '```show-widget'.length)
  if (afterOpen.includes('```')) return null
  const codeMatch = afterOpen.match(/"widget_code"\s*:\s*"([\s\S]*)$/)
  return codeMatch ? codeMatch[1] : ''
}
