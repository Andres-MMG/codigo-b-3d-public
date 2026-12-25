import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react'
import { useStore, type SearchResponse } from '../store'
import { encodeAssociations } from '../lib/history'
import { notifyHistoryChange, updateEntry } from '../lib/journal'
import {
  bindsToPrimary, commonSheets, displayedTerms, matchingFindings, originalRow, stackScene, toggleMark,
  type StackData, type StackFinding,
} from '../lib/matrixStack'
import { requestStack } from '../lib/stackRequest'
import { STACK_CAMERA, stackColor, type Camera } from '../lib/volumeProjection'
import VolumeCanvas from './VolumeCanvas'
import StackCameraControls from './StackCameraControls'
import SearchExamples from './SearchExamples'
import HebrewDate from './HebrewDate'
import DateList, { type DateSelection } from './DateList'
import type { PrimarySearch } from '../lib/searchExamples'
import './stack.css'
import WordMatches from './WordMatches'
import { mergePins, stackTerms, type WordSource } from '../lib/wordPins'
import { rememberLayers } from '../lib/suggestionBatch'
import { locateWord } from '../lib/useReferenceWords'
import { dateMatches } from '../lib/dateMatches'
import { convertDate, yearLetters } from '../lib/hebrewDate'
import { normalizeLabel } from '../lib/discovery'
import { stackReading } from '../lib/passageReading'
import { StackPassage } from './PassagePanel'
import GeometryLab from './GeometryLab'
import { useSheetBook } from '../lib/useSheetBook'
import { LifeStage } from '../lib/lifeStage'

const frontView: Camera = { ...STACK_CAMERA, yaw: 0, pitch: 0, orthographic: true }
const ink = (term: number) => ({ '--word': stackColor(term) } as CSSProperties)
const message = (error: unknown) => error instanceof Error ? error.message : 'No se pudieron leer las hojas.'
const num = (value: number) => value.toLocaleString('es-CL')

type StackProps = { search: PrimarySearch; openLab: () => void }

export default function MatrixStack({ search, openLab }: StackProps) {
  const { searchResponse: response, responseVersion, isLoading, error, setError } = useStore()
  const current = response?.results[0]?.pattern ?? ''
  const [primary, setPrimary] = useState(current || (response ? '' : 'BITCOIN'))
  const [notice, setNotice] = useState('')
  return <div className="v-lab stack">
    <form className="stack-head" onSubmit={event => {
      event.preventDefault()
      const value = primary.trim()
      if (value && current === value) { setError(null); setNotice('Ya se muestran las hojas de esta búsqueda.') }
      else if (value) { setNotice(''); search(value) }
    }}>
      <h2>ELS-3D</h2>
      <input aria-label="Palabra principal" name="primary" value={primary}
        dir="auto" required maxLength={100} placeholder="Palabra principal"
        onChange={event => { setPrimary(event.target.value); setNotice(''); setError(null) }} />
      <button className="v-run" disabled={isLoading}>{isLoading ? 'Buscando…' : 'Buscar'}</button>
      <span>Nueva búsqueda: estándar · Ambos sentidos · 1–10.000</span>
      <button type="button" className="stack-lab" onClick={openLab}>Volumen experimental ↗</button>
    </form>
    {notice && <p role="status">{notice}</p>}
    {error && <p className="stack-feedback" role="alert">{error}
      {response?.results.length ? ' Se siguen mostrando las hojas de la búsqueda anterior.' : ''}</p>}
    {!response && !isLoading
      ? <><p className="stack-first-use" role="status">Para ver su primera matriz 3D, escriba una palabra y presione Buscar.</p>
        <SearchExamples volume search={shortcut => {
          setPrimary(typeof shortcut === 'string' ? shortcut : shortcut.pattern)
          setNotice('')
          search(shortcut)
        }} /></>
      : response?.results.length
      ? <StackLoader key={responseVersion} response={response} />
      : <div className="stack-intro" role="status">
          <h3>{isLoading ? 'Buscando la palabra principal…' : (response
            ? 'Sin hojas para esta búsqueda' : 'Una coincidencia, una hoja')}</h3>
          {!isLoading && <p>{response ? 'No se agregaron matrices.' : 'Busque una palabra o abra una consulta guardada en Explorar. Cada hoja conservará su matriz completa.'}</p>}
        </div>}
  </div>
}

