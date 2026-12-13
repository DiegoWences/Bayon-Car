import { useState, type PointerEvent } from 'react'
import { fmtKm } from '../../lib/car'
import { fmtDay } from '../../lib/dates'

export type KmPoint = { at: number; km: number }

/** Una sola serie: kilómetros en el tiempo. `points` ordenado por fecha, mínimo dos fechas. */
export function KmChart({ points }: { points: KmPoint[] }) {
  const [hover, setHover] = useState<number | null>(null)
  const first = points[0]
  const last = points.at(-1)!
  const kms = points.map((p) => p.km)
  const step = niceStep(Math.max(...kms) - Math.min(...kms))
  const lo = Math.floor(Math.min(...kms) / step) * step
  const hi = Math.max(lo + step, Math.ceil(Math.max(...kms) / step) * step)
  const ticks = Array.from({ length: Math.round((hi - lo) / step) + 1 }, (_, i) => lo + i * step)
  const x = (p: KmPoint) => ((p.at - first.at) / (last.at - first.at)) * 100
  const y = (km: number) => 100 - ((km - lo) / (hi - lo)) * 100

  const pick = (e: PointerEvent<HTMLDivElement>) => {
    const box = e.currentTarget.getBoundingClientRect()
    const pos = ((e.clientX - box.left) / box.width) * 100
    setHover(points.reduce((best, p, i) => (Math.abs(x(p) - pos) < Math.abs(x(points[best]) - pos) ? i : best), 0))
  }
  const active = hover == null ? null : points[hover]

  return (
    <figure className="chart" aria-label={`Kilómetros: de ${fmtKm(first.km)} a ${fmtKm(last.km)}`}>
      <div className="plot" onPointerDown={pick} onPointerMove={pick} onPointerLeave={() => setHover(null)}>
        {ticks.map((t) => (
          <span key={t} className="tick" style={{ top: `${y(t)}%` }}><b>{t.toLocaleString('es-ES', { useGrouping: 'always' })}</b></span>
        ))}
        <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
          <polyline points={points.map((p) => `${x(p)},${y(p.km)}`).join(' ')} />
        </svg>
        {active && <span className="crosshair" style={{ left: `${x(active)}%` }} />}
        <span className="marker" style={{ left: `${x(active ?? last)}%`, top: `${y((active ?? last).km)}%` }} />
        {active && (
          <span className="tooltip" style={{ left: `${x(active)}%`, translate: `-${x(active)}% 0` }}>
            <strong>{fmtKm(active.km)}</strong> {fmtDay(new Date(active.at))}
          </span>
        )}
      </div>
      <figcaption><span>{fmtDay(new Date(first.at))}</span><span>{fmtDay(new Date(last.at))}</span></figcaption>
    </figure>
  )
}

/** Paso redondo (1, 2 o 5 × 10ⁿ) para unas 3-4 líneas de referencia. */
function niceStep(range: number) {
  const raw = Math.max(range, 1) / 3
  const base = 10 ** Math.floor(Math.log10(raw))
  return Math.max(1, base * ([1, 2, 5, 10].find((m) => m * base >= raw) ?? 10))
}
