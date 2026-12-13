import { Hono, type Context } from 'hono'
import { bodyLimit } from 'hono/body-limit'
import { deleteCookie, getCookie, setCookie } from 'hono/cookie'
import { HTTPException } from 'hono/http-exception'
import { secureHeaders } from 'hono/secure-headers'
import pg from 'pg'
import { changePassword, createAccount, hasUsers, parseAccount, validPassword } from './accounts.ts'
import { attempt, attemptPassed, checkLogin, createSession, logout, MIN_PASSWORD, sameText, SESSION_DAYS, sessionUser } from './auth.ts'

type Env = { Variables: { user: string } }
const COOKIE = 'bayoncar'
const MAX_FILE = 20 * 1024 * 1024

// Columnas que la app puede escribir. `owner` es la columna que se rellena con quien ha entrado;
// con `ownOnly`, además, solo esa persona puede cambiar o borrar la fila.
type Rule = { columns: string[]; owner?: string; ownOnly?: boolean; insert?: boolean; update?: boolean; remove?: boolean; where?: string }
const TABLES: Record<string, Rule> = {
  car: { columns: ['plate', 'vin', 'itv_date', 'insurance_date', 'next_service_date', 'next_service_km', 'notes'], update: true },
  events: {
    columns: ['kind', 'title', 'description', 'happened_on', 'km', 'cost', 'workshop', 'status'],
    owner: 'created_by', insert: true, update: true, remove: true,
  },
  reservations: {
    columns: ['starts_at', 'ends_at', 'all_day', 'reason'],
    owner: 'user_id', ownOnly: true, insert: true, update: true, remove: true,
  },
  car_readings: { columns: ['km'], owner: 'created_by', insert: true, remove: true, where: `source = 'manual'` },
  files: { columns: ['category', 'expires_on'], owner: 'created_by', update: true, remove: true },
}

const bad = (message: string, status: 400 | 403 | 404 | 409 | 413 | 429 = 400) => new HTTPException(status, { message })

function rule(table: string, action: 'insert' | 'update' | 'remove') {
  const r = Object.hasOwn(TABLES, table) ? TABLES[table] : undefined
  if (!r?.[action]) throw bad('Operación no permitida', 404)
  return r
}

async function readRow(c: Context, r: Rule) {
  const body: unknown = await c.req.json().catch(() => null)
  if (!body || typeof body !== 'object') throw bad('Datos no válidos')
  const entries = Object.entries(body)
  if (!entries.length || entries.some(([k]) => !r.columns.includes(k))) throw bad('Datos no válidos')
  return { columns: entries.map(([k]) => k), values: entries.map(([, v]) => v) }
}

/** `test`: modo prueba, entra cualquiera con un botón. `setupCode`: permite crear la primera cuenta. */
export type Options = { test?: boolean; setupCode?: string; storageLimit?: number }

