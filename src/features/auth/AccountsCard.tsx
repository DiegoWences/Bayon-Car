import { useState } from 'react'
import { backend } from '../../lib/backend'
import { errorText, useApp } from '../../lib/context'
import { Field, Form, Person, Sheet } from '../../ui/Sheet'
import { AccountFields, emptyAccount, MIN_PASSWORD } from './AccountFields'

export function AccountsCard() {
  const { data, me } = useApp()
  const [open, setOpen] = useState<'otra' | 'clave' | null>(null)
  const [error, setError] = useState('')
  return (
    <section className="card">
      <h2>Cuentas</h2>
      <ul className="accounts">
        {data.profiles.map((p) => <li key={p.id}><Person {...p} />{p.id === me.id && <small>Eres tú</small>}</li>)}
      </ul>
      {error && <p className="error" role="alert">{error}</p>}
      <div className="links">
        {data.profiles.length < 2 && <button className="btn" onClick={() => setOpen('otra')}>Crear la otra cuenta</button>}
        {!data.test && <button className="btn-quiet" onClick={() => setOpen('clave')}>Cambiar contraseña</button>}
        <button className="btn-quiet" onClick={() => backend.signOut().catch((e) => setError(errorText(e)))}>Cerrar sesión</button>
      </div>
      {open === 'otra' && <OtherAccount onClose={() => setOpen(null)} />}
      {open === 'clave' && <ChangePassword onClose={() => setOpen(null)} />}
    </section>
  )
}

function OtherAccount({ onClose }: { onClose: () => void }) {
  const { refresh } = useApp()
  const [v, setV] = useState(emptyAccount)
  return (
    <Sheet title="Cuenta de la otra persona" onClose={onClose}>
      <Form
        submitLabel="Crear cuenta"
        onSubmit={async () => {
          await backend.createAccount(v)
          await refresh()
          onClose()
        }}
      >
        <p>Ponle una contraseña provisional y pásasela. Podrá cambiarla desde esta misma pantalla.</p>
        <AccountFields value={v} onChange={setV} />
      </Form>
    </Sheet>
  )
}

function ChangePassword({ onClose }: { onClose: () => void }) {
  const [current, setCurrent] = useState('')
  const [next, setNext] = useState('')
  return (
    <Sheet title="Cambiar contraseña" onClose={onClose}>
      <Form onSubmit={() => backend.changePassword(current, next).then(onClose)}>
        <Field label="Contraseña actual">
          <input type="password" autoComplete="current-password" required value={current} onChange={(e) => setCurrent(e.target.value)} />
        </Field>
        <Field label={`Contraseña nueva (mínimo ${MIN_PASSWORD} caracteres)`}>
          <input type="password" autoComplete="new-password" required minLength={MIN_PASSWORD} value={next} onChange={(e) => setNext(e.target.value)} />
        </Field>
      </Form>
    </Sheet>
  )
}
