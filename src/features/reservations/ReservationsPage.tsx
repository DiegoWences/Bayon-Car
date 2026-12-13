import { useState } from 'react'
import { useApp } from '../../lib/context'
import { fmtLong, fmtMonth, fmtWeekday, monthGrid, today } from '../../lib/dates'
import { describeSpan, onDay } from '../../lib/reservations'
import type { Reservation } from '../../lib/types'
import { Icon } from '../../ui/Icon'
import { Person } from '../../ui/Sheet'
import { BulkForm } from './BulkForm'
import { DayBars } from './DayBars'
import { ReservationForm } from './ReservationForm'

export function ReservationsPage() {
  const { data, me } = useApp()
  const now = today()
  const [month, setMonth] = useState(() => new Date(Number(now.slice(0, 4)), Number(now.slice(5, 7)) - 1, 1))
  const [day, setDay] = useState(now)
  const [form, setForm] = useState<{ reservation?: Reservation } | null>(null)
  const [picked, setPicked] = useState<string[] | null>(null) // días marcados; null = modo normal
  const [bulk, setBulk] = useState(false)
  const toggle = (d: string) => setPicked((p) => p && (p.includes(d) ? p.filter((x) => x !== d) : [...p, d].sort()))
  const person = (id: string) => data.profiles.find((p) => p.id === id)!

  const grid = monthGrid(month.getFullYear(), month.getMonth())
  const move = (n: number) => setMonth(new Date(month.getFullYear(), month.getMonth() + n, 1))
  const selected = onDay(day, data.reservations)

  return (
    <>
      <header className="page-head">
        <h1>Reservas</h1>
        <span className="legend">{data.profiles.map((p) => <Person key={p.id} {...p} />)}</span>
      </header>

      <section className="card">
        <div className="month">
          <button className="btn-icon" aria-label="Mes anterior" onClick={() => move(-1)}><Icon name="left" /></button>
          <h2 aria-live="polite">{fmtMonth(month)}</h2>
          <button className="btn-icon" aria-label="Mes siguiente" onClick={() => move(1)}><Icon name="right" /></button>
        </div>
        <div className={picked ? 'calendar multi' : 'calendar'}>
          {grid.slice(0, 7).map((d) => <span key={d} className="weekday" aria-hidden="true">{fmtWeekday(d)}</span>)}
          {grid.map((d) => {
            const list = onDay(d, data.reservations)
            const who = [...new Set(list.map((r) => person(r.user_id).name))].join(' y ')
            return (
              <button
                key={d}
                className={Number(d.slice(5, 7)) - 1 === month.getMonth() ? undefined : 'outside'}
                aria-label={`${fmtLong(d)}: ${who || 'libre'}`}
                aria-pressed={picked ? picked.includes(d) : d === day}
                disabled={!!picked && d < now}
                aria-current={d === now ? 'date' : undefined}
                onClick={() => (picked ? toggle(d) : setDay(d))}
              >
                {Number(d.slice(8))}
                <DayBars day={d} reservations={list} />
              </button>
            )
          })}
        </div>
      </section>

      {picked ? (
        <section>
          <h2>{picked.length ? `${picked.length} ${picked.length === 1 ? 'día elegido' : 'días elegidos'}` : 'Toca los días que quieras'}</h2>
          <p className="empty">No hace falta que sean seguidos. Toca otra vez un día para quitarlo.</p>
          <div className="links">
            <button className="btn-quiet" onClick={() => setPicked(null)}>Cancelar</button>
            <button className="btn" disabled={!picked.length} onClick={() => setBulk(true)}>Continuar</button>
          </div>
        </section>
      ) : (
      <section>
        <div className="section-head">
          <h2>{fmtLong(day)}</h2>
          <span className="buttons">
            <button className="btn-quiet" onClick={() => setPicked([])}>Varios días</button>
            <button className="btn" onClick={() => setForm({})}>Reservar</button>
          </span>
        </div>
        {selected.length ? (
          <ul className="list">
            {selected.map((r) => {
              const body = (
                <>
                  <Person {...person(r.user_id)} />
                  <small>{describeSpan(r)}{r.reason && ` · ${r.reason}`}</small>
                </>
              )
              return (
                <li key={r.id}>
                  {r.user_id === me.id ? (
                    <button className="item" onClick={() => setForm({ reservation: r })}>{body}<em>Editar</em></button>
                  ) : (
                    <div className="item">{body}</div>
                  )}
                </li>
              )
            })}
          </ul>
        ) : (
          <p className="empty">Libre todo el día.</p>
        )}
      </section>
      )}

      {bulk && picked && <BulkForm days={picked} onClose={() => setBulk(false)} onDone={() => { setBulk(false); setPicked(null) }} />}
      {form && <ReservationForm day={day} reservation={form.reservation} onClose={() => setForm(null)} />}
    </>
  )
}
