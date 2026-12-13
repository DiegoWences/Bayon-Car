import { createHash, randomBytes, scrypt, timingSafeEqual } from 'node:crypto'
import type pg from 'pg'

export const SESSION_DAYS = 90
export const MIN_PASSWORD = 10

const derive = (password: string, salt: Buffer) =>
  new Promise<Buffer>((ok, fail) =>
    scrypt(password.normalize(), salt, 32, { N: 32768, r: 8, p: 1, maxmem: 64 * 1024 * 1024 }, (e, key) => (e ? fail(e) : ok(key))),
  )

export async function hashPassword(password: string) {
  const salt = randomBytes(16)
  return `${salt.toString('base64')}:${(await derive(password, salt)).toString('base64')}`
}

export async function verifyPassword(password: string, stored: string) {
  const [salt, key] = stored.split(':').map((s) => Buffer.from(s, 'base64'))
  return timingSafeEqual(await derive(password, salt), key)
}

const digest = (text: string) => createHash('sha256').update(text).digest('hex')
export const sameText = (a: string, b: string) => timingSafeEqual(Buffer.from(digest(a)), Buffer.from(digest(b)))
const decoy = hashPassword(randomBytes(16).toString('hex'))

// Máximo 10 intentos fallidos por clave (un correo, el código inicial…) cada 15 minutos.
const failures = new Map<string, { count: number; until: number }>()

/** Anota un intento y dice si está permitido. Se cuenta antes de comprobar, para que no sirva lanzar muchos a la vez. */
export function attempt(key: string) {
  const now = Date.now()
  for (const [k, f] of failures) if (f.until < now) failures.delete(k)
  const f = failures.get(key) ?? { count: 0, until: now + 15 * 60_000 }
  if (f.count >= 10) return false
  f.count++
  failures.set(key, f)
  return true
}
export const attemptPassed = (key: string) => failures.delete(key)

export async function createSession(db: pg.Pool, user: string) {
  const token = randomBytes(32).toString('base64url')
  await db.query('delete from sessions where expires_at < now()')
  await db.query(`insert into sessions values ($1, $2, now() + make_interval(days => $3))`, [digest(token), user, SESSION_DAYS])
  return token
}

/** Devuelve el id de la persona, o null si no coincide. */
export async function checkLogin(db: pg.Pool, email: string, password: string) {
  const { rows } = await db.query<{ id: string; password_hash: string }>('select id, password_hash from users where email = $1', [email])
  // Con un correo inexistente se calcula igual, para no revelar por el tiempo si existe.
  const valid = await verifyPassword(password, rows[0]?.password_hash ?? (await decoy))
  return valid && rows[0] ? rows[0].id : null
}

export async function sessionUser(db: pg.Pool, token: string | undefined) {
  if (!token) return null
  const { rows } = await db.query<{ user_id: string }>('select user_id from sessions where token_hash = $1 and expires_at > now()', [digest(token)])
  return rows[0]?.user_id ?? null
}

export const logout = (db: pg.Pool, token: string) => db.query('delete from sessions where token_hash = $1', [digest(token)])
