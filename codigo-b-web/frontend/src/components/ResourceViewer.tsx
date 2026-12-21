import { useEffect, useState } from 'react'
import { readResource, type ResourceCatalog, type ResourceDocument, type TextRun } from '../lib/resources'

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
  const [loading, setLoading] = useState(true)
  const fontStatus = useResourceFont()
  const web = (resource?.edition ?? catalog?.edition) === 'web'
  useEffect(() => {
    const controller = new AbortController()
    readResource<ResourceCatalog>('', controller.signal).then(setCatalog).catch(error => {
      if (!controller.signal.aborted) setError(error instanceof Error ? error.message : 'No se pudo leer el catálogo.')
    })
    return () => controller.abort()
  }, [])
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
  }, [selected])

  return (
    <section className="bg-white border border-gray-200 rounded-lg p-6 space-y-4">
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
        <select id={`${kind}-selector`} value={selected} onChange={event => setSelected(event.target.value)}
          className="w-full p-3 border border-gray-300 rounded-lg" disabled={!catalog}>
          {catalog ? catalog[kind].map(item => <option key={item.id} value={item.id}>
            {item.title}{item.noEntries ? web ? ' — sin entradas en la web' : ' — sin entradas en el original' : ''}
          </option>) : <option value={selected}>Cargando catálogo…</option>}
        </select>
      </div>
      {loading && <p role="status">Cargando contenido…</p>}
      {error && <p role="alert" className="text-red-700">{error}</p>}
      {resource && <>
        {!web && <p className="text-xs text-slate-600">
          Tipografía hebrea original; solo visualización.
          {' '}{fontStatus === 'ready' ? 'Fuente original cargada.' : fontStatus === 'loading' ? 'Verificando fuente original…' : 'Fuente original no disponible; el texto español permanece visible.'}
        </p>}
        {web && kind === 'lexicon' && <p className="text-sm text-slate-600">
          {resource.noEntries ? '' : resource.paragraphs.length + ' entradas · '}
          {fontStatus === 'unavailable' ? 'Tipografía del sistema' : <a href="/dejavu-license.txt" target="_blank" rel="noreferrer" className="underline">DejaVu Sans · licencia</a>}
        </p>}
        <div className="resource-document rounded border border-slate-200 p-4"
          data-web={web ? kind : undefined} aria-label={(web ? 'Contenido web: ' : 'Contenido original: ') + resource.title}>
          {resource.paragraphs.map((paragraph, index) => <p key={index} className="resource-paragraph">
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
