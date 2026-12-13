import { useRef, useState } from 'react'
import { backend } from '../../lib/backend'
import { useApp } from '../../lib/context'
import { today } from '../../lib/dates'
import { prepareFile } from '../../lib/images'
import { EVENT_KINDS, EVENT_STATUS, type CarEvent, type CarFile } from '../../lib/types'
import { Field, Form, Select, Sheet } from '../../ui/Sheet'
import { FilePicker, FileSheet, FileTile } from '../documents/FileViews'

export function EventForm({ event, onClose }: { event?: CarEvent; onClose: () => void }) {
  const { data, refresh } = useApp()
  const [v, setV] = useState({
    kind: event?.kind ?? 'averia',
    status: event?.status ?? 'pendiente',
    title: event?.title ?? '',
    description: event?.description ?? '',
    happened_on: event?.happened_on ?? today(),
    km: event?.km?.toString() ?? '',
    cost: event?.cost?.toString() ?? '',
    workshop: event?.workshop ?? '',
  })
  const [pending, setPending] = useState<File[]>([])
  const [open, setOpen] = useState<CarFile | null>(null)
  // Si falla la subida de una foto, al reintentar se actualiza el registro en vez de duplicarlo.
  const savedId = useRef(event?.id)
  const set = (patch: Partial<typeof v>) => setV({ ...v, ...patch })
  const files = event ? data.files.filter((f) => f.event_id === event.id) : []

  const save = async () => {
    const ready = await Promise.all(pending.map(prepareFile))
    const row = {
      ...v,
      title: v.title.trim(),
      description: v.description.trim() || null,
      workshop: v.workshop.trim() || null,
      km: v.km === '' ? null : Number(v.km),
      cost: v.cost === '' ? null : Number(v.cost),
    }
    if (savedId.current) await backend.update('events', savedId.current, row)
    else savedId.current = (await backend.insert('events', row)).id
    for (const [i, f] of ready.entries()) {
      const category = f.type === 'application/pdf' ? 'factura' : 'foto'
      await backend.upload(f, { category, expires_on: null, event_id: savedId.current })
      setPending(pending.slice(i + 1))
    }
    await refresh()
    onClose()
  }
  const remove = async () => {
    await backend.remove('events', event!.id)
    await refresh()
    onClose()
  }
  const close = () => {
    if (savedId.current !== event?.id) refresh()
    onClose()
  }

  return (
    <Sheet title={event ? event.title : 'Añadir al historial'} onClose={close}>
      <Form onSubmit={save} onDelete={event && remove}>
        <div className="pair">
          <Field label="Tipo">
            <Select
              value={v.kind}
              options={EVENT_KINDS}
              // Una avería nueva suele estar pendiente; una revisión se apunta ya hecha.
              onChange={(kind) => set(event ? { kind } : { kind, status: kind === 'averia' ? 'pendiente' : 'resuelta' })}
            />
          </Field>
          <Field label="Estado"><Select value={v.status} options={EVENT_STATUS} onChange={(status) => set({ status })} /></Field>
        </div>
        <Field label="Título"><input required maxLength={120} value={v.title} onChange={(e) => set({ title: e.target.value })} /></Field>
        <Field label="Detalles"><textarea rows={3} value={v.description} onChange={(e) => set({ description: e.target.value })} /></Field>
        <div className="pair">
          <Field label="Fecha"><input type="date" required value={v.happened_on} onChange={(e) => set({ happened_on: e.target.value })} /></Field>
          <Field label="Km"><input type="number" inputMode="numeric" min={0} max={2000000} value={v.km} onChange={(e) => set({ km: e.target.value })} /></Field>
        </div>
        <div className="pair">
          <Field label="Coste (€)"><input type="number" inputMode="decimal" min={0} step="0.01" value={v.cost} onChange={(e) => set({ cost: e.target.value })} /></Field>
          <Field label="Taller"><input value={v.workshop} onChange={(e) => set({ workshop: e.target.value })} /></Field>
        </div>
        {files.length > 0 && <div className="tiles">{files.map((f) => <FileTile key={f.id} file={f} onOpen={() => setOpen(f)} />)}</div>}
        <FilePicker files={pending} onChange={setPending} />
      </Form>
      {open && <FileSheet file={open} onClose={() => setOpen(null)} />}
    </Sheet>
  )
}
