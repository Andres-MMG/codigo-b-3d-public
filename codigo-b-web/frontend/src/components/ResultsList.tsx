import { useEffect, useMemo, useRef, useState } from 'react'
import { useStore, type SearchResponse, type SearchResult, type MatrixResponse } from '../store'
import { readMatrix } from '../lib/api'
import { rememberMatrix } from '../lib/suggestionBatch'
import { isCurrentMatrix, logicalInputDisplay } from '../lib/primarySearchPresentation'
import { clampResultIndex, moveResultIndex } from '../lib/resultNavigation'
import type { Associations, Secondary } from '../lib/study'
import { decodeAssociations, encodeAssociations } from '../lib/history'
import { notifyHistoryChange, updateEntry } from '../lib/journal'
import AssociationForm from './AssociationForm'
import SearchExamples from './SearchExamples'
import type { PrimarySearch } from '../lib/searchExamples'
import StudyTools from './StudyTools'
import DiscoveryPanel from './DiscoveryPanel'
import RelatedSearches from './RelatedSearches'
import type { Finding } from '../lib/discovery'
import { readingLabel } from '../lib/autoDiscovery'
import type { SavedAssociation } from '../lib/history'
import { pathsFor } from '../lib/wordPins'
import { useReferenceWords } from '../lib/useReferenceWords'
import { savedPins, sheetWords } from '../lib/sheetWords'
import { SheetContext } from '../lib/sheetContext'
import SheetLegend from './SheetLegend'
import './matrixWorkspace.css'

type SaveLine = (hit: Secondary, term: string, language: 'latin' | 'hebrew') => void

function SelectedMatrix({ result, response, association, onLine }: {
  result: SearchResult; response: SearchResponse; association?: Secondary
  onLine: SaveLine
}) {
  const [loaded, setLoaded] = useState<MatrixResponse | null>(result.matrix
    ? { status: 'available', matrix: result.matrix, reason: null } : null)
  const [error, setError] = useState<string | null>(null)
  useEffect(() => {
    if (result.matrix) return
    const controller = new AbortController()
    const current = () => {
      const state = useStore.getState()
      return !controller.signal.aborted && state.searchResponse !== null && isCurrentMatrix(
        state.searchResponse, state.searchResults[state.selectedResultIndex]?.id ?? '', response, result.id,
      )
    }
    readMatrix(result, controller.signal).then(value => {
      if (!current()) return
      if (value.matrix) rememberMatrix(result, value.matrix)
      setLoaded(value)
    }).catch(error => {
      if (current()) setError(error instanceof Error ? error.message : 'Matriz no disponible.')
    })
    return () => controller.abort()
  }, [result, response])
  if (error) return <p role="alert">{error}</p>
  if (!loaded) return <p role="status">Cargando matriz seleccionada…</p>
  if (!loaded.matrix) return <p role="status">Matriz no disponible: {loaded.reason}</p>
  return <StudyTools result={result} matrix={loaded.matrix} meta={response.meta} association={association} onLine={onLine} />
}

export default function ResultsList({ search }: { search: PrimarySearch }) {
  const { searchResponse, responseVersion, isLoading } = useStore()
  if (isLoading && !searchResponse) return <div className="blank-state" role="status"><progress aria-label="Búsqueda en curso" /> Buscando secuencias…</div>
  if (!searchResponse) return <SearchExamples search={search} />
  const { results, meta } = searchResponse
  if (!results.length) return <p role="status">{meta.partial
    ? 'No se encontraron coincidencias en la parte examinada; la búsqueda no se completó.'
    : 'No se encontraron coincidencias en el rango solicitado.'}</p>
  return <>{isLoading && <p role="status">Buscando una nueva consulta; los resultados anteriores siguen disponibles.</p>}
    <ResultSession key={responseVersion} searchResponse={searchResponse} /></>
}