function StackLoader({ response }: { response: SearchResponse }) {
  const responseVersion = useStore(state => state.responseVersion)
  const [data, setData] = useState<StackData>()
  const [error, setError] = useState('')
  const [retry, setRetry] = useState(0)
  useEffect(() => {
    const controller = new AbortController()
    const { signal } = controller
    const expected = { searchResponse: response, responseVersion }
    const current = () => bindsToPrimary(useStore.getState(), expected, signal)
    // Defer one turn so a discarded mount never starts a second matrix scan.
    const timer = window.setTimeout(() => {
      requestStack(response, signal).then(result => {
        if (!current()) return
        rememberLayers(response.results, result.layers)
        setData(result)
      }).catch(reason => { if (current()) setError(message(reason)) })
    }, 0)
    return () => { window.clearTimeout(timer); controller.abort() }
  }, [response, responseVersion, retry])
  if (!data) return <div className="stack-intro" role="status">
    <p>{error || 'Leyendo las ' + response.results.length + ' matrices originales…'}</p>
    {error && response.results.length <= 64 && <button onClick={() => { setError(''); setRetry(i => i + 1) }}>Reintentar</button>}
  </div>
  return <StackViewer data={data} response={response} />
}

function StackSearch({ response, layers, sheet, between, filter, change, onMarked, browsing, closeDates, pinColors }: {
  response: SearchResponse; layers: StackData['layers']; sheet: number | null; between: boolean
  filter: string; change: (text: string) => void; onMarked: () => void
  browsing: boolean; closeDates: () => void
  pinColors: Map<string, string>
}) {
  const [pending, setPending] = useState(false)
  const [notice, setNotice] = useState('')
  const [selection, setSelection] = useState<DateSelection>()
  const request = useRef<AbortController | null>(null)
  const input = useRef<HTMLInputElement>(null)
  const responseVersion = useStore(state => state.responseVersion)
  useEffect(() => () => request.current?.abort(), [])

  async function find(term: string, year?: number) {
    if (!term || pending) return
    const controller = new AbortController()
    request.current = controller
    const expected = { searchResponse: response, responseVersion }
    const current = () => bindsToPrimary(useStore.getState(), expected, controller.signal)
    setPending(true)
    setNotice('')
    try {
      const source: WordSource = year ? { term, origin: 'Año', meaning: year + ' · solo año' } : { term, origin: 'Tu búsqueda' }
      const { pins, matches } = await locateWord(response, sheet, source, controller.signal)
      if (!current()) return
      useStore.getState().addPins(pins, true)
      if (browsing && year) setSelection({ label: 'Año hebreo ' + year, pins })
      const scope = sheet === null ? 'todas las hojas' : 'hoja ' + (sheet + 1)
      setNotice(term + ' · ' + pins.length + ' recorridos en ' + scope +
        (matches.unavailable ? ' · Hay hojas no disponibles.' : ''))
      if (pins.length) onMarked()
      const id = useStore.getState().activeHistoryId
      if (!id) return
      const saved = {
        id: crypto.randomUUID(), savedAt: new Date().toISOString(), term,
        language: /[א-ת]/u.test(term) ? 'hebrew' as const : 'latin' as const,
        selectedResultIndex: matches.indices[0] ?? sheet ?? 0,
        data: encodeAssociations(matches),
      }
      await updateEntry(id, entry => ({ ...entry, associations: [saved, ...entry.associations] }))
        .then(notifyHistoryChange).catch(() => {
          if (current()) setNotice('No se guardó la búsqueda en el historial local.')
        })
    } catch (error) {
      if (current()) setNotice(message(error))
    } finally {
      if (current()) { setPending(false); input.current?.focus() }
    }
  }

  async function scanDates(from: string, to: string, evening: boolean) {
    const controller = new AbortController()
    request.current = controller
    const expected = { searchResponse: response, responseVersion }
    const current = () => bindsToPrimary(useStore.getState(), expected, controller.signal)
    setPending(true)
    setNotice('')
    try {
      let pins = dateMatches(layers, sheet, from, to, evening)
      const first = convertDate(from, evening)!
      const last = convertDate(to || from, evening)!
      let incomplete = false
      // Same variable-skip year matches as an explicit search, never one request per day.
      for (let y = first.year; y <= last.year; y++) {
        const term = yearLetters(y)
        if (term.length < 3) continue
        try {
          const result = await locateWord(response, sheet, {
            term, origin: 'Año', meaning: y + ' · solo año',
          }, controller.signal)
          pins = mergePins(pins, result.pins)
          incomplete ||= result.unavailable > 0
        } catch {
          incomplete = true
        }
        if (!current()) return
      }
      const dates = pins.filter(pin => pin.origin === 'Fecha').length
      useStore.getState().addPins(pins, true)
      if (browsing) {
        const civil = (iso: string) => iso.split('-').reverse().join('/')
        setSelection({ label: civil(from) + (to ? ' – ' + civil(to) : '') + (evening ? ' · al anochecer' : ''), pins })
      }
      onMarked()
      setNotice('Fechas completas: ' + dates + ' · Recorridos de año: ' + (pins.length - dates) +
        (incomplete ? ' · Búsqueda de años incompleta.' : ''))
    } catch (error) {
      if (current()) setNotice(message(error))
    } finally {
      if (current()) setPending(false)
    }
  }

  const calendar = <HebrewDate disabled={pending} onUse={(term, year) => void find(term, year)}
    onRange={scanDates} label={browsing ? 'Buscar día o intervalo' : 'Fechas'} />
  if (browsing) return <>
    <div className="date-toolbar">
      {calendar}
      <button type="button" onClick={closeDates}>Ver palabras</button>
    </div>
    {(pending || notice) && <p role="status">{pending ? 'Buscando fechas…' : notice}</p>}
    <DateList key={selection?.label} layers={layers} sheet={sheet} selection={selection} colors={pinColors}
      reset={() => { setSelection(undefined); setNotice('') }} />
  </>

  return <>
    <form className="stack-terms" onSubmit={event => {
      event.preventDefault()
      void find(filter.trim().toUpperCase())
    }}>
      <input ref={input} className="stack-filter" type="search" value={filter} readOnly={pending}
        aria-label={between ? 'Filtrar entre hojas' : 'Buscar o filtrar palabras'} dir="auto" maxLength={100}
        placeholder={between ? 'Filtrar entre hojas' : 'Palabra, sigla o traducción'}
        onChange={event => { setNotice(''); change(event.target.value) }} />
      <button type="submit" className="v-run" disabled={pending || !filter.trim()}>
        {pending ? 'Buscando…' : 'Añadir'}</button>
      {calendar}
    </form>
    <p role="status">{notice || (between ? 'Filtra entre hojas. Añadir busca la palabra dentro de cada hoja.' :
      'Escribe para filtrar. Pulsa Enter para añadir sin borrar lo anterior.')}</p>
  </>
}

