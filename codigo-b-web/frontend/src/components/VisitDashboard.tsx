import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { LibraryError, libraryRequest } from '../lib/account'
import { chartMax, completeDaily, countryLabel, maskNetwork, sourceLabel, type VisitReport } from '../lib/visitReport'
import './visitDashboard.css'

type MapLocation = { id: string; name: string; path: string }
type WorldMap = { viewBox: string; locations: MapLocation[] }

const deviceLabel = (value: string) => value === 'desktop' ? 'Computador' : value === 'mobile' ? 'Móvil' : 'Tableta'
const numberFormat = new Intl.NumberFormat('es')
const dayFormat = new Intl.DateTimeFormat('es', { day: '2-digit', month: 'short', timeZone: 'UTC' })
const dateTimeFormat = new Intl.DateTimeFormat('es', { dateStyle: 'medium', timeStyle: 'short' })

function emptyReport(): VisitReport {
  return { today: 0, week: 0, month: 0, active: 0, daily: [], countries: [], sources: [], devices: [], browsers: [], recent: [] }
}
function metric(value: number) { return numberFormat.format(Math.max(0, Number(value) || 0)) }
function dayLabel(date: string) { return dayFormat.format(new Date(`${date}T00:00:00Z`)) }
function visitTime(at: number) { return dateTimeFormat.format(new Date(at * 1000)) }

function Breakdown({ title, items, label }: { title: string; items: VisitReport['countries']; label: (value: string) => string }) {
  return <section className="visit-breakdown" aria-labelledby={`${title}-heading`}>
    <h3 id={`${title}-heading`}>{title}</h3>
    {items.length ? <ul>{items.map(item => <li key={item.label}><span>{label(item.label)}</span><strong>{metric(item.count)}</strong></li>)}</ul> : <p className="visit-empty">Sin datos todavía.</p>}
  </section>
}

function Trend({ report }: { report: VisitReport }) {
  const points = useMemo(() => completeDaily(report.daily), [report.daily])
  const maximum = chartMax(points)
  return <section className="visit-trend" aria-labelledby="visit-trend-heading">
    <div className="visit-section-heading"><div><span className="visit-kicker">Ritmo</span><h3 id="visit-trend-heading">Visitas de los últimos 30 días</h3></div><span className="visit-muted">UTC</span></div>
    <div className="visit-chart" role="img" aria-label="Gráfico de visitas diarias de los últimos 30 días">
      {points.map(point => <div className="visit-bar-wrap" key={point.date}>
        <div className="visit-bar" title={`${dayLabel(point.date)}: ${metric(point.count)}`} style={{ minHeight: point.count ? 5 : 0, height: `${point.count ? Math.max(7, point.count / maximum * 100) : 0}%` }} aria-label={`${dayLabel(point.date)}: ${metric(point.count)}`} role="img" />
        <span>{dayLabel(point.date)}</span>
      </div>)}
    </div>
  </section>
}

function WorldMap({ countries }: { countries: VisitReport['countries'] }) {
  const [world, setWorld] = useState<WorldMap | null>(null)
  const [failed, setFailed] = useState(false)
  useEffect(() => {
    let active = true
    import('@svg-maps/world').then(module => {
      if (active) setWorld((module.default ?? module) as unknown as WorldMap)
    }).catch(() => { if (active) setFailed(true) })
    return () => { active = false }
  }, [])
  const counts = new Map(countries.map(country => [country.label.toUpperCase(), country.count]))
  const maximum = Math.max(1, ...countries.map(country => country.count))
  return <section className="visit-map" aria-labelledby="visit-map-heading">
    <div className="visit-section-heading"><div><span className="visit-kicker">Procedencia aproximada</span><h3 id="visit-map-heading">Mapa de visitas</h3></div></div>
    {world ? <svg viewBox={world.viewBox} role="img" aria-label="Mapa mundial de visitas" className="visit-world-map">
      {world.locations.map(location => { const count = counts.get(location.id.toUpperCase()) ?? 0; return <path key={location.id} d={location.path} fill={count ? `rgb(20 99 92 / ${0.22 + count / maximum * .7})` : 'var(--map-empty)'}><title>{location.name}: {metric(count)}</title></path> })}
    </svg> : <p className="visit-empty">{failed ? 'El mapa no está disponible; la lista sigue funcionando.' : 'Cargando mapa…'}</p>}
    <div className="visit-attribution"><a href="https://mapsvg.com/maps/world" target="_blank" rel="noreferrer">MapSVG</a> · <a href="https://github.com/VictorCazanave/svg-maps/tree/master/packages/world" target="_blank" rel="noreferrer">Adaptado por SVG Maps y coloreado por visitas</a> · <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noreferrer">CC BY 4.0</a> · <a href="https://db-ip.com/" target="_blank" rel="noreferrer">IP Geolocation by DB-IP</a></div>
  </section>
}

