import { clearOffline, fileUrl } from './offline'
import type { CarFile, Data, Reservation, Tables } from './types'

const USER_KEY = 'bayoncar.usuario'
export const OVERLAP = 'Esas fechas ya están reservadas'

let onUser: (id: string | null) => void = () => {}

// Aquí solo se recuerda quién es para pintar la app; la sesión real es una cookie que el
// código no puede leer, y es el servidor quien la comprueba en cada petición.
function setUser(id: string | null) {
  if (id) localStorage.setItem(USER_KEY, id)
  else {
    localStorage.removeItem(USER_KEY)
    void clearOffline() // al salir no queda nada guardado en el móvil
  }
  onUser(id)
}

async function request<T>(method: string, path: string, body?: unknown): Promise<T> {
  const form = body instanceof FormData
  const res = await fetch(`/api${path}`, {
    method,
    headers: body && !form ? { 'Content-Type': 'application/json' } : undefined,
    body: form ? body : body ? JSON.stringify(body) : undefined,
  }).catch(() => {
    throw new Error('Sin conexión. Inténtalo otra vez')
  })
  const json = await res.json().catch(() => null)
  if (res.ok && json) return json as T
  if (res.status === 401) setUser(null)
  throw new Error(json?.error ?? 'El servidor no responde. Inténtalo otra vez')
}

export type FileMeta = Pick<CarFile, 'category' | 'expires_on' | 'event_id'>

export type NewAccount = { name: string; email: string; password: string }
export type Status = { test: boolean; setup: boolean; ready: boolean }

const enter = async (path: string, body: object) => setUser((await request<{ id: string }>('POST', path, body)).id)

export const backend = {
  onSession(cb: (userId: string | null) => void) {
    onUser = cb
    cb(localStorage.getItem(USER_KEY))
    return () => {
      onUser = () => {}
    }
  },
  status: () => request<Status>('GET', '/status'),
  signIn: (email: string, password: string) => enter('/login', { email, password }),
  testLogin: (color: 'azul' | 'naranja') => enter('/test-login', { color }),
  setup: (account: NewAccount & { code: string }) => enter('/setup', account),
  createAccount: (account: NewAccount) => request<object>('POST', '/accounts', account),
  changePassword: (current: string, next: string) => request<object>('POST', '/password', { current, next }),
  async signOut() {
    await request('POST', '/logout')
    setUser(null)
  },
  load: () => request<Data>('GET', '/data'),
  insert: <T extends keyof Tables>(table: T, row: Partial<Tables[T]>) => request<{ id: string }>('POST', `/${table}`, row),
  update: <T extends keyof Tables>(table: T, id: Tables[T]['id'], row: Partial<Tables[T]>) =>
    request<object>('PATCH', `/${table}/${id}`, row),
  remove: (table: 'events' | 'files' | 'reservations' | 'car_readings', id: string) => request<object>('DELETE', `/${table}/${id}`),
  reserveMany: (body: { spans: Pick<Reservation, 'starts_at' | 'ends_at'>[]; all_day: boolean; reason: string | null }) =>
    request<object>('POST', '/reservations/bulk', body),
  async upload(file: File, meta: FileMeta) {
    const form = new FormData()
    form.set('file', file)
    for (const [k, v] of Object.entries(meta)) if (v) form.set(k, v)
    await request('POST', '/files', form)
  },
  fileUrl: (file: CarFile, download = false) => fileUrl(file.id) + (download ? '?download=1' : ''),
}
