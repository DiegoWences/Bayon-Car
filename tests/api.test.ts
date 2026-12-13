// Necesita PostgreSQL en marcha (docker compose up -d db). Usa su propia base de datos, bayoncar_test.
import pg from 'pg'
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { createApp } from '../server/app.ts'
import { hashPassword } from '../server/auth.ts'
import { connect, ensureDatabase, migrate } from '../server/db.ts'

const PASSWORD = 'una-clave-larga'
const ids: Record<string, string> = {}
const cookies: Record<string, string> = {}
let db: pg.Pool
let app: ReturnType<typeof createApp>

async function call(who: string | null, method: string, path: string, body?: unknown, headers: Record<string, string> = {}) {
  const form = body instanceof FormData
  const res = await app.request(`http://coche.test/api${path}`, {
    method,
    headers: { host: 'coche.test', ...(who ? { cookie: cookies[who] } : {}), ...(body && !form ? { 'content-type': 'application/json' } : {}), ...headers },
    body: form ? body : body ? JSON.stringify(body) : undefined,
  })
  return { status: res.status, headers: res.headers, json: res.headers.get('content-type')?.includes('json') ? await res.json() : null }
}
const login = (email: string, password = PASSWORD) => call(null, 'POST', '/login', { email, password })
const reserve = (who: string, from: string, to: string) => call(who, 'POST', '/reservations', { starts_at: from, ends_at: to })
const upload = (who: string | null, bytes: BlobPart, name: string, extra: Record<string, string> = {}) => {
  const form = new FormData()
  form.set('file', new File([bytes], name))
  for (const [k, v] of Object.entries({ category: 'seguro', ...extra })) form.set(k, v)
  return call(who, 'POST', '/files', form)
}

beforeAll(async () => {
  db = connect(await ensureDatabase('bayoncar_test', { fresh: true }))
  await migrate(db)
  await migrate(db) // repetirla no debe hacer nada
  app = createApp(db)
  const hash = await hashPassword(PASSWORD)
  for (const [name, color] of [['diego', 'azul'], ['hermana', 'naranja']]) {
    const { rows } = await db.query('insert into users (email, name, color, password_hash) values ($1, $2, $3, $4) returning id', [`${name}@x.es`, name, color, hash])
    ids[name] = rows[0].id
    cookies[name] = (await login(`${name}@x.es`)).headers.get('set-cookie')!.split(';')[0]
  }
}, 60_000)
afterAll(() => db?.end())
beforeEach(() => db.query('truncate events, files, file_data, reservations, car_readings'))

describe('acceso', () => {
  it('sin entrar no se lee ni se escribe nada', async () => {
    for (const [m, p] of [['GET', '/data'], ['GET', `/files/${ids.diego}`], ['POST', '/events'], ['POST', '/files'], ['PATCH', '/car/1'], ['DELETE', `/events/${ids.diego}`], ['POST', '/logout']])
      expect((await call(null, m, p, m === 'GET' ? undefined : {})).status, `${m} ${p}`).toBe(401)
    expect((await call(null, 'GET', '/data', undefined, { cookie: 'bayoncar=inventado' })).status).toBe(401)
  })
  it('la cookie no es accesible desde el navegador y solo viaja cifrada si hay HTTPS', async () => {
    const http = (await login('DIEGO@x.es ')).headers.get('set-cookie')!
    expect(http).toMatch(/HttpOnly/)
    expect(http).toMatch(/SameSite=Strict/)
    expect(http).not.toMatch(/Secure/)
    const https = await call(null, 'POST', '/login', { email: 'diego@x.es', password: PASSWORD }, { 'x-forwarded-proto': 'https' })
    expect(https.headers.get('set-cookie')).toMatch(/Secure/)
  })
  it('bloquea tras 10 intentos, aunque el siguiente sea correcto', async () => {
    const tries = await Promise.all(Array.from({ length: 12 }, () => login('hermana@x.es', 'mala')))
    expect(tries.filter((t) => t.status === 400)).toHaveLength(10)
    expect((await login('hermana@x.es')).status).toBe(429)
  })
  it('salir invalida la sesión en el servidor', async () => {
    const cookie = (await login('diego@x.es')).headers.get('set-cookie')!.split(';')[0]
    expect((await call(null, 'POST', '/logout', {}, { cookie })).status).toBe(200)
    expect((await call(null, 'GET', '/data', undefined, { cookie })).status).toBe(401)
  })
  it('nunca envía contraseñas y rechaza peticiones desde otras webs', async () => {
    const { json } = await call('diego', 'GET', '/data')
    expect(json.profiles).toHaveLength(2)
    expect(JSON.stringify(json)).not.toMatch(/password|@x\.es/)
    expect((await call('diego', 'PATCH', '/car/1', { plate: 'X' }, { origin: 'https://malo.test' })).status).toBe(403)
    expect((await call('diego', 'PATCH', '/car/1', { plate: 'X' }, { origin: 'http://coche.test' })).status).toBe(200)
  })
  it('solo acepta tablas y columnas permitidas', async () => {
    for (const t of ['users', 'sessions', 'constructor', 'car']) expect((await call('diego', 'POST', `/${t}`, { id: 1 })).status).toBe(404)
    expect((await call('diego', 'POST', '/car_readings', { km: 1, source: 'bluelink' })).status).toBe(400)
    expect((await call('diego', 'PATCH', '/car/1', { 'plate = plate; drop table car; --': 1 })).status).toBe(400)
    expect((await call('diego', 'POST', '/reservations', { starts_at: '2027-01-01', ends_at: '2027-01-02', user_id: ids.hermana })).status).toBe(400)
  })
})

