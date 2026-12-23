import { useState } from 'react'
import { Link } from 'react-router'
import { alerts, currentKm, fmtKm } from '../../lib/car'
import { useApp } from '../../lib/context'
import { addDays, fmtLong, fmtWeekday, today } from '../../lib/dates'
import { currentReservation, describeSpan, onDay, upcoming } from '../../lib/reservations'
import { EVENT_STATUS } from '../../lib/types'
import { Icon } from '../../ui/Icon'
import { Person } from '../../ui/Sheet'
import { ReadingForm } from '../car/ReadingForm'
import { DayBars } from '../reservations/DayBars'
import { ReservationForm } from '../reservations/ReservationForm'

export function HomePage() {
  const { data, me } = useApp()
  const [open, setOpen] = useState<'reservar' | 'km' | null>(null)
  const person = (id: string) => data.profiles.find((p) => p.id === id)!
  const now = currentReservation(data.reservations)
  const next = upcoming(data.reservations)[0]
  const km = currentKm(data)
  const pending = data.events.filter((e) => e.status !== 'resuelta')
  const warnings = alerts(data)
  const week = Array.from({ length: 7 }, (_, i) => addDays(today(), i))

  return (
    <>
      <section className={`hero ${now ? person(now.user_id).color : ''}`}>
        <div className="hero-top">
          {data.car.plate ? <span className="plate"><b>E</b>{data.car.plate}</span> : <span>{data.car.model}</span>}
          <span>{fmtLong(new Date())}</span>
        </div>
        <h1>{!now ? 'El coche está libre' : now.user_id === me.id ? 'Lo tienes tú' : `Lo tiene ${person(now.user_id).name}`}</h1>
        <p>{now ? describeSpan(now) : next ? `Próxima: ${person(next.user_id).name}, ${describeSpan(next)}` : 'No hay reservas próximas'}</p>
        <button className="btn btn-light" onClick={() => setOpen('reservar')}>Reservar</button>
      </section>

      <section>
        <div className="section-head">
          <h2>Próximos 7 días</h2>
          <span className="legend">{data.profiles.map((p) => <Person key={p.id} {...p} />)}</span>
        </div>
        <ol className="week">
          {week.map((d) => (
            <li key={d}>
              <span>{fmtWeekday(d)}</span>
              <DayBars day={d} reservations={onDay(d, data.reservations)} />
              <span>{Number(d.slice(8))}</span>
            </li>
          ))}
        </ol>
      </section>

      <section className="row-card">
        <div>
          <h2>Kilómetros</h2>
          <p className="odometer">{km == null ? 'Sin datos' : fmtKm(km)}</p>
        </div>
        <button className="btn-quiet" onClick={() => setOpen('km')}>Anotar km</button>
      </section>

      {warnings.length > 0 && (
        <section>
          <h2>Avisos</h2>
          <ul className="list">
            {warnings.map((a) => (
              <li key={a.id} className={`alert ${a.level}`}><Icon name="alert" />{a.text}</li>
            ))}
          </ul>
        </section>
      )}

      <section>
        <h2>Por resolver</h2>
        {pending.length ? (
          <ul className="list">
            {pending.map((e) => (
              <li key={e.id}>
                <Link className="item" to="/historial">
                  <strong>{e.title}</strong>
                  <small>{EVENT_STATUS[e.status]}</small>
                </Link>
              </li>
            ))}
          </ul>
        ) : (
          <p className="empty">Nada pendiente.</p>
        )}
      </section>

      {open === 'reservar' && <ReservationForm day={today()} onClose={() => setOpen(null)} />}
      {open === 'km' && <ReadingForm onClose={() => setOpen(null)} />}
    </>
  )
}