export function createApp(db: pg.Pool, options: Options = {}) {
  const app = new Hono<Env>()

  app.use(secureHeaders({ xFrameOptions: 'DENY', strictTransportSecurity: false }))
  app.use(async (c, next) => {
    await next()
    c.header('X-Robots-Tag', 'noindex, nofollow')
  })

  app.onError((e, c) => {
    if (e instanceof HTTPException) return c.json({ error: e.message || 'Petición no válida' }, e.status)
    if (e instanceof pg.DatabaseError) {
      if (e.code === '23P01') return c.json({ error: 'Esas fechas ya están reservadas' }, 409)
      if (e.code === '23505' && e.table === 'users')
        return c.json({ error: e.constraint === 'users_email_key' ? 'Ese correo ya tiene cuenta' : 'Ya existen las dos cuentas' }, 409)
      if (/^2[23]/.test(e.code ?? '')) return c.json({ error: 'Datos no válidos' }, 400)
    }
    console.error(e)
    return c.json({ error: 'Fallo del servidor. Inténtalo otra vez' }, 500)
  })

  const api = new Hono<Env>()

  api.use(async (c, next) => {
    c.header('Cache-Control', 'no-store')
    const origin = c.req.header('origin')
    if (c.req.method !== 'GET' && origin && URL.parse(origin)?.host !== c.req.header('host')) throw bad('Origen no permitido', 403)
    await next()
  })
  api.use(bodyLimit({ maxSize: MAX_FILE + 64 * 1024, onError: () => { throw bad('El archivo pesa más de 20 MB', 413) } }))

  const readBody = async (c: Context) => (await c.req.json().catch(() => null)) as Record<string, unknown> | null
  const limit = (key: string) => { if (!attempt(key)) throw bad('Demasiados intentos. Espera 15 minutos', 429) }
  const enter = async (c: Context, user: string) => {
    setCookie(c, COOKIE, await createSession(db, user), {
      httpOnly: true,
      sameSite: 'Strict',
      secure: c.req.header('x-forwarded-proto') === 'https',
      path: '/',
      maxAge: SESSION_DAYS * 86_400,
    })
    return c.json({ id: user })
  }

  // Qué pantalla de entrada toca enseñar.
  api.get('/status', async (c) => c.json({ test: !!options.test, setup: !(await hasUsers(db)), ready: !!options.setupCode }))

  api.post('/login', async (c) => {
    const body = await readBody(c)
    if (typeof body?.email !== 'string' || typeof body.password !== 'string') throw bad('Datos no válidos')
    const email = body.email.trim().toLowerCase()
    limit(email)
    const user = await checkLogin(db, email, body.password)
    if (!user) throw bad('Correo o contraseña incorrectos')
    attemptPassed(email)
    return enter(c, user)
  })

  // Primera cuenta: solo con la base vacía y sabiendo el código inicial, para que en
  // internet no pueda adelantarse un desconocido.
  api.post('/setup', async (c) => {
    if (await hasUsers(db)) throw bad('La app ya está configurada', 409)
    if (!options.setupCode) throw bad('Falta configurar CODIGO_INICIAL en el servidor')
    const body = await readBody(c)
    limit('codigo inicial')
    if (typeof body?.code !== 'string' || !sameText(body.code.trim(), options.setupCode)) throw bad('El código inicial no es correcto')
    attemptPassed('codigo inicial')
    const account = parseAccount(body)
    if (typeof account === 'string') throw bad(account)
    return enter(c, await createAccount(db, account, 'azul'))
  })

  if (options.test)
    api.post('/test-login', async (c) => {
      const { rows } = await db.query('select id from users where color = $1', [(await readBody(c))?.color])
      if (!rows[0]) throw bad('No existe', 404)
      return enter(c, rows[0].id)
    })

  // A partir de aquí hace falta haber entrado.
  api.use(async (c, next) => {
    const user = await sessionUser(db, getCookie(c, COOKIE))
    if (!user) throw new HTTPException(401, { message: 'Vuelve a entrar' })
    c.set('user', user)
    await next()
  })

  api.post('/logout', async (c) => {
    await logout(db, getCookie(c, COOKIE)!)
    deleteCookie(c, COOKIE, { path: '/' })
    return c.json({})
  })

  // Quien ya está dentro crea la cuenta de la otra persona.
  api.post('/accounts', async (c) => {
    const account = parseAccount(await readBody(c))
    if (typeof account === 'string') throw bad(account)
    return c.json({ id: await createAccount(db, account, 'naranja') }, 201)
  })

  api.post('/password', async (c) => {
    const body = await readBody(c)
    const user = c.get('user')
    if (typeof body?.current !== 'string') throw bad('Datos no válidos')
    if (!validPassword(body.next)) throw bad(`La contraseña necesita al menos ${MIN_PASSWORD} caracteres`)
    limit(user)
    if (!(await changePassword(db, user, body.current, body.next))) throw bad('La contraseña actual no es correcta')
    attemptPassed(user)
    return enter(c, user) // se cierran las demás sesiones y esta sigue
  })

  api.get('/data', async (c) => {
    const [profiles, car, events, files, reservations, readings, size] = await Promise.all([
      db.query('select id, name, color from users order by name'),
      db.query('select * from car'),
      db.query('select * from events order by happened_on desc, created_at desc'),
      db.query('select * from files order by created_at desc'),
      db.query(`select * from reservations where ends_at > now() - interval '400 days' order by starts_at`),
      db.query('select id, read_at, km, source from car_readings order by read_at desc limit 1000'),
      db.query('select pg_database_size(current_database())::float8 as used'),
    ])
    return c.json({
      test: !!options.test,
      storage: { used: size.rows[0].used, limit: options.storageLimit ?? 1024 ** 3 },
      profiles: profiles.rows, car: car.rows[0], events: events.rows,
      files: files.rows, reservations: reservations.rows, readings: readings.rows,
    })
  })

  api.post('/files', async (c) => {
    const form = await c.req.parseBody()
    const { file } = form
    if (!(file instanceof File)) throw bad('Falta el archivo')
    if (file.size > MAX_FILE) throw bad('El archivo pesa más de 20 MB', 413)
    const data = Buffer.from(await file.arrayBuffer())
    // Se mira el contenido, no lo que diga el nombre.
    const mime = data.subarray(0, 3).equals(Buffer.from([0xff, 0xd8, 0xff])) ? 'image/jpeg'
      : data.subarray(0, 1024).includes('%PDF-') ? 'application/pdf' : null
    if (!mime) throw bad('Solo se admiten fotos y PDF')
    const { rows } = await db.query(
      `with f as (
         insert into files (name, mime, size, category, expires_on, event_id, created_by)
         values ($1, $2, $3, $4, $5, $6, $7) returning id
       ), d as (insert into file_data select id, $8 from f)
       select id from f`,
      [file.name.slice(0, 200) || 'archivo', mime, data.length, form.category, form.expires_on || null, form.event_id || null, c.get('user'), data],
    )
    return c.json(rows[0], 201)
  })

  api.get('/files/:id', async (c) => {
    const { rows } = await db.query<{ name: string; mime: string; data: Buffer }>(
      'select name, mime, data from files join file_data on file_id = id where id = $1', [c.req.param('id')],
    )
    if (!rows[0]) throw bad('No existe', 404)
    const { name, mime, data } = rows[0]
    const mode = c.req.query('download') ? 'attachment' : 'inline'
    const encoded = encodeURIComponent(name).replace(/['()*]/g, (ch) => `%${ch.charCodeAt(0).toString(16)}`)
    c.header('Content-Type', mime)
    c.header('Content-Disposition', `${mode}; filename*=UTF-8''${encoded}`)
    return c.body(new Uint8Array(data))
  })

  // Varios días de una vez: o entran todos o ninguno.
  api.post('/reservations/bulk', async (c) => {
    const body = await readBody(c)
    const spans = body?.spans as { starts_at: unknown; ends_at: unknown }[] | undefined
    if (!Array.isArray(spans) || !spans.length || spans.length > 100) throw bad('Datos no válidos')
    if (spans.some((s) => typeof s?.starts_at !== 'string' || typeof s.ends_at !== 'string')) throw bad('Datos no válidos')
    const { rowCount } = await db.query(
      `insert into reservations (user_id, starts_at, ends_at, all_day, reason)
       select $1, s, e, $4, $5 from unnest($2::timestamptz[], $3::timestamptz[]) as t (s, e)`,
      [c.get('user'), spans.map((s) => s.starts_at), spans.map((s) => s.ends_at), body?.all_day !== false, body?.reason ?? null],
    )
    return c.json({ count: rowCount }, 201)
  })

  api.post('/:table', async (c) => {
    const table = c.req.param('table')
    const r = rule(table, 'insert')
    const { columns, values } = await readRow(c, r)
    columns.push(r.owner!)
    values.push(c.get('user'))
    const { rows } = await db.query(
      `insert into ${table} (${columns.join(', ')}) values (${values.map((_, i) => `$${i + 1}`).join(', ')}) returning id`, values,
    )
    return c.json(rows[0], 201)
  })

  /** Condición común de cambiar y borrar: la fila, si se puede tocar y, si procede, si es tuya. */
  const target = (c: Context<Env>, r: Rule, values: unknown[]) => {
    values.push(c.req.param('id'))
    let sql = `id = $${values.length}`
    if (r.where) sql += ` and ${r.where}`
    if (r.ownOnly) {
      values.push(c.get('user'))
      sql += ` and ${r.owner} = $${values.length}`
    }
    return sql
  }

  api.patch('/:table/:id', async (c) => {
    const table = c.req.param('table')
    const r = rule(table, 'update')
    const { columns, values } = await readRow(c, r)
    const set = columns.map((k, i) => `${k} = $${i + 1}`).join(', ')
    const { rowCount } = await db.query(`update ${table} set ${set} where ${target(c, r, values)}`, values)
    if (!rowCount) throw bad('No se ha guardado: ya no existe o no es tuyo', 404)
    return c.json({})
  })

  api.delete('/:table/:id', async (c) => {
    const table = c.req.param('table')
    const r = rule(table, 'remove')
    const values: unknown[] = []
    const { rowCount } = await db.query(`delete from ${table} where ${target(c, r, values)}`, values)
    if (!rowCount) throw bad('No se ha borrado: ya no existe o no es tuyo', 404)
    return c.json({})
  })

  api.all('*', () => { throw bad('No existe', 404) })
  app.route('/api', api)
  return app
}
