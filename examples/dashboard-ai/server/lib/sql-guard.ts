/**
 * SQL read-only guard — prevents injection and write operations.
 */

const WRITE_KEYWORDS = /\b(INSERT|UPDATE|DELETE|DROP|CREATE|ALTER|TRUNCATE|REPLACE|GRANT|REVOKE)\b/i

export interface SqlGuardResult {
  safe: boolean
  error?: string
  sql: string
}

export function guardSql(raw: string): SqlGuardResult {
  const trimmed = raw.trim()

  if (!trimmed.toUpperCase().startsWith('SELECT')) {
    return { safe: false, error: '只允许 SELECT 语句', sql: raw }
  }

  if (WRITE_KEYWORDS.test(trimmed)) {
    return { safe: false, error: '不允许数据修改或权限操作语句', sql: raw }
  }

  const withoutTrailing = trimmed.replace(/;\s*$/, '')
  if (withoutTrailing.includes(';')) {
    return { safe: false, error: '不允许多语句查询', sql: raw }
  }

  const safeSql = /LIMIT\s+\d+/i.test(trimmed)
    ? trimmed
    : `${withoutTrailing} LIMIT 500`

  return { safe: true, sql: safeSql }
}