describe('cuentas desde la app', () => {
  const other = { name: 'Ana', email: 'Ana@x.es', password: 'clave-de-ana-1' }
  const at = (path: string, body: unknown, options = {}) => createApp(db, options).request(`http://coche.test/api${path}`, {
    method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body),
  })
  // Cada prueba parte de una base sin nadie y al final deja las cuentas como estaban.
  const withoutUsers = async (run: () => Promise<void>) => {
    const users = (await db.query('select * from users')).rows
    const sessions = (await db.query('select * from sessions')).rows
    await db.query('truncate users cascade')
    try {
      await run()
    } finally {
      await db.query('truncate users cascade')
      for (const u of users) await db.query('insert into users (id, email, name, color, password_hash) values ($1, $2, $3, $4, $5)', [u.id, u.email, u.name, u.color, u.password_hash])
      for (const s of sessions) await db.query('insert into sessions values ($1, $2, $3)', [s.token_hash, s.user_id, s.expires_at])
    }
  }

  it('la primera pide el código inicial, y solo puede crearse una vez', () => withoutUsers(async () => {
    const options = { setupCode: 'abc123' }
    expect(await (await createApp(db, options).request('/api/status')).json()).toEqual({ test: false, setup: true, ready: true })
    expect((await at('/setup', { ...other, code: 'abc123' })).status).toBe(400) // servidor sin código configurado
    expect((await at('/setup', { ...other, code: '' }, options)).status).toBe(400)
    expect((await at('/setup', { ...other, code: 'otro' }, options)).status).toBe(400)
    expect((await at('/setup', { ...other, code: 'abc123', password: 'corta' }, options)).status).toBe(400)
    const both = await Promise.all([1, 2].map((i) => at('/setup', { ...other, email: `a${i}@x.es`, code: 'abc123' }, options)))
    expect(both.map((r) => r.status).sort()).toEqual([200, 409])
    expect((await at('/setup', { ...other, code: 'abc123' }, options)).status).toBe(409)
  }))
  it('quien está dentro crea la otra, que entra y cambia su contraseña; no cabe una tercera', () => withoutUsers(async () => {
    const first = await at('/setup', { name: 'Uno', email: 'uno@x.es', password: PASSWORD, code: 'c' }, { setupCode: 'c' })
    const cookie = first.headers.get('set-cookie')!.split(';')[0]
    expect((await call(null, 'POST', '/accounts', other)).status).toBe(401)
    expect((await call(null, 'POST', '/accounts', { ...other, email: 'uno@x.es' }, { cookie })).json.error).toBe('Ese correo ya tiene cuenta')
    expect((await call(null, 'POST', '/accounts', other, { cookie })).status).toBe(201)
    expect((await call(null, 'POST', '/accounts', { ...other, email: 'tres@x.es' }, { cookie })).status).toBe(409)

    const ana = (await login('ana@x.es', other.password)).headers.get('set-cookie')!.split(';')[0]
    expect((await call(null, 'POST', '/password', { current: 'mala', next: 'clave-nueva-22' }, { cookie: ana })).status).toBe(400)
    expect((await call(null, 'POST', '/password', { current: other.password, next: 'clave-nueva-22' }, { cookie: ana })).status).toBe(200)
    expect((await call(null, 'GET', '/data', undefined, { cookie: ana })).status).toBe(401)
    expect((await login('ana@x.es', other.password)).status).toBe(400)
    expect((await login('ana@x.es', 'clave-nueva-22')).status).toBe(200)
  }))
  it('entrar con un botón solo existe en modo prueba', async () => {
    expect((await at('/test-login', { color: 'azul' })).status).toBe(401)
    expect((await at('/test-login', { color: 'azul' }, { test: true })).status).toBe(200)
  })
})

