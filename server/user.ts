// Crea una cuenta o cambia su contraseña: docker compose exec app node server/user.ts correo Nombre azul|naranja
import { createInterface } from 'node:readline/promises'
import { Writable } from 'node:stream'
import { hashPassword, MIN_PASSWORD } from './auth.ts'
import { connect, migrate } from './db.ts'

const [email, name, color] = process.argv.slice(2)
if (!email?.includes('@') || !name || !['azul', 'naranja'].includes(color)) {
  console.error('Uso: docker compose exec app node server/user.ts correo Nombre azul|naranja')
  process.exit(1)
}

process.stdout.write(`Contraseña para ${email} (mínimo ${MIN_PASSWORD} caracteres, no se verá al escribir): `)
const silent = new Writable({ write: (_chunk, _enc, done) => done() })
const rl = createInterface({ input: process.stdin, output: silent, terminal: process.stdin.isTTY })
const password = await rl.question('')
rl.close()
console.log()
if (password.length < MIN_PASSWORD) {
  console.error('Demasiado corta. No se ha cambiado nada.')
  process.exit(1)
}

const db = connect()
await migrate(db)
try {
  const { rows } = await db.query(
    `insert into users (email, name, color, password_hash) values ($1, $2, $3, $4)
     on conflict (email) do update set name = excluded.name, color = excluded.color, password_hash = excluded.password_hash
     returning id`,
    [email.toLowerCase(), name, color, await hashPassword(password)],
  )
  await db.query('delete from sessions where user_id = $1', [rows[0].id]) // cierra sesiones abiertas
  console.log(`Listo: ${name} ya puede entrar.`)
} catch (e) {
  if ((e as { code?: string }).code !== '23505') throw e
  console.error(`El color ${color} ya lo usa la otra cuenta.`)
  process.exitCode = 1
} finally {
  await db.end()
}
