import { useApp } from '../../lib/context'
import { addDays, fromDay } from '../../lib/dates'
import type { Reservation } from '../../lib/types'

/** Barra del día: cada reserva ocupa el tramo de horas que le corresponde. */
export function DayBars({ day, reservations }: { day: string; reservations: Reservation[] }) {
  const { data } = useApp()
  const start = fromDay(day).getTime()
  const length = fromDay(addDays(day, 1)).getTime() - start
  const at = (iso: string) => Math.min(1, Math.max(0, (Date.parse(iso) - start) / length)) * 100
  return (
    <span className="daybar">
      {reservations.map((r) => (
        <i
          key={r.id}
          className={data.profiles.find((p) => p.id === r.user_id)?.color}
          style={{ left: `${at(r.starts_at)}%`, width: `${at(r.ends_at) - at(r.starts_at)}%` }}
        />
      ))}
    </span>
  )
}
