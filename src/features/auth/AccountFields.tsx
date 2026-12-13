import type { NewAccount } from '../../lib/backend'
import { Field } from '../../ui/Sheet'

export const MIN_PASSWORD = 10
export const emptyAccount: NewAccount = { name: '', email: '', password: '' }

export function AccountFields({ value, onChange }: { value: NewAccount; onChange: (v: NewAccount) => void }) {
  const bind = (k: keyof NewAccount) => ({
    required: true,
    value: value[k],
    onChange: (e: { target: { value: string } }) => onChange({ ...value, [k]: e.target.value }),
  })
  return (
    <>
      <Field label="Nombre"><input maxLength={40} {...bind('name')} /></Field>
      <Field label="Correo"><input type="email" autoComplete="off" {...bind('email')} /></Field>
      <Field label={`Contraseña (mínimo ${MIN_PASSWORD} caracteres)`}>
        <input type="password" autoComplete="new-password" minLength={MIN_PASSWORD} {...bind('password')} />
      </Field>
    </>
  )
}
