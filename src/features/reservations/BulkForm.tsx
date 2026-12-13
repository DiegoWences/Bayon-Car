import { useState } from 'react'
import { backend } from '../../lib/backend'
import { useApp } from '../../lib/context'
import { fmtShort } from '../../lib/dates'
import { draftToSpan, findConflict } from '../../lib/reservations'
import { Field, Form, Sheet } from '../../ui/Sheet'

const plural = (n: number) => `${n} ${n === 1 ? 'día' : 'días'}`

/** Reserva varios días sueltos de una vez. Los que estén ocupados se saltan. */
export function BulkForm({ days, onClose, onDone }: { days: string[]; onClose: () => void; onDone: () => void }) {
  const { data, me, refresh } = useApp()
  const [allDay, setAllDay] = useState(true)
  const [fromTime, setFromTime] = useState('09:00')
  const [toTime, setToTime] = useState('20:00')
  const [reason, setReason] = useState('')

  const valid = allDay || (fromTime && toTime && fromTime < toTime)
  const plan = valid
    ? days.map((day) => {
        const span = draftToSpan({ from: day, to: day, allDay, fromTime, toTime })
        return { day, span, conflict: findConflict(span, data.reservations) }
      })
    : []
  const free = plan.filter((p) => !p.conflict)
  const taken = plan.filter((p) => p.conflict)
  const who = (id: string) => (id === me.id ? 'tú' : data.profiles.find((p) => p.id === id)?.name)

  const save = async () => {
    if (!valid) throw new Error('El final debe ser posterior al inicio')
    if (!free.length) throw new Error('Todos esos días están ocupados')
    try {
      await backend.reserveMany({ spans: free.map((p) => p.span), all_day: allDay, reason: reason.trim() || null })
    } catch (e) {
      await refresh() // si la otra persona acaba de reservar, se recalculan los días libres
      throw e
    }
    await refresh()
    onDone()
  }

  return (
    <Sheet title={`Reservar ${plural(days.length)}`} onClose={onClose}>
      <Form onSubmit={save} submitLabel={free.length ? `Reservar ${plural(free.length)}` : 'Reservar'}>
        <p>{days.map((d) => fmtShort(d)).join(' · ')}</p>
        <label className="switch">
          <input type="checkbox" checked={allDay} onChange={(e) => setAllDay(e.target.checked)} />
          Todo el día
        </label>
        {!allDay && (
          <div className="pair">
            <Field label="Desde las"><input type="time" required value={fromTime} onChange={(e) => setFromTime(e.target.value)} /></Field>
            <Field label="Hasta las"><input type="time" required value={toTime} onChange={(e) => setToTime(e.target.value)} /></Field>
          </div>
        )}
        <Field label="Motivo (opcional)"><input maxLength={200} value={reason} onChange={(e) => setReason(e.target.value)} /></Field>
        {taken.length > 0 && (
          <p className="error">
            Ya ocupados, no se reservarán: {taken.map((p) => `${fmtShort(p.day)} (${who(p.conflict!.user_id)})`).join(', ')}.
          </p>
        )}
      </Form>
    </Sheet>
  )
}
