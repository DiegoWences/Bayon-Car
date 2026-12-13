import { describe, expect, it } from 'vitest'
import { alerts, currentKm } from '../src/lib/car'
import { addDays, daysUntil, monthGrid } from '../src/lib/dates'
import { draftToSpan, findConflict, onDay, reservationToDraft, type Draft } from '../src/lib/reservations'
import type { Data, Reservation } from '../src/lib/types'

const draft = (from: string, to: string, hours?: [string, string]): Draft => ({
  from, to, allDay: !hours, fromTime: hours?.[0] ?? '09:00', toTime: hours?.[1] ?? '20:00',
})
const make = (d: Draft, id = 'r'): Reservation => ({ id, user_id: 'u', reason: null, all_day: d.allDay, ...draftToSpan(d) })

describe('reservas', () => {
  it('el día completo respeta el cambio de hora (23 h y 25 h)', () => {
    const hours = (d: string) => {
      const s = draftToSpan(draft(d, d))
      return (Date.parse(s.ends_at) - Date.parse(s.starts_at)) / 3_600_000
    }
    expect(hours('2027-03-28')).toBe(23)
    expect(hours('2027-10-31')).toBe(25)
    expect(hours('2027-06-01')).toBe(24)
  })
  it('editar no altera las fechas', () => {
    for (const d of [draft('2027-03-27', '2027-03-29'), draft('2027-05-01', '2027-05-02', ['22:00', '08:30'])])
      expect(reservationToDraft(make(d))).toEqual(d)
  })
  it('día completo choca con horas del mismo día, no con el siguiente', () => {
    const all = [make(draft('2027-05-01', '2027-05-01'))]
    expect(findConflict(draftToSpan(draft('2027-05-01', '2027-05-01', ['10:00', '11:00'])), all)).toBeTruthy()
    expect(findConflict(draftToSpan(draft('2027-05-02', '2027-05-02')), all)).toBeUndefined()
    expect(findConflict(draftToSpan(draft('2027-05-01', '2027-05-01')), all, 'r')).toBeUndefined()
  })
  it('una reserva de varios días aparece en cada uno', () => {
    const all = [make(draft('2027-05-01', '2027-05-03'))]
    expect(['2027-04-30', '2027-05-01', '2027-05-03', '2027-05-04'].map((d) => onDay(d, all).length)).toEqual([0, 1, 1, 0])
  })
})

describe('fechas', () => {
  it('suma días cruzando el cambio de hora', () => {
    expect(addDays('2027-03-28', 1)).toBe('2027-03-29')
    expect(addDays('2027-10-31', 1)).toBe('2027-11-01')
    expect(daysUntil('2027-04-01', '2027-03-01')).toBe(31)
  })
  it('el mes empieza en lunes y tiene semanas completas', () => {
    const g = monthGrid(2027, 4)
    expect(g[0]).toBe('2027-04-26')
    expect(g.at(-1)).toBe('2027-06-06')
  })
})

describe('avisos', () => {
  const data = {
    car: { itv_date: '2027-01-20', insurance_date: '2027-06-01', next_service_date: '2026-12-30', next_service_km: 30000 },
    files: [],
    storage: { used: 1, limit: 100 },
    events: [{ km: 29000 }, { km: null }],
    readings: [{ km: 28000 }],
  } as unknown as Data

  it('usa el dato de km más alto', () => expect(currentKm(data)).toBe(29000))
  it('avisa cuando queda poco espacio', () => {
    const at = (used: number) => alerts({ ...data, storage: { used, limit: 100 } }, '2027-01-05').find((a) => a.id === 'espacio')
    expect([at(79), at(80)?.level, at(95)?.level]).toEqual([undefined, 'aviso', 'urgente'])
  })
  it('avisa de lo vencido y lo próximo, y calla lo lejano', () => {
    const a = alerts(data, '2027-01-05')
    expect(a.map((x) => [x.id, x.level])).toEqual([
      ['revision', 'urgente'],
      ['itv', 'aviso'],
      ['revision-km', 'aviso'],
    ])
  })
})
