import { useEffect, useState } from 'react'
import { readResource, type ResourceCatalog, type ResourceDocument, type TextRun } from '../lib/resources'
import { filterEntries } from '../lib/firstUse'

type FontStatus = 'loading' | 'ready' | 'unavailable'

function useResourceFont(): FontStatus {
  const [status, setStatus] = useState<FontStatus>('loading')
  useEffect(() => {
    let settled = false
    const finish = (next: FontStatus) => {
      if (!settled) { settled = true; setStatus(next) }
    }
    const timeout = window.setTimeout(() => finish('unavailable'), 8000)
    if (!document.fonts) {
      finish('unavailable')
    } else {
      document.fonts.load('20px "CodigoBResource"', 'שלוםåîì').then(
        faces => finish(faces.length > 0 && faces.every(face => face.status === 'loaded') ? 'ready' : 'unavailable'),
        () => finish('unavailable'),
      )
    }
    return () => { settled = true; window.clearTimeout(timeout) }
  }, [])
  return status
}

function ResourceRun({ run, fontStatus }: { run: TextRun; fontStatus: FontStatus }) {
  if (run.lang === 'he') return <bdi lang="he" dir="rtl">{run.text}</bdi>
  if (run.kind === 'plain') return <>{run.text}</>
  if (fontStatus !== 'ready') {
    return <span className="text-sm text-amber-800">[
      {fontStatus === 'loading' ? 'Cargando tipografía original…' : 'Texto hebreo no disponible: no se pudo cargar la tipografía original'}
    ]</span>
  }
  return <span className="legacy-glyph" role="img" aria-label="Tipografía hebrea original; solo visualización"
    title="Tipografía hebrea original; solo visualización">{run.text}</span>
}

