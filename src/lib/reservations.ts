import { addDays, fmtShort, fromDay, toDay, toTime } from './dates'
import type { Reservation } from './types'

type Span = Pick<Reservation, 'starts_at' | 'ends_at'>
export type Draft = { from: string; to: string; allDay: boolean; fromTime: string; toTime: string }

/** Día completo = de las 00:00 del primer día a las 00:00 del día siguiente al último. */
export function draftToSpan(d: Draft): Span {
  const start = d.allDay ? fromDay(d.from) : fromDay(d.from, d.fromTime)
  const end = d.allDay ? fromDay(addDays(d.to, 1)) : fromDay(d.to, d.toTime)
  return { starts_at: start.toISOString(), ends_at: end.toISOString() }
}

export function reservationToDraft(r: Reservation): Draft {
  const start = new Date(r.starts_at)
  const end = new Date(r.ends_at)
  return {
    from: toDay(start),
    to: r.all_day ? addDays(toDay(end), -1) : toDay(end),
    allDay: r.all_day,
    fromTime: r.all_day ? '09:00' : toTime(start),
    toTime: r.all_day ? '20:00' : toTime(end),
  }
}

const ms = (iso: string) => Date.parse(iso)
export const overlaps = (a: Span, b: Span) => ms(a.starts_at) < ms(b.ends_at) && ms(b.starts_at) < ms(a.ends_at)

export const findConflict = (span: Span, all: Reservation[], ignoreId?: string) =>
  all.find((r) => r.id !== ignoreId && overlaps(span, r))

export const onDay = (day: string, all: Reservation[]) => {
  const span = { starts_at: fromDay(day).toISOString(), ends_at: fromDay(addDays(day, 1)).toISOString() }
  return all.filter((r) => overlaps(span, r))
}

export const currentReservation = (all: Reservation[], now = Date.now()) =>
  all.find((r) => ms(r.starts_at) <= now && now < ms(r.ends_at))

export const upcoming = (all: Reservation[], now = Date.now()) =>
  all.filter((r) => ms(r.starts_at) > now).sort((a, b) => ms(a.starts_at) - ms(b.starts_at))

export function describeSpan(r: Reservation) {
  const d = reservationToDraft(r)
  if (d.allDay) return d.from === d.to ? `${fmtShort(d.from)}, todo el día` : `${fmtShort(d.from)} – ${fmtShort(d.to)}`
  if (d.from === d.to) return `${fmtShort(d.from)}, ${d.fromTime} – ${d.toTime}`
  return `${fmtShort(d.from)}, ${d.fromTime} – ${fmtShort(d.to)}, ${d.toTime}`
}
