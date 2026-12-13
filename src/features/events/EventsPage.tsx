import { useState } from 'react'
import { fmtEur, fmtKm } from '../../lib/car'
import { useApp } from '../../lib/context'
import { fmtDay } from '../../lib/dates'
import { EVENT_KINDS, EVENT_STATUS, type CarEvent } from '../../lib/types'
import { Chips } from '../../ui/Sheet'
import { EventForm } from './EventForm'

export function EventsPage() {
  const { data } = useApp()
  const [filter, setFilter] = useState<CarEvent['kind'] | 'todo'>('todo')
  const [open, setOpen] = useState<CarEvent | 'nuevo' | null>(null)
  const events = data.events.filter((e) => filter === 'todo' || e.kind === filter)
  const total = events.reduce((sum, e) => sum + (e.cost ?? 0), 0)

  const summary = (e: CarEvent) => {
    const files = data.files.filter((f) => f.event_id === e.id).length
    return [
      EVENT_KINDS[e.kind],
      fmtDay(e.happened_on),
      e.km != null && fmtKm(e.km),
      e.cost != null && fmtEur(e.cost),
      files > 0 && `${files} ${files === 1 ? 'archivo' : 'archivos'}`,
    ].filter(Boolean).join(' · ')
  }
  return (
    <>
      <header className="page-head">
        <h1>Historial</h1>
        <button className="btn" onClick={() => setOpen('nuevo')}>Añadir</button>
      </header>
      <Chips value={filter} options={{ todo: 'Todo', ...EVENT_KINDS }} onChange={setFilter} />
      {events.length ? (
        <>
          <p className="total">Gasto: <strong>{fmtEur(total)}</strong></p>
          <ul className="list">
            {events.map((e) => (
              <li key={e.id}>
                <button className="item" onClick={() => setOpen(e)}>
                  <strong>{e.title}</strong>
                  <small>{summary(e)}</small>
                  <em className={e.status}>{EVENT_STATUS[e.status]}</em>
                </button>
              </li>
            ))}
          </ul>
        </>
      ) : (
        <p className="empty">Aún no hay nada apuntado aquí.</p>
      )}
      {open && <EventForm event={open === 'nuevo' ? undefined : open} onClose={() => setOpen(null)} />}
    </>
  )
}