export default function ResourceViewer({ kind }: { kind: 'lexicon' | 'help' }) {
  const [catalog, setCatalog] = useState<ResourceCatalog | null>(null)
  const [selected, setSelected] = useState(kind === 'lexicon' ? 'lexicon-a' : 'help-00')
  const [resource, setResource] = useState<ResourceDocument | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [catalogError, setCatalogError] = useState('')
  const [retry, setRetry] = useState(0)
  const [filter, setFilter] = useState('')
  const [loading, setLoading] = useState(true)
  const fontStatus = useResourceFont()
  const web = (resource?.edition ?? catalog?.edition) === 'web'
  useEffect(() => {
    const controller = new AbortController()
    setCatalogError('')
    readResource<ResourceCatalog>('', controller.signal).then(data => {
      if (!controller.signal.aborted) setCatalog(data)
    }).catch(error => {
      if (!controller.signal.aborted) setCatalogError(error instanceof Error ? error.message : 'No se pudo leer el catálogo.')
    })
    return () => controller.abort()
  }, [retry])
  useEffect(() => {
    const controller = new AbortController()
    setLoading(true)
    setResource(null)
    setError(null)
    readResource<ResourceDocument>(`/${encodeURIComponent(selected)}`, controller.signal).then(document => {
      if (!controller.signal.aborted) { setResource(document); setLoading(false) }
    }).catch(error => {
      if (!controller.signal.aborted) { setError(error instanceof Error ? error.message : 'Recurso no disponible.'); setLoading(false) }
    })
    return () => controller.abort()
  }, [selected, retry])

  const entries = filterEntries(resource?.paragraphs ?? [], filter)

  return (
    <section className="reference-view bg-white border border-gray-200 rounded-lg p-6 space-y-4">
      {kind === 'help' && <div className="first-steps">
        <h2>Primeros pasos en Código B Web</h2>
        <ol>
          <li>En <strong>Explorar</strong>, prueba el ejemplo BITCOIN. No necesitas una cuenta.</li>
          <li>Abre una matriz y recorre sus letras. El salto indica cuántas posiciones separan cada letra de la siguiente.</li>
          <li>En <strong>Vista 3D</strong>, cambia de hoja para comparar matrices de la búsqueda.</li>
          <li>En <strong>Biblioteca</strong>, compara textos del mismo alfabeto. En latino, Moby-Dick aparece aparte como control.</li>
        </ol>
        <p>Encontrar coincidencias no demuestra una predicción. Prueba también otros textos y mezclas.</p>
      </div>}
      <h2 className="text-2xl font-semibold">{kind === 'lexicon' ? 'Léxico español/hebreo' :
        web ? 'Ayuda de Código B Web' : catalog ? 'Ayuda del programa original' : 'Ayuda'}</h2>
      {web ? <p className="text-sm text-slate-600">
        {kind === 'lexicon' ? 'Glosario de la versión web. Elige la inicial en español. Las traducciones son orientativas.' :
          'Guía de la versión web. Elige un tema para ver los pasos.'}
      </p> : catalog && <p className="rounded border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
        {kind === 'help'
          ? 'Ayuda histórica del programa original. Sus afirmaciones sobre mensajes ocultos y fiabilidad estadística no han sido validadas. Puede describir funciones aún no implementadas en esta réplica.'
          : 'Tipografía hebrea original; solo visualización. Se conserva el orden del archivo, sin transcripción Unicode ni copia a la búsqueda.'}
      </p>}
      <div>
        <label htmlFor={`${kind}-selector`} className="block text-sm font-medium mb-2">
          {kind === 'lexicon' ? 'Inicial del léxico' : 'Tema de ayuda'}
        </label>
        <select id={`${kind}-selector`} value={selected} onChange={event => { setSelected(event.target.value); setFilter('') }}
          className="w-full p-3 border border-gray-300 rounded-lg" disabled={!catalog}>
          {catalog ? catalog[kind].map(item => <option key={item.id} value={item.id}>
            {item.title}{item.noEntries ? web ? ' — sin entradas en la web' : ' — sin entradas en el original' : ''}
          </option>) : <option value={selected}>{catalogError ? 'Catálogo no disponible' : 'Cargando catálogo…'}</option>}
        </select>
      </div>
      {loading && <p role="status">Cargando contenido…</p>}
      {(catalogError || error) && <div role="alert" className="text-red-700">
        <p>{catalogError || error}</p>
        <button type="button" className="btn-secondary" onClick={() => setRetry(n => n + 1)}>Reintentar</button>
      </div>}
      {resource && <>
        {!web && <p className="text-xs text-slate-600">
          Tipografía hebrea original; solo visualización.
          {' '}{fontStatus === 'ready' ? 'Fuente original cargada.' : fontStatus === 'loading' ? 'Verificando fuente original…' : 'Fuente original no disponible; el texto español permanece visible.'}
        </p>}
        {web && kind === 'lexicon' && <p className="text-sm text-slate-600">
          {resource.noEntries ? '' : resource.paragraphs.length + ' entradas · '}
          {fontStatus === 'unavailable' ? 'Tipografía del sistema' : <a href="/dejavu-license.txt" target="_blank" rel="noreferrer" className="underline">DejaVu Sans · licencia</a>}
        </p>}
        {kind === 'lexicon' && !resource.noEntries && <div className="lexicon-filter">
          <label htmlFor="lexicon-filter">Buscar en español dentro de esta inicial</label>
          <input id="lexicon-filter" type="search" value={filter} onChange={event => setFilter(event.target.value)} />
          <p role="status">{filter.trim() && (entries.length
            ? 'Coincidencias: ' + entries.length
            : 'Sin coincidencias. Prueba otra palabra o cambia la inicial.')}</p>
        </div>}
        <div hidden={!entries.length && !!filter.trim()} className="resource-document rounded border border-slate-200 p-4"
          data-web={web ? kind : undefined} aria-label={(web ? 'Contenido web: ' : 'Contenido original: ') + resource.title}>
          {entries.map((paragraph, index) => <p key={index} className="resource-paragraph">
            {paragraph.runs.length === 0 ? '\u00a0' : paragraph.runs.map((run, runIndex) => <ResourceRun key={runIndex} run={run} fontStatus={fontStatus} />)}
          </p>)}
        </div>
        {!web && <details className="text-sm text-gray-700">
          <summary className="cursor-pointer">Origen y límites de extracción</summary>
          <p className="mt-2">{resource.source.filename} · {resource.source.bytes.toLocaleString()} bytes · Windows-1252</p>
          <p className="text-xs break-all mt-1">SHA-256: {resource.source.sha256}</p>
          <ul className="list-disc pl-5 mt-2 space-y-1">
            {resource.warnings.map(warning => <li key={warning}>{warning}</li>)}
          </ul>
        </details>}
      </>}
    </section>
  )
}