function ResultSession({ searchResponse }: { searchResponse: SearchResponse }) {
  const { selectedResultIndex, selectResult: selectPrimary, activeAssociation, activeHistoryId, activateHistory } = useStore()
  const [jumpValue, setJumpValue] = useState('')
  const restored = activeAssociation?.kind ? null : activeAssociation
  const [matches, setMatches] = useState<Associations | null>(() => restored ? decodeAssociations(restored.data) : null)
  const [historyWarning, setHistoryWarning] = useState<string | null>(null)
  const [focused, inspect] = useState('')
  const pins = useStore(state => state.wordPins)
  const [associationVersion, setAssociationVersion] = useState(0)
  const resultNavigation = useRef<HTMLElement>(null)
  const { results, meta } = searchResponse
  const filtered = matches?.indices.length ? matches.indices : null
  const count = filtered?.length ?? results.length
  const index = clampResultIndex(filtered ? filtered.indexOf(selectedResultIndex) : selectedResultIndex, count)
  const sourceIndex = filtered?.[index] ?? index
  const result = results[sourceIndex]
  const sheet = useMemo(() => sheetWords(pins, sourceIndex), [pins, sourceIndex])
  useReferenceWords(searchResponse, sourceIndex)
  useEffect(() => {
    const panel = document.getElementById('panel-search')
    if (panel && !panel.hidden && panel.getBoundingClientRect().top < 0) panel.scrollIntoView()
  }, [])
  useEffect(() => { resultNavigation.current?.focus() }, [])
  const selectResult = (at: number) => selectPrimary(filtered?.[at] ?? at)
  const moveSelectedResult = (delta: -1 | 1) => selectResult(moveResultIndex(index, count, delta))
  useEffect(() => {
    if (!activeHistoryId || activeAssociation?.kind) return
    let active = true
    void updateEntry(activeHistoryId, entry => {
      const previous = activeAssociation ? entry.associations.find(item => item.id === activeAssociation.id) : entry
      if (!previous || previous.selectedResultIndex === sourceIndex) return entry
      return activeAssociation ? {
        ...entry, associations: entry.associations.map(item => item.id === activeAssociation.id ? { ...item, selectedResultIndex: sourceIndex } : item),
      } : { ...entry, selectedResultIndex: sourceIndex }
    }).then(notifyHistoryChange).catch(() => {
      if (active) setHistoryWarning('No se pudo actualizar la página guardada en el archivo local.')
    })
    return () => { active = false }
  }, [activeAssociation, activeHistoryId, sourceIndex])
  function changeMatches(value: Associations | null) {
    if (useStore.getState().searchResponse !== searchResponse) return
    setMatches(value)
    activateHistory(activeHistoryId)
    setJumpValue('')
    if (value?.indices.length) selectPrimary(value.indices[0])
  }
  function showFinding(hit: Finding, at: number) {
    setAssociationVersion(n => n + 1)
    const association: SavedAssociation = {
      id: crypto.randomUUID(), term: hit.word, gloss: readingLabel(hit), kind: 'discovery', source: hit.language,
      language: hit.language && hit.language !== 'book' ? 'latin' : 'hebrew',
      savedAt: new Date().toISOString(), selectedResultIndex: at,
      data: { indices: [at], items: [[at, { pattern: hit.word, method: 'discovery',
        paths: [hit.cells], intersections: hit.crossings }]], unavailable: 0 },
    }
    changeMatches(null)
    useStore.getState().addPins(savedPins(association), true)
    selectPrimary(at)
    if (activeHistoryId) {
      void updateEntry(activeHistoryId, entry => ({ ...entry, associations: [association, ...entry.associations] }))
        .then(notifyHistoryChange).catch(() => setHistoryWarning('No se pudo guardar la palabra seleccionada.'))
    }
    const board = document.getElementById('matrix-entry')
    if (board && board.getBoundingClientRect().top < 0) board.scrollIntoView({ block: 'start' })
  }
  function saveAssociation(value: Associations, term: string, language: 'latin' | 'hebrew', kind?: 'adjacent') {
    const state = useStore.getState()
    if (state.searchResponse !== searchResponse) return
    state.addPins(pathsFor({ term: term.trim(), origin: 'Tu búsqueda' }, value.items), true)
    if (!activeHistoryId || state.activeHistoryId !== activeHistoryId) return
    const association = {
      id: crypto.randomUUID(),
      kind, term, language, savedAt: new Date().toISOString(), selectedResultIndex: value.indices[0] ?? sourceIndex,
      data: encodeAssociations(value),
    }
    void updateEntry(activeHistoryId, entry => ({
      ...entry, associations: [association, ...entry.associations],
    })).then(notifyHistoryChange).catch(() => setHistoryWarning('No se pudo guardar este término relacionado en el archivo local.'))
    if (!kind) activateHistory(activeHistoryId, association)
  }
  const input = meta.input
  const jumpToResult = () => {
    const requested = Number(jumpValue)
    if (Number.isInteger(requested) && requested >= 1 && requested <= count) {
      selectResult(requested - 1)
      setJumpValue('')
    }
  }
  const handleNavigationKeys = (event: React.KeyboardEvent<HTMLElement>) => {
    if (event.target !== event.currentTarget) return
    if (event.key === 'ArrowLeft') { event.preventDefault(); moveSelectedResult(-1) }
    if (event.key === 'ArrowRight') { event.preventDefault(); moveSelectedResult(1) }
    if (event.key === 'Home') { event.preventDefault(); selectResult(0) }
    if (event.key === 'End') { event.preventDefault(); selectResult(count - 1) }
  }
  return (
    <SheetContext.Provider value={{ ...sheet, primary: result.pattern, focused }}>
      <div className="matrix-session">
        <div className="sheet-main">
          <header className="sheet-title">
            <h2><bdi>{result.pattern}</bdi></h2>
            <span>Salto: {result.skip}</span>
            <span>{result.direction === 'forward' ? 'Adelante' : 'Atrás'}</span>
            <span>Posición: {result.startPosition}</span>
            <button className="sheet-new no-print" type="button"
              onClick={() => document.querySelector<HTMLInputElement>('#new-search input')?.focus()}>Nueva búsqueda</button>
          </header>
          <nav ref={resultNavigation} className="flex flex-wrap items-center gap-3" aria-label="Navegación de resultados devueltos" tabIndex={0} onKeyDown={handleNavigationKeys}>
            <button type="button" className="btn-secondary" disabled={index === 0} onClick={() => selectResult(0)}>Primero</button>
            <button type="button" className="btn-secondary" disabled={index === 0} onClick={() => moveSelectedResult(-1)}>Anterior</button>
            <span role="status" aria-live="polite">Resultado {index + 1} de {count} {filtered ? `asociados · página principal ${sourceIndex + 1}` : 'devueltos'}</span>
            <button type="button" className="btn-secondary" disabled={index === count - 1} onClick={() => moveSelectedResult(1)}>Siguiente</button>
            <button type="button" className="btn-secondary" disabled={index === count - 1} onClick={() => selectResult(count - 1)}>Último</button>
            <label className="flex items-center gap-2 text-sm" htmlFor="jump-to-result">{filtered ? 'Ir al asociado' : 'Ir al resultado'}
              <input id="jump-to-result" inputMode="numeric" pattern="[0-9]*" min="1" max={count} type="number" value={jumpValue}
                onChange={event => setJumpValue(event.target.value)} onKeyDown={event => { if (event.key === 'Enter') { event.preventDefault(); jumpToResult() } }}
                className="w-20 rounded border border-slate-300 px-2 py-1" aria-describedby="jump-result-help" />
            </label>
            <button type="button" className="btn-secondary !px-3 !py-1" onClick={jumpToResult}>Ir</button>
            <span id="jump-result-help" className="text-xs text-slate-600 no-print">Teclado: ← → · Inicio · Fin</span>
          </nav>
          {meta.partial && <p className="text-sm text-amber-900" role="status">Búsqueda parcial: el conteo no representa un total exhaustivo.</p>}
          {historyWarning && <p className="text-sm text-amber-900" role="status">{historyWarning}</p>}
          <article id="matrix-entry">
            <SelectedMatrix key={result.id + ':' + !!filtered} result={result} response={searchResponse}
              association={matches?.items.get(sourceIndex)}
              onLine={(hit, term, language) => saveAssociation({
                indices: [sourceIndex], items: new Map([[sourceIndex, hit]]), unavailable: 0,
              }, term, language, 'adjacent')} />
            <AssociationForm key={associationVersion} response={searchResponse} restored={restored} matches={matches} onChange={changeMatches} onCompleted={saveAssociation} />
            <details className="text-sm"><summary>Patrón y posiciones · <bdi dir="rtl">{logicalInputDisplay(input.fragments, input.language, input.displayPattern)}</bdi></summary>
              <p className="text-sm text-blue-800">Patrón procesado (orden de búsqueda): <span dir="ltr" style={{ unicodeBidi: 'isolate' }}>
                {[...input.searchPattern].map((character, at) => <span key={at} dir="ltr" style={{ unicodeBidi: 'isolate' }}>{character}{' '}</span>)}
              </span></p>
              <p className="text-xs text-gray-600 break-all">Posiciones canónicas de las letras de entrada (desde 1): {result.letterPositions.join(', ')}</p>
              <details className="text-xs text-gray-600"><summary>Orden nativo y testigo</summary>
                Unidades de visualización heredada: {input.displayUnits.join(', ')}. p={result.witness.p}, q={result.witness.q}, d={result.witness.signedStep}.
                {' '}Orientación optimizada invertida: {meta.orientationReversed ? 'sí' : 'no'}.
              </details>
            </details>
          </article>
          <RelatedSearches response={searchResponse} page={sourceIndex} onPage={at => { setAssociationVersion(n => n + 1); changeMatches(null); selectPrimary(at) }} />
        </div>
        <div className="sheet-side">
          <SheetLegend inspect={inspect} />
          <DiscoveryPanel response={searchResponse} page={sourceIndex} onPick={showFinding} />
        </div>
      </div>
    </SheetContext.Provider>
  )
}
