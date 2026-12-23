import { useEffect, useState } from 'react'
import { backend, type Status } from '../../lib/backend'
import { errorText } from '../../lib/context'
import { Field, Form } from '../../ui/Sheet'
import { AccountFields, emptyAccount } from './AccountFields'

/** Pantalla de entrada: modo prueba, primera cuenta o inicio de sesión normal. */
export function Login() {
  const [status, setStatus] = useState<Status | null>(null)
  const [error, setError] = useState('')
  const check = () => backend.status().then((s) => { setStatus(s); setError('') }, (e) => setError(errorText(e)))
  useEffect(() => void check(), [])

  return (
    <main className="login">
      <h1>BayonCar</h1>
      {error ? (
        <>
          <p className="error" role="alert">{error}</p>
          <button className="btn" onClick={check}>Reintentar</button>
        </>
      ) : !status ? (
        <p>Cargando…</p>
      ) : status.test ? (
        <TestLogin />
      ) : status.setup ? (
        <Setup ready={status.ready} />
      ) : (
        <SignIn />
      )}
    </main>
  )
}

function TestLogin() {
  const [error, setError] = useState('')
  const enter = (color: 'azul' | 'naranja') => backend.testLogin(color).catch((e) => setError(errorText(e)))
  return (
    <>
      <p>Modo prueba, con datos inventados. Elige quién eres; para cambiar de persona, cierra sesión en Coche.</p>
      <button className="btn azul" onClick={() => enter('azul')}>Entrar como Diego</button>
      <button className="btn naranja" onClick={() => enter('naranja')}>Entrar como Nayla</button>
      {error && <p className="error" role="alert">{error}</p>}
    </>
  )
}

function Setup({ ready }: { ready: boolean }) {
  const [v, setV] = useState(emptyAccount)
  const [code, setCode] = useState('')
  if (!ready) return <p>Antes de crear la primera cuenta, define CODIGO_INICIAL en la configuración del servidor y reinícialo.</p>
  return (
    <>
      <p>Crea tu cuenta. Después podrás crear la de la otra persona desde la pestaña Coche.</p>
      <Form submitLabel="Crear mi cuenta" onSubmit={() => backend.setup({ ...v, code })}>
        <AccountFields value={v} onChange={setV} />
        <Field label="Código inicial (el que pusiste en el servidor)">
          <input required autoComplete="off" autoCapitalize="none" value={code} onChange={(e) => setCode(e.target.value)} />
        </Field>
      </Form>
    </>
  )
}

function SignIn() {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  return (
    <Form submitLabel="Entrar" onSubmit={() => backend.signIn(email, password)}>
      <Field label="Correo">
        <input type="email" autoComplete="username" required value={email} onChange={(e) => setEmail(e.target.value)} />
      </Field>
      <Field label="Contraseña">
        <input type="password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} />
      </Field>
    </Form>
  )
}
