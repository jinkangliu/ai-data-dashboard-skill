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
