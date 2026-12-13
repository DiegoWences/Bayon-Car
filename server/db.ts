import { existsSync, readdirSync, readFileSync } from 'node:fs'
import pg from 'pg'

if (existsSync('.env')) process.loadEnvFile('.env')

pg.types.setTypeParser(pg.types.builtins.DATE, (v) => v) // 'AAAA-MM-DD', sin convertir a instante
pg.types.setTypeParser(pg.types.builtins.NUMERIC, Number)

export function connect(url = process.env.DATABASE_URL) {
  if (!url) throw new Error('Falta DATABASE_URL (ver .env.example)')
  const pool = new pg.Pool({ connectionString: url, max: 5 })
  pool.on('error', (e) => console.error('Conexión con la base de datos perdida:', e.message))
  return pool
}

/** Aplica en orden los .sql de db/migrations que falten. */
export async function migrate(pool: pg.Pool) {
  const db = await pool.connect()
  try {
    await db.query('begin')
    await db.query('select pg_advisory_xact_lock(4711)')
    await db.query('create table if not exists migrations (name text primary key, applied_at timestamptz not null default now())')
    const done = new Set((await db.query<{ name: string }>('select name from migrations')).rows.map((r) => r.name))
    const dir = new URL('../db/migrations/', import.meta.url)
    for (const name of readdirSync(dir).filter((f) => f.endsWith('.sql')).sort()) {
      if (done.has(name)) continue
      await db.query(readFileSync(new URL(name, dir), 'utf8'))
      await db.query('insert into migrations (name) values ($1)', [name])
      console.log('Migración aplicada:', name)
    }
    await db.query('commit')
  } catch (e) {
    await db.query('rollback')
    throw e
  } finally {
    db.release()
  }
}

/** Crea la base de datos si no existe, en el mismo servidor, y devuelve su dirección. */
export async function ensureDatabase(name: string, { fresh = false } = {}) {
  const admin = connect()
  if (fresh) await admin.query(`drop database if exists ${name} with (force)`)
  const { rows } = await admin.query('select 1 from pg_database where datname = $1', [name])
  if (!rows.length) await admin.query(`create database ${name}`)
  await admin.end()
  const url = new URL(process.env.DATABASE_URL!)
  url.pathname = '/' + name
  return url.href
}
