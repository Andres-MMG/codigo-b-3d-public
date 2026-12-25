import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import { createRun, parseCatalog, readLocal, summarize } from '../lib/library'
import type { Alphabet, Book, Row, Update } from '../lib/library'
import type { CompareQuery } from '../lib/compareEngine'
import './library.css'

const number = new Intl.NumberFormat('es-CL', { maximumFractionDigits: 2 })
const defaults = { he: 'תורה', en: 'LOVE' }
const initial: CompareQuery = { term: defaults.he, minSkip: 2, maxSkip: 20, trials: 9, seed: 1729, gpu: true }

function Report({ rows, query }: { rows: Row[]; query: CompareQuery }) {
  return <section aria-label="Resultados comparativos" className="lib-report">
    <h3>Resultados · <bdi>{query.term}</bdi></h3>
    <p>Saltos ±{query.minSkip} a ±{query.maxSkip} · {query.trials} mezclas por texto · semilla {query.seed}</p>
    {rows.map(row => {
      const { rate, mean, tail } = summarize(row)
      return <article key={row.id} className={row.role === 'control' ? 'lib-control' : ''}>
        <div className="lib-row">
          <div>
            <small>{row.role === 'control' ? 'Control literario' : row.role === 'local' ? 'Archivo local' : 'Texto de estudio'}</small>
            <h4>{row.title}</h4>
            <span>{number.format(row.length)} letras</span>
          </div>
          <dl>
            <div><dt>Hallazgos</dt><dd>{number.format(row.count)}</dd></div>
            <div><dt>Por millón</dt><dd>{rate === null ? '—' : number.format(rate)}</dd></div>
            <div><dt>Media al azar</dt><dd>{mean === null ? '—' : number.format(mean)}</dd></div>
            <div><dt>Cola empírica</dt><dd>{tail === null ? '—' : number.format(tail * 100) + ' %'}</dd></div>
          </dl>
        </div>
        {!row.opportunities && <p>El texto es demasiado corto para estos saltos.</p>}
        <details>
          <summary>Posiciones y cálculo · {row.engine === 'webgpu' ? 'WebGPU' : 'CPU'}</summary>
          {row.hits.length > 0 && <>
            <p>Primeras {row.hits.length} coincidencias: posición inicial / salto con signo.</p>
            <ol>{row.hits.map(hit => <li key={hit.position + '/' + hit.step}>
              {number.format(hit.position)} / {hit.step > 0 ? '+' : ''}{hit.step}
            </li>)}</ol>
          </>}
          <p>{number.format(row.opportunities)} inicios posibles · CPU {number.format(row.cpuMs ?? 0)} ms
            {row.gpuMs !== undefined && ' · WebGPU ' + number.format(row.gpuMs) + ' ms'} (prueba inicial). {row.reason}</p>
          {row.controls.length > 0 && <p>Recuentos de las mezclas: {row.controls.join(', ')}</p>}
          <p>SHA-256 del archivo: <code>{row.sha256}</code></p>
        </details>
      </article>
    })}
    <p>La tasa mide coincidencias por millón de inicios posibles en ambos sentidos. La media indica cuántas hubo al mezclar las letras.
      La cola es la fracción de mezclas que igualó o superó el recuento, sumando uno al numerador y al denominador.
      No demuestra una predicción ni corrige por búsquedas múltiples.</p>
  </section>
}