export default function VisitDashboard({ alias }: { alias: string }) {
  const dialog = useRef<HTMLDialogElement>(null)
  const [open, setOpen] = useState(false)
  const [report, setReport] = useState<VisitReport | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const load = useCallback(async (signal?: AbortSignal) => {
    setLoading(true); setError(null); setReport(null)
    try { setReport(await libraryRequest<VisitReport>('account/statistics', undefined, signal, alias)) }
    catch (reason) {
      if (signal?.aborted) return
      setError(reason instanceof LibraryError && (reason.status === 401 || reason.status === 403) ? 'La sesión ya no tiene acceso a estas estadísticas.' : 'No se pudieron cargar las estadísticas. Inténtalo de nuevo.')
    } finally { if (!signal?.aborted) setLoading(false) }
  }, [alias])

  useEffect(() => {
    if (!open) return
    dialog.current?.showModal()
    const controller = new AbortController()
    void load(controller.signal)
    return () => controller.abort()
  }, [open, load])

  function close() { dialog.current?.close(); setOpen(false); setReport(null) }
  const data = report ?? emptyReport()
  return <>
    <button type="button" className="visit-trigger" onClick={() => setOpen(true)} aria-haspopup="dialog">Estadísticas</button>
    <dialog ref={dialog} className="visit-dialog" aria-labelledby="visit-title" onCancel={event => { event.preventDefault(); close() }} onClick={event => { if (event.target === event.currentTarget) close() }}>
      <div className="visit-panel" onClick={event => event.stopPropagation()}>
        <header className="visit-header"><div><span className="visit-kicker">Panel privado · @{alias}</span><h2 id="visit-title">Estadísticas de visitas</h2><p>Visitas con permiso · Días en UTC · Activos: redes distintas en 5 minutos, no personas.</p></div><button type="button" className="visit-close" onClick={close} aria-label="Cerrar estadísticas">×</button></header>
        {loading && <p className="visit-status" role="status">Actualizando datos…</p>}
        {error && <div className="visit-error" role="alert">{error}<button type="button" onClick={() => void load()}>Reintentar</button></div>}
        {!error && <>
          <div className="visit-metrics" aria-label="Resumen de visitas">{[['Hoy', data.today], ['7 días', data.week], ['30 días', data.month], ['Activos · 5 min', data.active]].map(([label, value]) => <div className="visit-metric" key={label}><span>{label}</span><strong>{metric(Number(value))}</strong></div>)}</div>
          <Trend report={data} />
          <div className="visit-map-grid"><WorldMap countries={data.countries} /><Breakdown title="Países" items={data.countries} label={countryLabel} /></div>
          <div className="visit-breakdown-grid"><Breakdown title="Origen" items={data.sources} label={sourceLabel} /><Breakdown title="Dispositivos" items={data.devices} label={deviceLabel} /><Breakdown title="Navegadores" items={data.browsers} label={value => value === 'Other' ? 'Otro' : value} /></div>
          <section className="visit-recent" aria-labelledby="visit-recent-heading"><div className="visit-section-heading"><div><span className="visit-kicker">Últimas 50 visitas</span><h3 id="visit-recent-heading">Conexiones recientes</h3></div><button type="button" className="visit-refresh" onClick={() => void load()}>Actualizar</button></div>
            {data.recent.length ? <div className="visit-table-wrap"><table><thead><tr><th>Hora</th><th>Red oculta</th><th>País</th><th>Origen</th><th>Dispositivo / navegador</th></tr></thead><tbody>{data.recent.map((item, index) => <tr key={`${item.at}-${item.network}-${index}`}><td>{visitTime(item.at)}</td><td>{maskNetwork(item.network)}</td><td>{countryLabel(item.country)}</td><td>{sourceLabel(item.source)}</td><td>{deviceLabel(item.device)} · {item.browser === 'Other' ? 'Otro' : item.browser}</td></tr>)}</tbody></table></div> : <p className="visit-empty">No hay conexiones recientes.</p>}
          </section>
        </>}
      </div>
    </dialog>
  </>
}
