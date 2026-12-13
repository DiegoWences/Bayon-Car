import { useCallback, useEffect, useState } from 'react'
import { NavLink, Route, Routes } from 'react-router'
import { Login } from './features/auth/Login'
import { CarPage } from './features/car/CarPage'
import { DocumentsPage } from './features/documents/DocumentsPage'
import { EventsPage } from './features/events/EventsPage'
import { HomePage } from './features/home/HomePage'
import { ReservationsPage } from './features/reservations/ReservationsPage'
import { backend } from './lib/backend'
import { AppContext, errorText } from './lib/context'
import { savedData, saveData, syncFiles } from './lib/offline'
import type { Data } from './lib/types'
import { Icon, type IconName } from './ui/Icon'

const TABS: [string, string, IconName][] = [
  ['/', 'Inicio', 'home'],
  ['/reservas', 'Reservas', 'calendar'],
  ['/historial', 'Historial', 'wrench'],
  ['/documentos', 'Papeles', 'file'],
  ['/coche', 'Coche', 'car'],
]

export function App() {
  const [userId, setUserId] = useState<string | null>() // undefined = comprobando sesión
  const [data, setData] = useState<Data | null>(null)
  const [error, setError] = useState('')

  useEffect(() => backend.onSession(setUserId), [])

  const refresh = useCallback(async () => {
    try {
      const fresh = await backend.load()
      setData(fresh)
      setError('')
      saveData(fresh)
      syncFiles(fresh.files).catch(() => {}) // se reintenta en la próxima carga
    } catch (e) {
      setError(errorText(e))
      setData((current) => current ?? savedData())
    }
  }, [])

  useEffect(() => {
    if (!userId) {
      setData(null)
      return
    }
    refresh()
    // Al volver a la app, traer lo que haya cambiado la otra persona.
    const onVisible = () => document.visibilityState === 'visible' && refresh()
    document.addEventListener('visibilitychange', onVisible)
    return () => document.removeEventListener('visibilitychange', onVisible)
  }, [userId, refresh])

  if (userId === undefined) return <main className="center">Cargando…</main>
  if (userId === null) return <Login />
  if (!data)
    return (
      <main className="center">
        {error ? (
          <>
            <p role="alert">{error}</p>
            <button className="btn" onClick={refresh}>Reintentar</button>
          </>
        ) : (
          'Cargando…'
        )}
      </main>
    )

  const me = data.profiles.find((p) => p.id === userId)
  if (!me)
    return (
      <main className="center">
        <h1>Sin acceso</h1>
        <p>Esta cuenta no está autorizada para usar BayonCar.</p>
        <button className="btn" onClick={() => backend.signOut()}>Salir</button>
      </main>
    )

  return (
    <AppContext value={{ data, me, refresh }}>
      {data.test && <p className="banner">Modo prueba: datos inventados</p>}
      {error && <p className="banner banner-error" role="alert">{error}. Estás viendo los últimos datos guardados.</p>}
      <main className="page">
        <Routes>
          <Route path="/" element={<HomePage />} />
          <Route path="/reservas" element={<ReservationsPage />} />
          <Route path="/historial" element={<EventsPage />} />
          <Route path="/documentos" element={<DocumentsPage />} />
          <Route path="/coche" element={<CarPage />} />
          <Route path="*" element={<HomePage />} />
        </Routes>
      </main>
      <nav className="tabs" aria-label="Secciones">
        {TABS.map(([to, label, icon]) => (
          <NavLink key={to} to={to} end>
            <Icon name={icon} />
            {label}
          </NavLink>
        ))}
      </nav>
    </AppContext>
  )
}
