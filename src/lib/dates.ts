// Las fechas sin hora son 'AAAA-MM-DD' en hora local; los instantes son ISO en UTC.
const pad = (n: number) => String(n).padStart(2, '0')

export const toDay = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
export const toTime = (d: Date) => `${pad(d.getHours())}:${pad(d.getMinutes())}`
export const fromDay = (day: string, time = '00:00') => new Date(`${day}T${time}:00`)
export const today = () => toDay(new Date())

/** Suma días de calendario (no bloques de 24 h), así no falla con el cambio de hora. */
export function addDays(day: string, n: number) {
  const d = fromDay(day)
  d.setDate(d.getDate() + n)
  return toDay(d)
}

export function daysUntil(day: string, from = today()) {
  const utc = (s: string) => Date.parse(`${s}T00:00:00Z`)
  return Math.round((utc(day) - utc(from)) / 86_400_000)
}

/** Semanas de lunes a domingo que cubren el mes. */
export function monthGrid(year: number, month: number) {
  const first = new Date(year, month, 1)
  const start = addDays(toDay(first), -((first.getDay() + 6) % 7))
  const last = toDay(new Date(year, month + 1, 0))
  const days: string[] = []
  for (let d = start; d <= last || days.length % 7 !== 0; d = addDays(d, 1)) days.push(d)
  return days
}

const fmt = (o: Intl.DateTimeFormatOptions) => {
  const f = new Intl.DateTimeFormat('es-ES', o)
  return (d: Date | string) => f.format(typeof d === 'string' ? fromDay(d) : d)
}
export const fmtDay = fmt({ day: 'numeric', month: 'short', year: 'numeric' })
export const fmtShort = fmt({ weekday: 'short', day: 'numeric', month: 'short' })
export const fmtLong = fmt({ weekday: 'long', day: 'numeric', month: 'long' })
export const fmtMonth = fmt({ month: 'long', year: 'numeric' })
export const fmtWeekday = fmt({ weekday: 'short' })