describe('reservas', () => {
  it('rechaza solapes y permite empezar justo cuando acaba la otra', async () => {
    expect((await reserve('diego', '2027-01-10T10:00Z', '2027-01-10T14:00Z')).status).toBe(201)
    const clash = await reserve('hermana', '2027-01-10T13:59Z', '2027-01-10T18:00Z')
    expect([clash.status, clash.json.error]).toEqual([409, 'Esas fechas ya están reservadas'])
    expect((await reserve('hermana', '2027-01-10T14:00Z', '2027-01-10T18:00Z')).status).toBe(201)
    expect((await reserve('diego', '2027-01-12T14:00Z', '2027-01-12T10:00Z')).status).toBe(400)
  })
  it('si los dos reservan a la vez, solo entra una', async () => {
    const r = await Promise.all([1, 2, 3, 4].map((i) => reserve(i % 2 ? 'diego' : 'hermana', '2027-01-10T10:00Z', '2027-01-10T14:00Z')))
    expect(r.filter((x) => x.status === 201)).toHaveLength(1)
  })
  it('varios días sueltos: entran todos o ninguno', async () => {
    const day = (d: string) => ({ starts_at: `2027-02-${d}T00:00+01:00`, ends_at: `2027-02-${d}T23:00+01:00` })
    const bulk = (who: string, ...d: string[]) => call(who, 'POST', '/reservations/bulk', { spans: d.map(day), all_day: true, reason: 'Trabajo' })
    expect((await bulk('diego', '01', '03', '10')).json).toEqual({ count: 3 })
    expect((await bulk('hermana', '02', '03', '04')).status).toBe(409)
    const { reservations } = (await call('hermana', 'GET', '/data')).json
    expect(reservations).toHaveLength(3)
    expect(reservations.every((r: { user_id: string; reason: string }) => r.user_id === ids.diego && r.reason === 'Trabajo')).toBe(true)
    for (const body of [{}, { spans: [] }, { spans: [null] }, { spans: Array(101).fill(day('20')) }])
      expect((await call('diego', 'POST', '/reservations/bulk', body)).status).toBe(400)
    expect((await call(null, 'POST', '/reservations/bulk', { spans: [day('20')] })).status).toBe(401)
  })
  it('los dos la ven, pero solo su dueño la cambia o borra', async () => {
    const { id } = (await reserve('diego', '2027-01-10T10:00Z', '2027-01-10T14:00Z')).json
    expect((await call('hermana', 'GET', '/data')).json.reservations[0].user_id).toBe(ids.diego)
    expect((await call('hermana', 'PATCH', `/reservations/${id}`, { reason: 'x' })).status).toBe(404)
    expect((await call('hermana', 'DELETE', `/reservations/${id}`)).status).toBe(404)
    expect((await call('diego', 'PATCH', `/reservations/${id}`, { reason: 'x' })).status).toBe(200)
    expect((await call('diego', 'DELETE', `/reservations/${id}`)).status).toBe(200)
  })
})

describe('historial, km y archivos', () => {
  it('se comparte entre los dos y conserva fechas y costes', async () => {
    const { id } = (await call('diego', 'POST', '/events', { kind: 'averia', title: 'Ruido', happened_on: '2027-03-28', cost: 12.9 })).json
    expect((await call('hermana', 'PATCH', `/events/${id}`, { status: 'resuelta' })).status).toBe(200)
    await call('hermana', 'POST', '/car_readings', { km: 12000 })
    const { events, readings } = (await call('diego', 'GET', '/data')).json
    expect(events[0]).toMatchObject({ happened_on: '2027-03-28', cost: 12.9, status: 'resuelta', created_by: ids.diego })
    expect(readings[0]).toMatchObject({ km: 12000, source: 'manual' })
    expect((await call('diego', 'DELETE', `/car_readings/${readings[0].id}`)).status).toBe(200)
  })
  it('guarda un PDF y lo devuelve idéntico, con su nombre', async () => {
    const pdf = '%PDF-1.4\nhola\n%%EOF'
    const { id } = (await upload('diego', pdf, 'Póliza (2027).pdf')).json
    const res = await app.request(`http://coche.test/api/files/${id}?download=1`, { headers: { cookie: cookies.hermana } })
    expect(await res.text()).toBe(pdf)
    expect(res.headers.get('content-type')).toBe('application/pdf')
    expect(res.headers.get('content-disposition')).toBe(`attachment; filename*=UTF-8''P%C3%B3liza%20%282027%29.pdf`)
  })
  it('rechaza lo que no es foto ni PDF y lo que pesa demasiado', async () => {
    expect((await upload('diego', '<script>alert(1)</script>', 'foto.jpg')).status).toBe(400)
    expect((await upload('diego', new Uint8Array(21 * 1024 * 1024), 'x.pdf')).status).toBe(413)
    expect((await call('diego', 'GET', '/data')).json.files).toHaveLength(0)
  })
  it('admite «compra», ya no «permiso», e informa del espacio usado', async () => {
    expect((await upload('diego', '%PDF-1.4', 'a.pdf', { category: 'compra' })).status).toBe(201)
    expect((await upload('diego', '%PDF-1.4', 'a.pdf', { category: 'permiso' })).status).toBe(400)
    const { storage } = (await call('diego', 'GET', '/data')).json
    expect(storage.used).toBeGreaterThan(1_000_000)
    expect(storage.limit).toBe(1024 ** 3)
  })
  it('borrar una avería borra también sus fotos', async () => {
    const { id } = (await call('diego', 'POST', '/events', { kind: 'averia', title: 'Golpe', happened_on: '2027-01-01' })).json
    await upload('diego', '%PDF-1.4', 'factura.pdf', { event_id: id })
    await call('hermana', 'DELETE', `/events/${id}`)
    expect((await db.query('select * from file_data')).rows).toHaveLength(0)
  })
})
