/**
 * Enum grounding — loads valid enum values at startup.
 */

import { readonlyQuery } from '../db'

const enumValues: Record<string, string[]> = {}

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

export function getEnumSection(): string {
  const entries = Object.entries(enumValues)
  if (entries.length === 0) return ''
  const lines = entries.map(([field, values]) => `- ${field}：${values.join('、')}`)
  return `\n## 有效枚举值（严禁使用以下列表之外的名称）\n${lines.join('\n')}\n`
}
