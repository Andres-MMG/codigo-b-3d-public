import { useEffect, useMemo, useRef, useState } from 'react'
import { type SearchResponse, useStore } from '../store'
import { queryStudy } from '../lib/study'
import { filterFindings, normalizeLabel, type Finding, type ScanMode, type ScanPage, type Source } from '../lib/discovery'
import { automaticPages, completePage, languageNames, readingLabel, refreshPage } from '../lib/autoDiscovery'
import { useReadings } from '../lib/useReadings'
import { notifyHistoryChange, readScans, saveScan } from '../lib/journal'
import './discovery.css'
import WordMatches from './WordMatches'
import { isVideoExample } from '../lib/searchExamples'

interface Props {
  response: SearchResponse
  page: number
  onPick: (item: Finding, page: number) => void
}

function scanKey(page: number, mode: ScanMode, minimum: number) {
  return [page, mode, minimum].join(':')
}

export default function DiscoveryPanel({ response, page, onPick }: Props) {
  const run = useStore(state => state.activeHistoryId)
  const restored = useStore(state => state.discoveryView)
  const { readings, failed } = useReadings()
  const cache = useRef(new Map<string, ScanPage>())
  const [pages, setPages] = useState<ScanPage[]>([])
  const [mode, setMode] = useState<ScanMode>(restored?.mode ?? 'adjacent')
  const [minimum, setMinimum] = useState<3 | 4>(restored?.minimum ?? 4)
  const [scope, setScope] = useState<'page' | 'all'>('page')
  const [source, setSource] = useState<Source>(restored?.filter ? 'any' : 'hebrew')
  const [filter, setFilter] = useState(restored?.filter ?? '')
  const [onlyCrossing, setCrossing] = useState(false)
  const [translated, setTranslated] = useState(false)
  const [limit, setLimit] = useState(30)
  const [error, setError] = useState('')
  const [ready, setReady] = useState(false)
  const [progress, setProgress] = useState('')
  const [paused, setPaused] = useState(false)
  const [retry, setRetry] = useState(0)
  const { results } = response
  const scans = useMemo(() => pages.filter(scan => scan.mode === mode && scan.minimum === minimum
    && (scope === 'all' || scan.page === page)).sort((a, b) => a.page - b.page)
    .map(scan => refreshPage(scan, readings)), [pages, mode, minimum, scope, page, readings])
  const findings = useMemo(() => filterFindings(scans, filter, onlyCrossing, translated, source),
    [scans, filter, onlyCrossing, translated, source])
  const total = scope === 'all' ? results.length : 1
  const done = total === scans.length && scans.every(scan => scan.suggestions !== undefined)

  useEffect(() => {
    let current = true
    const stored = run ? readScans(run) : Promise.resolve([])
    void stored.then(saved => {
      if (!current) return
      cache.current = new Map(saved.map(s => [scanKey(s.page, s.mode, s.minimum), s]))
      setPages(saved)
      setReady(true)
    }).catch(() => {
      if (current) setError('No se pudieron leer los hallazgos guardados. Recarga antes de volver a analizar.')
    })
    return () => { current = false }
  }, [run])

  useEffect(() => {
    if (!ready) return
    const controller = new AbortController()
    const { signal } = controller
    const queue = scope === 'all' ? results.map((_, i) => i) : automaticPages(page, results.length, mode)
    const stored = cache.current
    // The visible page has priority. Larger collections require explicit selection of all pages.
    async function analyze() {
      await Promise.resolve()
      if (signal.aborted) return
      setProgress('')
      setError('')
      if (paused) return
      let changed = false
      let unavailable = 0
      try {
        for (const index of queue) {
          const key = scanKey(index, mode, minimum)
          const previous = stored.get(key)
          if (previous?.suggestions) continue
          signal.throwIfAborted()
          setProgress('Analizando matriz ' + (index + 1) + ' de ' + results.length)
          const result = results[index]
          const window = { position: result.startPosition, distance: result.skip, length: result.letterPositions.length }
          let data
          try {
            data = await completePage(previous, path => queryStudy(path, { window, mode, minimum }, signal))
          } catch (cause) {
            if (cause instanceof Error && cause.message.includes('ventana excede')) {
              unavailable++
              continue
            }
            throw cause
          }
          signal.throwIfAborted()
          const scan = { ...data, page: index, mode, minimum, run: run ?? '' }
          if (run) {
            try { await saveScan(scan) } catch {
              throw new Error('No se pudo guardar la matriz. Se detuvo el análisis. Respalda el historial.')
            }
            changed = true
          }
          stored.set(key, scan)
          // Keep a completed save visible if the user pauses during the transaction.
          setPages([...stored.values()])
        }
        if (!signal.aborted && unavailable) setError('Matrices no disponibles: ' + unavailable + '. Análisis parcial.')
      } catch (cause) {
        if (!signal.aborted) setError(cause instanceof Error ? cause.message : 'No se pudo completar el análisis.')
      } finally {
        if (changed) notifyHistoryChange()
        if (!signal.aborted) setProgress('')
      }
    }
    void analyze()
    return () => controller.abort()
  }, [ready, run, mode, minimum, page, scope, results, paused, retry])

  const count = scans.reduce((n, scan) => n + scan.items.length, 0)
  const crossed = scans.reduce((n, scan) => n + scan.items.filter(item => item.crossings.length).length, 0)
  const fragments = scans.reduce((n, scan) => n + scan.items.filter(item => item.fragment).length, 0)
  const glosses = scans.reduce((n, scan) => n + scan.items.filter(item => item.gloss && !item.fragment).length, 0)
  const extra = scans.flatMap(scan => scan.suggestions ?? [])
  const unique = new Set(findings.map(({item}) => item.label ?? normalizeLabel(item.word))).size
  const visibleFragments = findings.filter(({item}) => item.fragment).length
  const pickSource = (s: Source) => { setSource(s); setLimit(30); setTranslated(false) }

  return <section className="discover no-print" aria-label="Descubrir palabras">
    <header><h3>Diccionario</h3><span>{scans.length} de {total} matrices analizadas</span></header>
    <details className="scan-settings">
      <summary>{scope === 'page' ? 'Esta hoja' : 'Todas las hojas'} · {mode === 'adjacent' ? 'Contiguas' : 'Salto variable'} · {minimum}+ letras</summary>
      <div className="discovery-row">
        <select aria-label="Matrices a explorar" value={scope}
          onChange={e => { setScope(e.target.value as typeof scope); setPaused(false) }}>
          <option value="page">Esta matriz · {page + 1}</option>
          <option value="all">Todas las devueltas · {results.length}</option>
        </select>
        <select aria-label="Método de descubrimiento" value={mode}
          onChange={e => { setMode(e.target.value as ScanMode); setPaused(false) }}>
          <option value="adjacent">Contiguas · 8 direcciones</option>
          <option value="stride">Salto variable · primera por palabra</option>
        </select>
        <select aria-label="Mínimo de letras" value={minimum}
          onChange={e => { setMinimum(Number(e.target.value) as 3 | 4); setPaused(false) }}>
          <option value="4">4+ letras</option><option value="3">3+ letras</option>
        </select>
      </div>
    </details>
    {progress ? <button type="button" className="btn-secondary" onClick={() => setPaused(true)}>Detener</button>
      : (paused || (!done && error)) && <button type="button" className="btn-primary" disabled={!ready}
        onClick={() => { setPaused(false); setRetry(n => n + 1) }}>Continuar análisis</button>}
    {progress && <p role="status">{progress} · Se guarda cada página completada.</p>}
    {!run && <p role="alert">Sin archivo local. Los hallazgos de esta sesión no se guardarán.</p>}
    {error && <p role="alert">{error}</p>}
    {failed && <p role="alert">No se pudo actualizar el diccionario. Se conservan las lecturas anteriores.</p>}
    {scope === 'page' && (mode === 'stride' || results.length > 32) &&
      <p>Análisis automático al abrir cada página. Selecciona «Todas las devueltas» para analizar el conjunto.</p>}
    {!!scans.length && <>
      <details className="scan-info">
        <summary>Recuento y criterios de lectura</summary>
        <div className="discovery-totals">
          <span><b>{count.toLocaleString('es-CL')}</b> apariciones hebreas</span>
          <span><b>{crossed.toLocaleString('es-CL')}</b> cruzan la principal</span>
          <span><b>{glosses.toLocaleString('es-CL')}</b> con traducción</span>
          {!!fragments && <span><b>{fragments}</b> fragmentos</span>}
        </div>
        <p>{source === 'book' ? 'Vocabulario seleccionado de Salmos 23, Proverbios 1 e Isaías 2. La matriz sigue siendo del Pentateuco.'
          : 'Español, inglés y siglas: coincidencias por transcripción latina estándar, no traducciones. Varias palabras pueden dar las mismas letras.'}</p>
      </details>
      <div className="term-sources" role="group" aria-label="Tipo de hallazgo">
        <button type="button" aria-pressed={source === 'hebrew'} onClick={() => pickSource('hebrew')}>Hebreo</button>
        {(Object.keys(languageNames) as (keyof typeof languageNames)[]).map(lang =>
          <button key={lang} type="button" aria-pressed={source === lang} onClick={() => pickSource(lang)}>
            {lang === 'sigla' ? 'Siglas' : languageNames[lang]} · {extra.filter(hit => hit.language === lang).length}
          </button>)}
        <button type="button" aria-pressed={source === 'any'} onClick={() => pickSource('any')}>Todos</button>
      </div>
      <div className="discovery-row">
        <input type="search" aria-label="Filtrar palabras descubiertas" placeholder="Buscar letras o filtrar" value={filter}
          onChange={e => { setFilter(e.target.value); setLimit(30); if (source === 'hebrew') setSource('any') }} />
        <label><input type="checkbox" checked={onlyCrossing} onChange={e => setCrossing(e.target.checked)} /> Solo cruces</label>
        {(source === 'hebrew' || source === 'any') &&
          <label><input type="checkbox" checked={translated} onChange={e => { setTranslated(e.target.checked); setLimit(30) }} /> Ocultar sin traducción</label>}
      </div>
      <p>{findings.length.toLocaleString('es-CL')} {findings.length === 1 ? 'aparición' : 'apariciones'} · {unique.toLocaleString('es-CL')} {unique === 1 ? 'término' : 'términos distintos'}
        {visibleFragments > 0 && ' · ' + visibleFragments + ' apariciones de fragmentos'}.
        {findings.length ? ' Selecciona una fila para añadirla a la hoja.' : ''}</p>
    </>}
    <div className="word-list" key={[filter, source, page, mode, minimum, scope, onlyCrossing, translated].join(':')}>
      {(filter || scope === 'all' || isVideoExample(response.results[0].pattern)) &&
        <WordMatches response={response} sheet={scope === 'page' ? page : null} filter={filter} />}
      {findings.slice(0, limit).map(({ item, page: at }) =>
        <button type="button" className="word-row" key={[at,item.word,item.language,item.label,...item.cells].join('-')} onClick={() => onPick(item, at)}>
          <bdi lang="he" dir="rtl">{item.word}</bdi>
          <span>{readingLabel(item) ?? <i>{item.baseHint ? 'Posible base: ' + item.baseHint : 'Sin traducción local'}</i>}</span>
          <small>Pág. {at + 1} · {item.cells[0]}</small>
          {item.crossings.length ? <strong>Cruza · {item.crossings.join(', ')}</strong> : <small>Sin cruce</small>}
        </button>)}
      {findings.length > limit && <button className="btn-secondary" onClick={() => setLimit(n => n + 30)}>Mostrar más</button>}
    </div>
    <p>Fila:columna desde 0. Las traducciones son orientativas. En los fragmentos se explica la forma completa del lector, no las letras aisladas.</p>
  </section>
}
