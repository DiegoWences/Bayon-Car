import { useEffect, useRef, useState, type ReactNode } from 'react'
import { errorText } from '../lib/context'

export function Sheet({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    if (!ref.current?.open) ref.current?.showModal()
  }, [])
  return (
    <dialog ref={ref} className="sheet" aria-label={title} onClose={(e) => e.target === e.currentTarget && onClose()}>
      <header>
        <h2>{title}</h2>
        <button type="button" className="btn-text" onClick={onClose}>Cerrar</button>
      </header>
      {children}
    </dialog>
  )
}

type FormProps = {
  onSubmit: () => Promise<void>
  onDelete?: () => Promise<void>
  submitLabel?: string
  children: ReactNode
}

/** Formulario con estado de envío, error visible y borrado en dos pasos. */
export function Form({ onSubmit, onDelete, submitLabel = 'Guardar', children }: FormProps) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const run = async (action: () => Promise<void>) => {
    if (busy) return
    setBusy(true)
    setError('')
    try {
      await action()
    } catch (e) {
      setError(errorText(e))
    } finally {
      setBusy(false)
    }
  }
  return (
    <form
      className="form"
      onSubmit={(e) => {
        e.preventDefault()
        run(onSubmit)
      }}
    >
      {children}
      {error && <p className="error" role="alert">{error}</p>}
      <div className="actions">
        {onDelete && <DeleteButton busy={busy} onDelete={() => run(onDelete)} />}
        <button className="btn" disabled={busy}>{busy ? 'Un momento…' : submitLabel}</button>
      </div>
    </form>
  )
}

function DeleteButton({ busy, onDelete }: { busy: boolean; onDelete: () => void }) {
  const [sure, setSure] = useState(false)
  return (
    <button type="button" className="btn-danger" disabled={busy} onBlur={() => setSure(false)} onClick={() => (sure ? onDelete() : setSure(true))}>
      {sure ? 'Sí, borrar' : 'Borrar'}
    </button>
  )
}

export const Field = ({ label, children }: { label: string; children: ReactNode }) => (
  <label className="field">
    <span>{label}</span>
    {children}
  </label>
)

type PickProps<K extends string> = { value: K; options: Record<K, string>; onChange: (v: K) => void }

export function Select<K extends string>({ value, options, onChange }: PickProps<K>) {
  return (
    <select value={value} onChange={(e) => onChange(e.target.value as K)}>
      {(Object.entries(options) as [K, string][]).map(([k, label]) => (
        <option key={k} value={k}>{label}</option>
      ))}
    </select>
  )
}

export function Chips<K extends string>({ value, options, onChange }: PickProps<K>) {
  return (
    <div className="chips" role="group" aria-label="Filtrar">
      {(Object.entries(options) as [K, string][]).map(([k, label]) => (
        <button key={k} aria-pressed={k === value} onClick={() => onChange(k)}>{label}</button>
      ))}
    </div>
  )
}

export const Person = ({ name, color }: { name: string; color: string }) => (
  <span className="person">
    <i className={`dot ${color}`} />
    {name}
  </span>
)
