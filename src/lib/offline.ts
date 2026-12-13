// Copia en el móvil para poder consultar la app y los papeles sin conexión.
// El service worker (vite.config.ts) sirve los archivos desde esta misma caché.
import type { CarFile, Data } from './types'

const DATA_KEY = 'bayoncar.datos'
const CACHE = 'papeles'
export const KEY_CATEGORIES = ['seguro', 'itv', 'compra'] as const
export const fileUrl = (id: string) => `/api/files/${id}`

/** El documento más reciente de una categoría (los archivos llegan ordenados así). */
export const latest = (files: CarFile[], category: CarFile['category']) => files.find((f) => f.category === category)

export function saveData(data: Data) {
  try {
    localStorage.setItem(DATA_KEY, JSON.stringify(data))
  } catch {
    // Sin espacio en el móvil: la app sigue funcionando con conexión.
  }
}
export function savedData(): Data | null {
  try {
    return JSON.parse(localStorage.getItem(DATA_KEY) ?? 'null')
  } catch {
    return null
  }
}

/** Descarga los papeles importantes que falten y olvida los archivos ya borrados. */
export async function syncFiles(files: CarFile[]) {
  if (!('caches' in window)) return
  const cache = await caches.open(CACHE)
  const existing = new Set(files.map((f) => fileUrl(f.id)))
  for (const req of await cache.keys()) if (!existing.has(new URL(req.url).pathname)) await cache.delete(req)
  for (const category of KEY_CATEGORIES) {
    const file = latest(files, category)
    if (file && !(await cache.match(fileUrl(file.id)))) await cache.add(fileUrl(file.id))
  }
}

export async function clearOffline() {
  localStorage.removeItem(DATA_KEY)
  if ('caches' in window) await caches.delete(CACHE)
}
