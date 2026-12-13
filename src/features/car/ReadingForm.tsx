import { useState } from 'react'
import { currentKm, fmtKm } from '../../lib/car'
import { backend } from '../../lib/backend'
import { useApp } from '../../lib/context'
import { Field, Form, Sheet } from '../../ui/Sheet'

export function ReadingForm({ onClose }: { onClose: () => void }) {
  const { data, refresh } = useApp()
  const last = currentKm(data)
  const [km, setKm] = useState('')
  return (
    <Sheet title="Anotar kilómetros" onClose={onClose}>
      <Form
        onSubmit={async () => {
          if (last != null && Number(km) < last) throw new Error(`No puede ser menos que el último dato (${fmtKm(last)})`)
          await backend.insert('car_readings', { km: Number(km) })
          await refresh()
          onClose()
        }}
      >
        <Field label={last == null ? 'Lo que marca el cuadro' : `Lo que marca el cuadro (último: ${fmtKm(last)})`}>
          <input type="number" inputMode="numeric" required min={0} max={2000000} autoFocus value={km} onChange={(e) => setKm(e.target.value)} />
        </Field>
      </Form>
    </Sheet>
  )
}