function range(item: StackFinding, compact = false) {
  const a = item.cells[0][0] + 1
  const b = item.cells[item.cells.length - 1][0] + 1
  const prefix = compact ? 'H' : a === b ? 'Hoja ' : 'Hojas '
  return prefix + (a === b ? a : a + ' → ' + b)
}

function StackViewer({ data, response }: { data: StackData; response: SearchResponse }) {
  const { layers, findings, counts } = data
  const pins = useStore(state => state.wordPins)
  const overlays = useMemo(() => displayedTerms(layers, stackTerms(pins)), [layers, pins])
  const terms = overlays.filter(term => term.paths.length)
  const pinColors = useMemo(() => new Map(overlays.map((item, i) => [normalizeLabel(item.term), stackColor(i + 1)])), [overlays])
  const [sheet, setSheet] = useState<number | null>(null)
  const [lifeStage, setLifeStage] = useState<HTMLDivElement | null>(null)
  const [detail, setDetail] = useState(false)
  const [camera, setCamera] = useState(STACK_CAMERA)
  const [flat, setFlat] = useState(frontView)
  const [between, setBetween] = useState(false)
  const [browsing, setBrowsing] = useState(false)
  const [geometry, setGeometry] = useState(false)
  const [crosses, setCrosses] = useState(true)
  const [translated, setTranslated] = useState(false)
  const [hover, setHover] = useState<StackFinding>()
  const [marks, setMarks] = useState(() => new Map<StackFinding, number>())
  const [filter, setFilter] = useState('')
  const [limit, setLimit] = useState(40)
  const only = detail ? sheet : null
  const marked = [...marks.keys()]
  const passage = useMemo(() => stackReading(layers, overlays, [...marks.keys()], sheet),
    [layers, overlays, marks, sheet])
  const catalogue = useSheetBook(response.results[passage.sheet], layers[passage.sheet], passage.sheet)
  const lastVisible = (only === null ? marked : marked.filter(item => item.cells.some(([z]) => z === only))).at(-1)
  const chosen = hover ?? lastVisible
  const active = sheet === null ? undefined : layers[sheet]
  const flipped = layers.flatMap((layer, z) => layer.flipped ? [z + 1] : [])
  const colors = useMemo(() => new Map(findings.map((item, i) => [item, i + 10000])), [findings])
  const matching = useMemo(() => matchingFindings(findings, between, crosses, sheet, translated),
    [findings, between, crosses, sheet, translated])
  const paths = useMemo(() => {
    const query = filter.trim().toLocaleLowerCase('es')
    return query ? matching.filter(({ word, gloss }) => word.includes(query) || gloss?.toLocaleLowerCase('es').includes(query)) : matching
  }, [matching, filter])
  const scene = useMemo(() => stackScene(layers, overlays, only, hover, hover && colors.get(hover), marks),
    [layers, overlays, only, hover, colors, marks])
  const common = [...new Set(commonSheets(terms))]
  const globalCount = between ? (crosses ? counts.betweenCrossings : counts.between)
    : (crosses ? counts.withinCrossings : counts.within)
  const count = active && !between ? (crosses ? active.withinCrossings : active.within) : globalCount
  const partialList = findings.length < counts.within + counts.between
  const main = response.results[sheet ?? 0]
  function resetFocus() { setHover(undefined); setLimit(40) }
  function focusViewer() {
    const viewer = document.getElementById('primary-3d-viewer')
    viewer?.scrollIntoView({ block: 'center' })
    window.requestAnimationFrame(() => viewer?.focus({ preventScroll: true }))
  }
  function toggle(item: StackFinding) {
    setMarks(current => toggleMark(current, item, colors.get(item)!))
    setHover(undefined)
  }
  function show(z: number | null) {
    resetFocus()
    setSheet(z)
    if (z === null) setDetail(false)
  }
  function toggleDetail() {
    resetFocus()
    if (!detail) { setBetween(false); setFlat(frontView) }
    setDetail(!detail)
  }
  const scope = sheet === null ? 'Todas las hojas' : 'Hoja ' + (sheet + 1)
  return <>
    <div className="stack-navigation">
      <div className="stack-pages" aria-label="Hojas de resultados">
        <button aria-pressed={sheet === null} onClick={() => show(null)}>Todas · {layers.length}</button>
        {layers.map((layer, z) => <button key={z} aria-pressed={sheet === z} data-common={common.includes(z)}
          data-flipped={layer.flipped}
          title={'Hoja ' + (z + 1) + ' · Salto ' + num(layer.skip) + (layer.flipped ? ' · Filas invertidas' : '')}
          onClick={() => show(z)}>{z + 1}</button>)}
        {active && <button aria-pressed={detail} onClick={toggleDetail}>{detail ? 'Volver a 3D' : 'Vista en plano'}</button>}
        <span>{response.meta.partial || response.meta.truncated ? 'Búsqueda parcial · ' : ''}31 filas × 41 columnas</span>
      </div>
      <button className="geo-launch" type="button" aria-expanded={geometry} aria-controls="geometry-lab"
        onClick={() => setGeometry(!geometry)}>Laboratorio 3D</button>
      <button className="viewer-jump" type="button" aria-controls="primary-3d-viewer" onClick={focusViewer}>Ir a vista 3D</button>
      <button className="browse-dates" type="button" aria-pressed={browsing} aria-controls="stack-sidebar"
        onClick={() => { resetFocus(); setBetween(false); setBrowsing(!browsing) }}>
        <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
          <rect x="3" y="5" width="18" height="16" rx="3" /><path d="M7 3v4m10-4v4M3 10h18M8 15h2m4 0h2" />
        </svg>
        Ver fechas
      </button>
    </div>
    {geometry && <GeometryLab layers={layers} terms={overlays} marks={marks} primary={main.pattern} />}
    <LifeStage.Provider value={lifeStage}>
      <StackPassage catalogue={catalogue} key={passage.sheet} result={response.results[passage.sheet]}
        grid={layers[passage.sheet]} sheet={passage.sheet} marks={passage.marks} />
    </LifeStage.Provider>
    <div className="v-board" onKeyDown={e => { if (e.key === 'Escape') resetFocus() }}>
      <div ref={setLifeStage} className="v-stage" data-isolated={only !== null}>
        <VolumeCanvas stack light={catalogue.light} activeSheet={sheet ?? undefined} scene={scene} camera={detail ? flat : camera}
          id="primary-3d-viewer" resetCamera={detail ? frontView : STACK_CAMERA} onCamera={detail ? setFlat : setCamera} />
        <div className="v-overlay">
          <span>{sheet === null ? layers.length + ' matrices · Orden de búsqueda' :
            scope + ' de ' + layers.length + ' · Salto ' + num(main.skip) + ' · Posición ' + num(main.startPosition)}</span>
          <span>{active ? (active.flipped ? 'Filas invertidas' : 'Orientación original') :
            flipped.length ? 'Filas invertidas: ' + flipped.join(', ') : 'Orientación original'}</span>
        </div>
        <div className="v-overlay v-bottom">
          <span>{chosen ? <><bdi>{chosen.word}</bdi> · {range(chosen)} · {chosen.crossings ? 'Cruza la principal' : 'Sin cruce con la principal'}</>
            : <>Arrastre para girar · Flechas para rotar · Más y menos para zoom</>}</span>
          <button onClick={() => detail ? setFlat(frontView) : setCamera(STACK_CAMERA)}>Centrar</button>
        </div>
      </div>
      <aside id="stack-sidebar" className="v-words" aria-label={browsing ? 'Fechas en las matrices' : 'Palabras en las matrices'}>
        <header>
          <div className="stack-main"><bdi>{main.pattern}</bdi><bdi dir="rtl">{response.meta.input.logicalDisplay ?? response.meta.input.displayPattern}</bdi></div>
          <p>{data.aligned ? 'Alineación letra por letra · ' + layers.length + ' hojas' :
            'Geometrías distintas · Se conserva el trazado de cada hoja'}</p>
          {terms.length > 0 && <div className="stack-hits" role="status" style={{ maxHeight: '15vh', overflowY: 'auto' }}>
            {overlays.map(({ term, paths }, i) => paths.length > 0 && <span key={term} style={{ color: stackColor(i + 1) }}>
              <bdi>{term}</bdi> {new Set(paths.map(p => p.sheet)).size}/{layers.length}</span>)}
            {active && <p>{terms.filter(t => t.paths.some(path => path.sheet === sheet)).length} de {terms.length} en esta hoja · {
              terms.filter(t => t.paths.some(path => path.sheet === sheet &&
                path.cells.some(cell => active.highlightPrimaryCells.includes(cell)))).length} cruzan la principal</p>}
            <div>{terms.length === 1 ? 'Presente en: ' : 'Juntas en: '}{common.length === 0 ? 'ninguna hoja' :
              common.map(z => <button key={z} onClick={() => show(z)}>Hoja {z + 1}</button>)}</div>
          </div>}
        </header>
        {!browsing && <div className="stack-filters">
          <button aria-pressed={!between} onClick={() => { resetFocus(); setBetween(false) }}>En hoja</button>
          <button aria-pressed={between} disabled={layers.length < 2}
            onClick={() => { setDetail(false); resetFocus(); setBetween(true) }}>Entre hojas</button>
          <label><input type="checkbox" checked={crosses} onChange={() => { resetFocus(); setCrosses(!crosses) }} /> Cruzan</label>
          <label><input type="checkbox" checked={translated}
            onChange={e => { resetFocus(); setTranslated(e.target.checked) }} /> Ocultar sin traducción</label>
        </div>}
        <StackSearch key={String(sheet) + between + browsing} response={response} sheet={sheet} between={between} layers={layers}
          browsing={browsing} closeDates={() => setBrowsing(false)} pinColors={pinColors}
          filter={filter} change={text => { setFilter(text); resetFocus() }}
          onMarked={() => { setBetween(false); setFilter(''); resetFocus() }} />
        {!browsing && <>
          <p className="stack-count" role="status">{scope} · Diccionario: {num(paths.length)} recorridos{
            partialList && (between && active || matching.length < count) ? ' destacados' : ''}</p>
          <div className="v-results" key={String(sheet) + between + crosses + translated + filter}>
            {!between && <WordMatches response={response} sheet={sheet} filter={filter} colors={pinColors} />}
            {!paths.length && between && <p>No hay recorridos entre hojas con este filtro.</p>}
            {paths.slice(0, limit).map(item => <button key={colors.get(item)} className="v-word" style={ink(colors.get(item)!)}
              aria-pressed={marks.has(item)} data-focus={hover === item}
              onMouseEnter={() => setHover(item)} onMouseLeave={() => setHover(undefined)}
              onFocus={() => setHover(item)} onBlur={() => setHover(undefined)}
              onClick={() => toggle(item)}>
              <i aria-hidden="true">{marks.has(item) && '✓'}</i>
              <span><bdi dir="rtl">{item.word}</bdi><small>{item.fragment ? 'Fragmento · ' : ''}{item.gloss || 'Sin traducción'}</small></span>
              <span>{range(item)}<small>{item.crossings ? 'Cruce · ' + item.crossings : 'Sin cruce'}</small></span>
            </button>)}
            {limit < paths.length && <button onClick={() => setLimit(limit + 40)}>Ver más</button>}
          </div>
          {marks.size === 0 ? <p className="v-guide">Pase el cursor para iluminar · Toque para marcar</p> :
            <div className="stack-marks" role="group" aria-label="Palabras marcadas">
              <div className="stack-mark-count">
                <strong role="status">Marcadas · {marks.size}</strong>
                <button onClick={() => { setMarks(new Map()); setHover(undefined) }}>Quitar todas</button>
              </div>
              <div className="stack-mark-list">
                {marked.map(item => <button key={colors.get(item)} style={ink(colors.get(item)!)}
                  aria-label={'Quitar ' + item.word + ' · ' + range(item)}
                  title={[item.word, item.gloss, range(item)].filter(Boolean).join(' · ')}
                  onClick={() => toggle(item)}>
                  <bdi dir="rtl">{item.word}</bdi>
                  <span>{range(item, true)}</span> ×
                </button>)}
              </div>
            </div>}
        </>}
      </aside>
    </div>
    {lastVisible && <div className="stack-trace">
      <strong>Recorrido original 2D · <bdi>{lastVisible.word}</bdi></strong>
      {lastVisible.cells.map(([z, y, x]) => <span key={[z, y, x].join(':')}>
        <bdi>{layers[z].rows[y][x]}</bdi> H{z + 1} · F{originalRow(layers[z], y) + 1} · C{x + 1}
      </span>)}
    </div>}
    {!detail && <StackCameraControls camera={camera} onCamera={setCamera} />}
    <p className="stack-note">Desde 4 letras · {num(counts.within)} recorridos en las hojas y {num(counts.between)} entre hojas.
      {partialList && ' La lista muestra una selección de los recorridos.'} Se cuentan recorridos, no palabras únicas.
      Las hojas invertidas se leen de abajo arriba sin alterar el original. Entre hojas, una recta no implica un salto constante en la Torá.</p>
  </>
}
