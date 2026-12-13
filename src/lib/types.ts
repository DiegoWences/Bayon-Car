export type Profile = { id: string; name: string; color: 'azul' | 'naranja' }

export type Car = {
  id: 1
  model: string
  plate: string | null
  vin: string | null
  itv_date: string | null
  insurance_date: string | null
  next_service_date: string | null
  next_service_km: number | null
  notes: string | null
}

export const EVENT_KINDS = { averia: 'Avería', revision: 'Revisión', itv: 'ITV', otro: 'Otro' } as const
export const EVENT_STATUS = { pendiente: 'Pendiente', en_taller: 'En el taller', resuelta: 'Resuelta' } as const
export const FILE_CATEGORIES = {
  seguro: 'Seguro',
  itv: 'ITV',
  compra: 'Compra',
  factura: 'Factura',
  manual: 'Manual',
  foto: 'Foto',
  otro: 'Otro',
} as const

export type CarEvent = {
  id: string
  kind: keyof typeof EVENT_KINDS
  title: string
  description: string | null
  happened_on: string
  km: number | null
  cost: number | null
  workshop: string | null
  status: keyof typeof EVENT_STATUS
  created_by: string
}

export type CarFile = {
  id: string
  name: string
  mime: string
  size: number
  category: keyof typeof FILE_CATEGORIES
  expires_on: string | null
  event_id: string | null
  created_by: string
  created_at: string
}

export type Reservation = {
  id: string
  user_id: string
  starts_at: string
  ends_at: string
  all_day: boolean
  reason: string | null
}

export type Reading = {
  id: string
  read_at: string
  km: number
  source: 'manual' | 'bluelink'
}

export type Tables = {
  car: Car
  events: CarEvent
  files: CarFile
  reservations: Reservation
  car_readings: Reading
}

export type Data = {
  test: boolean
  storage: { used: number; limit: number }
  profiles: Profile[]
  car: Car
  events: CarEvent[]
  files: CarFile[]
  reservations: Reservation[]
  readings: Reading[]
}
