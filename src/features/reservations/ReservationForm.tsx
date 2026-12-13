import { useState } from 'react'
import { backend, OVERLAP } from '../../lib/backend'
import { useApp } from '../../lib/context'
import { describeSpan, draftToSpan, findConflict, reservationToDraft, type Draft } from '../../lib/reservations'
import type { Reservation } from '../../lib/types'
import { Field, Form, Sheet } from '../../ui/Sheet'

type Props = { day: string; reservation?: Reservation; onClose: () => void }

export function ReservationForm({ day, reservation, onClose }: Props) {
  const { data, me, refresh } = useApp()
  const [d, setD] = useState<Draft>(
    reservation ? reservationToDraft(reservation) : { from: day, to: day, allDay: true, fromTime: '09:00', toTime: '20:00' },
  )
  const [reason, setReason] = useState(reservation?.reason ?? '')
  const set = (patch: Partial<Draft>) =>
    setD((old) => {
      const next = { ...old, ...patch }
      if (next.to < next.from) next.to = next.from
      return next
    })

  const complete = d.from && d.to && (d.allDay || (d.fromTime && d.toTime))
  const span = complete ? draftToSpan(d) : null
  const conflict = span && findConflict(span, data.reservations, reservation?.id)
  const owner = conflict && data.profiles.find((p) => p.id === conflict.user_id)

  const save = async () => {
    if (!span) throw new Error('Faltan fechas')
    if (span.ends_at <= span.starts_at) throw new Error('El final debe ser posterior al inicio')
    if (conflict) throw new Error(OVERLAP)
    const row = { ...span, all_day: d.allDay, reason: reason.trim() || null }
    try {
      if (reservation) await backend.update('reservations', reservation.id, row)
      else await backend.insert('reservations', row)
    } catch (e) {
      await refresh() // puede que la otra persona acabe de reservar: así se ve quién
      throw e
    }
    await refresh()
    onClose()
  }
  const remove = async () => {
    await backend.remove('reservations', reservation!.id)
    await refresh()
    onClose()
  }

  return (
    <Sheet title={reservation ? 'Editar reserva' : 'Reservar el coche'} onClose={onClose}>
      <Form onSubmit={save} onDelete={reservation && remove} submitLabel={reservation ? 'Guardar' : 'Reservar'}>
        <label className="switch">
          <input type="checkbox" checked={d.allDay} onChange={(e) => set({ allDay: e.target.checked })} />
          Todo el día
        </label>
        <div className="pair">
          <Field label="Desde"><input type="date" required value={d.from} onChange={(e) => set({ from: e.target.value })} /></Field>
          {!d.allDay && <Field label="Hora"><input type="time" required value={d.fromTime} onChange={(e) => set({ fromTime: e.target.value })} /></Field>}
        </div>
        <div className="pair">
          <Field label="Hasta"><input type="date" required min={d.from} value={d.to} onChange={(e) => set({ to: e.target.value })} /></Field>
          {!d.allDay && <Field label="Hora"><input type="time" required value={d.toTime} onChange={(e) => set({ toTime: e.target.value })} /></Field>}
        </div>
        <Field label="Motivo (opcional)"><input maxLength={200} value={reason} onChange={(e) => setReason(e.target.value)} /></Field>
        {conflict && (
          <p className="error">
            Ocupado: {owner?.id === me.id ? 'ya lo tienes reservado tú' : `lo tiene ${owner?.name}`}, {describeSpan(conflict)}.
          </p>
        )}
      </Form>
    </Sheet>
  )
}
