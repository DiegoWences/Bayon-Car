import { useState } from 'react'
import { currentKm, fmtKm } from '../../lib/car'
import { backend } from '../../lib/backend'
import { useApp } from '../../lib/context'
import { fmtDay, fromDay } from '../../lib/dates'
import { Field, Form, Sheet } from '../../ui/Sheet'
import { AccountsCard } from '../auth/AccountsCard'
import { KmChart } from './KmChart'
import { ReadingForm } from './ReadingForm'

export function CarPage() {
  const { data } = useApp()
  const [open, setOpen] = useState<'km' | 'datos' | 'lecturas' | null>(null)
  const { car } = data
  const km = currentKm(data)
  const points = [
    ...data.readings.map((r) => ({ at: Date.parse(r.read_at), km: r.km })),
    ...data.events.flatMap((e) => (e.km == null ? [] : [{ at: fromDay(e.happened_on, '12:00').getTime(), km: e.km }])),
  ].sort((a, b) => a.at - b.at)
  const hasChart = points.length > 1 && points[0].at < points.at(-1)!.at
  const service = [car.next_service_date && fmtDay(car.next_service_date), car.next_service_km != null && fmtKm(car.next_service_km)]

  const rows: [string, string | null][] = [
    ['Matrícula', car.plate],
    ['Bastidor', car.vin],
    ['Próxima ITV', car.itv_date && fmtDay(car.itv_date)],
    ['Seguro hasta', car.insurance_date && fmtDay(car.insurance_date)],
    ['Próxima revisión', service.filter(Boolean).join(' o a los ') || null],
    ['Notas', car.notes],
  ]
  return (
    <>
      <header className="page-head">
        <h1>{car.model}</h1>
        <button className="btn-quiet" onClick={() => setOpen('datos')}>Editar datos</button>
      </header>

      <section className="card">
        <div className="section-head">
          <div>
            <h2>Kilómetros</h2>
            <p className="odometer">{km == null ? 'Sin datos' : fmtKm(km)}</p>
          </div>
          <button className="btn" onClick={() => setOpen('km')}>Anotar km</button>
        </div>
        {hasChart ? <KmChart points={points} /> : <p className="empty">Con dos anotaciones en fechas distintas verás aquí la evolución.</p>}
        {data.readings.length > 0 && <button className="btn-text" onClick={() => setOpen('lecturas')}>Ver todas las anotaciones</button>}
      </section>

      <section className="card">
        <dl className="facts">
          {rows.map(([label, value]) => (
            <div key={label}><dt>{label}</dt><dd>{value ?? 'Sin rellenar'}</dd></div>
          ))}
        </dl>
      </section>

      <AccountsCard />

      {open === 'km' && <ReadingForm onClose={() => setOpen(null)} />}
      {open === 'datos' && <CarForm onClose={() => setOpen(null)} />}
      {open === 'lecturas' && <ReadingsSheet onClose={() => setOpen(null)} />}
    </>
  )
}

function ReadingsSheet({ onClose }: { onClose: () => void }) {
  const { data, refresh } = useApp()
  const [sure, setSure] = useState('')
  const [failed, setFailed] = useState(false)
  const remove = (id: string) =>
    backend.remove('car_readings', id).then(refresh).then(() => setFailed(false), () => setFailed(true))
  return (
    <Sheet title="Anotaciones de km" onClose={onClose}>
      {failed && <p className="error" role="alert">No se ha podido borrar. Inténtalo otra vez.</p>}
      <ul className="list">
        {data.readings.map((r) => (
          <li key={r.id} className="reading">
            <strong>{fmtKm(r.km)}</strong>
            <small>{fmtDay(new Date(r.read_at))}{r.source === 'bluelink' && ' · Bluelink'}</small>
            {r.source === 'manual' && (
              <button className="btn-danger" onClick={() => (sure === r.id ? remove(r.id) : setSure(r.id))}>{sure === r.id ? 'Sí, borrar' : 'Borrar'}</button>
            )}
          </li>
        ))}
      </ul>
    </Sheet>
  )
}

type TextKey = 'plate' | 'vin' | 'itv_date' | 'insurance_date' | 'next_service_date' | 'notes'

function CarForm({ onClose }: { onClose: () => void }) {
  const { data, refresh } = useApp()
  const [v, setV] = useState(data.car)
  const text = (k: TextKey) => ({
    value: v[k] ?? '',
    onChange: (e: { target: { value: string } }) => setV({ ...v, [k]: e.target.value || null }),
  })
  return (
    <Sheet title="Datos del coche" onClose={onClose}>
      <Form
        onSubmit={async () => {
          const { id, ...row } = v
          await backend.update('car', id, row)
          await refresh()
          onClose()
        }}
      >
        <Field label="Matrícula"><input autoCapitalize="characters" maxLength={12} {...text('plate')} /></Field>
        <Field label="Bastidor (VIN)"><input autoCapitalize="characters" maxLength={17} {...text('vin')} /></Field>
        <div className="pair">
          <Field label="Próxima ITV"><input type="date" {...text('itv_date')} /></Field>
          <Field label="Seguro hasta"><input type="date" {...text('insurance_date')} /></Field>
        </div>
        <div className="pair">
          <Field label="Próxima revisión"><input type="date" {...text('next_service_date')} /></Field>
          <Field label="O a los km">
            <input type="number" inputMode="numeric" min={0} max={2000000} value={v.next_service_km ?? ''} onChange={(e) => setV({ ...v, next_service_km: e.target.value === '' ? null : Number(e.target.value) })} />
          </Field>
        </div>
        <Field label="Notas"><textarea rows={3} {...text('notes')} /></Field>
      </Form>
    </Sheet>
  )
}