export default function LibraryLab({ active = true }: { active?: boolean }) {
  const [catalog, setCatalog] = useState<Book[]>([])
  const [local, setLocal] = useState<Book[]>([])
  const [lang, setLang] = useState<Alphabet>('he')
  const [selected, setSelected] = useState(['torah-wlc', 'isaiah', 'gita', 'dhammapada'])
  const [query, setQuery] = useState(initial)
  const [equal, setEqual] = useState(false)
  const [reading, setReading] = useState(false)
  const [progress, setProgress] = useState('')
  const [error, setError] = useState('')
  const [result, setResult] = useState<{ rows: Row[]; query: CompareQuery }>()
  const worker = useRef<Worker | null>(null)
  const drafts = useRef({ ...defaults })
  const results = useRef<HTMLDivElement>(null)

  // Keep drafts in this tab only. Invalidate callbacks before hiding the panel.
  useLayoutEffect(() => {
    if (!active && worker.current) stop()
  }, [active])

  useEffect(() => {
    if (result) {
      results.current?.focus({ preventScroll: true })
      results.current?.scrollIntoView({ block: 'start' })
    }
  }, [result])

  useEffect(() => {
    const request = new AbortController()
    fetch('/library/catalog.json', { signal: request.signal, credentials: 'omit' })
      .then(response => response.json()).then(parseCatalog)
      .then(data => { if (!request.signal.aborted) setCatalog(data) })
      .catch(() => { if (!request.signal.aborted) setError('No se pudo leer el catálogo. Recarga la página o usa un archivo local.') })
    return () => {
      request.abort()
      worker.current?.terminate()
      worker.current = null
    }
  }, [])

  const books = [...catalog, ...local].filter(book => book.lang === lang)
  const chosen = books.filter(book => selected.includes(book.id))
  function reset() {
    setResult(undefined)
    setError('')
  }

  function switchAlphabet(next: Alphabet) {
    if (lang === next) return
    reset()
    drafts.current[lang] = query.term
    setLang(next)
    const term = drafts.current[next]
    setQuery(current => ({ ...current, term }))
  }

  async function addFile(file: File) {
    reset()
    setReading(true)
    try {
      const book = await readLocal(file)
      if (!local.some(item => item.id === book.id)) setLocal([...local, book])
      switchAlphabet(book.lang)
      if (!selected.includes(book.id)) setSelected([...selected, book.id])
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo abrir el archivo.')
    } finally {
      setReading(false)
    }
  }

  function stop() {
    worker.current?.terminate()
    worker.current = null
    setProgress('')
  }

  function submit(event: FormEvent) {
    event.preventDefault()
    if (worker.current || reading) return
    reset()
    try {
      const run = createRun(chosen, query, equal)
      const job = new Worker(new URL('../lib/library.worker.ts', import.meta.url), { type: 'module' })
      worker.current = job
      setProgress('Preparando la comparación…')
      job.onmessage = ({ data }: MessageEvent<Update>) => {
        if (worker.current !== job) return
        if ('progress' in data) return setProgress('Analizando: ' + data.progress + '…')
        stop()
        if ('error' in data) return setError(data.error)
        setResult({ rows: data.rows, query: run.query })
      }
      job.onerror = () => {
        if (worker.current !== job) return
        stop()
        setError('Se interrumpió el cálculo. Prueba con menos saltos o desactiva WebGPU.')
      }
      job.postMessage(run)
    } catch (e) {
      stop()
      setError(e instanceof Error ? e.message : 'No se pudo iniciar el cálculo.')
    }
  }

  function entry(book: Book) {
    const active = selected.includes(book.id)
    return <div key={book.id} className={'lib-book' + (active ? ' checked' : '')}>
      <label><input type="checkbox" checked={active} onChange={() =>
        setSelected(active ? selected.filter(id => id !== book.id) : [...selected, book.id])} />
        <span>{book.title}<small>{number.format(book.length)} letras</small></span>
      </label>
      {book.source
        ? <a href={book.source} target="_blank" rel="noreferrer" title={book.edition} aria-label={'Fuente: ' + book.title}>Fuente ↗</a>
        : <button type="button" onClick={() => {
            reset()
            setSelected(selected.filter(id => id !== book.id))
            setLocal(local.filter(item => item.id !== book.id))
          }}>Quitar</button>}
    </div>
  }

  return <div className="lib">
    <div className="lib-heading">
      <div><small>Biblioteca · Laboratorio de secuencias</small><h2>Comparar textos</h2></div>
      <p>Busca el mismo término en varias ediciones. Las posiciones se cuentan desde 1 en cada texto. El buscador original permanece en Explorar.</p>
    </div>
    <form onSubmit={submit} onChange={reset}>
      <fieldset disabled={!!progress || reading} className="lib-shelf">
        <legend>01 · Textos</legend>
        <div className="lib-tabs">
          <button type="button" aria-pressed={lang === 'he'} onClick={() => switchAlphabet('he')}>Hebreo</button>
          <button type="button" aria-pressed={lang === 'en'} onClick={() => switchAlphabet('en')}>Latino · inglés</button>
        </div>
        <p>{lang === 'he' ? 'Códice de Leningrado · Open Scriptures. Se unifican las formas finales.'
          : 'Traducciones inglesas de Arnold y Müller. Para comparar, usa la misma lengua en todos los textos.'}</p>
        <div className="lib-books">{books.filter(b => b.role !== 'control').map(entry)}</div>
        {lang === 'en'
          ? <section className="lib-control"><h4>Control literario</h4>{books.filter(b => b.role === 'control').map(entry)}
              <p>Novela de Herman Melville. Se analiza por separado, nunca como texto religioso.</p></section>
          : <p>Para comparar la edición original, abre <strong>install/DATOS/BIBLIA/PENTA.H</strong>. Para usar Moby-Dick, elige el alfabeto latino.</p>}
        <label className="lib-file">Añadir TXT local o PENTA.H
          <input type="file" accept=".txt,.h" disabled={local.length >= 5} onChange={e => {
            const file = e.target.files?.[0]
            e.target.value = ''
            if (file) void addFile(file)
          }} />
        </label>
        <p>Solo en esta pestaña, sin subir archivos. Hasta 5 archivos, 5 MiB y 1.500.000 letras por texto. TXT en UTF-8.</p>
      </fieldset>
      <div className="lib-options">
        <fieldset disabled={!!progress || reading}>
          <legend>02 · Búsqueda en ambos sentidos</legend>
          <label>Término
            <input type="text" required autoComplete="off" maxLength={100} dir={lang === 'he' ? 'rtl' : 'ltr'}
              value={query.term} onChange={e => setQuery({ ...query, term: e.target.value })} />
          </label>
          <div className="lib-pair">
            <label>Salto mínimo<input type="number" required min={1} max={10000} value={query.minSkip || ''}
              onChange={e => setQuery({ ...query, minSkip: +e.target.value })} /></label>
            <label>Salto máximo<input type="number" required min={1} max={10000} value={query.maxSkip || ''}
              onChange={e => setQuery({ ...query, maxSkip: +e.target.value })} /></label>
          </div>
          <p>3–25 letras · hasta 200 saltos consecutivos. Se cuentan todos los inicios, sin el filtro de matriz de Explorar.</p>
          <label>Mezclas aleatorias por texto
            <select value={query.trials} onChange={e => setQuery({ ...query, trials: +e.target.value })}>
              {[0, 9, 19, 99].map(n => <option key={n} value={n}>{n || 'Sin mezclas'}</option>)}
            </select>
          </label>
          <label><input type="checkbox" checked={equal} onChange={e => setEqual(e.target.checked)} />
            Recortar cada texto a la longitud del más corto</label>
          <label><input type="checkbox" checked={query.gpu} disabled={!query.trials}
            onChange={e => setQuery({ ...query, gpu: e.target.checked })} />Probar WebGPU para las mezclas</label>
          <p>El cálculo usa la GPU solo si reproduce el recuento de la CPU en menos tiempo.</p>
        </fieldset>
        {progress ? <button key="cancel" className="btn-secondary" type="button" onClick={event => {
          event.preventDefault()
          stop()
        }}>Cancelar cálculo</button>
          : <button key="submit" type="submit" className="btn-primary" disabled={reading || !chosen.length}>
              {chosen.length === 1 ? 'Analizar 1 texto' : 'Comparar ' + chosen.length + ' textos'}</button>}
        <p role="status">{reading ? 'Verificando archivo…' : progress}</p>
        {error && <p role="alert">{error}</p>}
      </div>
    </form>
    <div className="lib-output" tabIndex={-1} ref={results} aria-live="polite">{result && <Report {...result} />}</div>
  </div>
}
