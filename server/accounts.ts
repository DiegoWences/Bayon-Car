import { randomBytes } from 'node:crypto'
import type pg from 'pg'
import { hashPassword, MIN_PASSWORD, verifyPassword } from './auth.ts'

export type NewAccount = { name: string; email: string; password: string }

/** Devuelve los datos limpios o un mensaje de error. */
export function parseAccount(body: Record<string, unknown> | null): NewAccount | string {
  const { name, email, password } = body ?? {}
  if (typeof name !== 'string' || !name.trim() || name.trim().length > 40) return 'Escribe un nombre (máximo 40 letras)'
  if (typeof email !== 'string' || !/^\S+@\S+\.\S+$/.test(email.trim())) return 'Ese correo no es válido'
  if (!validPassword(password)) return `La contraseña necesita al menos ${MIN_PASSWORD} caracteres`
  return { name: name.trim(), email: email.trim().toLowerCase(), password }
}

export const validPassword = (p: unknown): p is string => typeof p === 'string' && p.length >= MIN_PASSWORD && p.length <= 200

export const hasUsers = async (db: pg.Pool) => (await db.query('select 1 from users limit 1')).rows.length > 0

/**
 * La primera cuenta es siempre azul y la segunda naranja. Como el color no se puede
 * repetir, la base de datos garantiza que nunca haya más de dos.
 */
export async function createAccount(db: pg.Pool, a: NewAccount, color: 'azul' | 'naranja') {
  const { rows } = await db.query<{ id: string }>(
    'insert into users (email, name, color, password_hash) values ($1, $2, $3, $4) returning id',
    [a.email, a.name, color, await hashPassword(a.password)],
  )
  return rows[0].id
}

export async function changePassword(db: pg.Pool, user: string, current: string, next: string) {
  const { rows } = await db.query<{ password_hash: string }>('select password_hash from users where id = $1', [user])
  if (!(await verifyPassword(current, rows[0].password_hash))) return false
  await db.query('update users set password_hash = $1 where id = $2', [await hashPassword(next), user])
  await db.query('delete from sessions where user_id = $1', [user])
  return true
}

/** Contenido inventado del modo prueba. Solo actúa si la base está vacía. */
export async function seedTestData(db: pg.Pool) {
  if (await hasUsers(db)) return
  const locked = () => randomBytes(32).toString('hex') // nadie conoce la contraseña: solo se entra con el botón
  const diego = await createAccount(db, { name: 'Diego', email: 'diego@prueba.local', password: locked() }, 'azul')
  const sister = await createAccount(db, { name: 'Hermana', email: 'hermana@prueba.local', password: locked() }, 'naranja')
  const at = (n: number) => `((now() at time zone 'Europe/Madrid')::date + ${n})::timestamp at time zone 'Europe/Madrid'`
  await db.query(`update car set plate = '0000 BBB', itv_date = current_date + 21, insurance_date = current_date + 190,
    next_service_date = current_date + 120, next_service_km = 30000`)
  await db.query(
    `insert into reservations (user_id, starts_at, ends_at, all_day, reason) values
      ($2, ${at(0)}, ${at(2)}, true, 'Trabajo'),
      ($1, ${at(3)} + interval '10 hours', ${at(3)} + interval '14 hours', false, 'Compra'),
      ($2, ${at(3)} + interval '14 hours', ${at(3)} + interval '20 hours', false, null),
      ($1, ${at(6)}, ${at(10)}, true, 'Viaje a la playa')`, [diego, sister])
  await db.query(
    `insert into events (kind, title, description, happened_on, km, cost, workshop, status, created_by) values
      ('averia', 'Ruido al frenar', 'Chirrido delante a la derecha, sobre todo en frío.', current_date - 6, 28310, null, null, 'pendiente', $2),
      ('revision', 'Revisión anual', 'Aceite y filtros.', current_date - 240, 20150, 214.50, 'Taller de ejemplo', 'resuelta', $1)`, [diego, sister])
  await db.query(
    `insert into car_readings (km, read_at, created_by)
     select km, now() - make_interval(days => d), $1
     from (values (18200, 300), (22400, 180), (24900, 110), (27050, 50), (28460, 2)) v (km, d)`, [diego])
}
