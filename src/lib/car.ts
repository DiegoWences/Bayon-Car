import { daysUntil, fmtDay, today } from './dates'
import { FILE_CATEGORIES, type Data } from './types'

export const fmtKm = (n: number) => `${n.toLocaleString('es-ES', { useGrouping: 'always' })} km`
export const fmtEur = (n: number) => n.toLocaleString('es-ES', { style: 'currency', currency: 'EUR', useGrouping: 'always' })

/** El cuentakilómetros solo sube: vale el dato más alto entre lecturas e historial. */
export function currentKm({ readings, events }: Pick<Data, 'readings' | 'events'>): number | null {
  const all = [...readings.map((r) => r.km), ...events.flatMap((e) => (e.km == null ? [] : [e.km]))]
  return all.length ? Math.max(...all) : null
}

/** 1 GB = 1024 MB, como lo cuentan PostgreSQL y los planes de alojamiento. */
export function fmtBytes(n: number) {
  const mb = n / 1024 ** 2
  return mb >= 1024 ? `${(mb / 1024).toLocaleString('es-ES', { maximumFractionDigits: 1 })} GB` : `${Math.ceil(mb)} MB`
}

export function storageLevel({ storage }: Pick<Data, 'storage'>): Alert['level'] | null {
  const ratio = storage.used / storage.limit
  return ratio >= 0.95 ? 'urgente' : ratio >= 0.8 ? 'aviso' : null
}

export type Alert = { id: string; text: string; level: 'aviso' | 'urgente' }
const DAYS = 30
const KM = 1500

export function alerts(data: Data, day = today()): Alert[] {
  const out: (Alert & { left: number })[] = []
  const byDate = (id: string, label: string, date: string | null) => {
    if (!date) return
    const left = daysUntil(date, day)
    if (left > DAYS) return
    const when =
      left < 0 ? `venció el ${fmtDay(date)}` : left === 0 ? 'vence hoy' : left === 1 ? 'vence mañana' : `vence en ${left} días`
    out.push({ id, text: `${label}: ${when}`, level: left <= 7 ? 'urgente' : 'aviso', left })
  }
  byDate('itv', 'ITV', data.car.itv_date)
  byDate('seguro', 'Seguro', data.car.insurance_date)
  byDate('revision', 'Revisión', data.car.next_service_date)
  for (const f of data.files) byDate(f.id, `${FILE_CATEGORIES[f.category]} (${f.name})`, f.expires_on)

  const km = currentKm(data)
  if (km != null && data.car.next_service_km != null) {
    const left = data.car.next_service_km - km
    if (left <= KM)
      out.push({
        id: 'revision-km',
        text: left > 0 ? `Revisión: faltan ${fmtKm(left)}` : left === 0 ? 'Revisión: toca ya' : `Revisión: pasada por ${fmtKm(-left)}`,
        level: left <= 0 ? 'urgente' : 'aviso',
        left: left / 50,
      })
  }
  const full = storageLevel(data)
  if (full) {
    const percent = Math.floor((data.storage.used / data.storage.limit) * 100)
    out.push({ id: 'espacio', text: `Espacio para archivos: ${percent} % usado`, level: full, left: full === 'urgente' ? 0 : 30 })
  }
  return out.sort((a, b) => a.left - b.left).map(({ left: _, ...a }) => a)
}
