import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react'
import { useStore, type SearchResult, type MatrixData, type SearchMeta } from '../store'
import { exportSelection, queryStudy, type Secondary, type Verse } from '../lib/study'
import { selectedCells } from '../lib/wordPins'
import MatrixView from './MatrixView'
import PassagePanel from './PassagePanel'
import { usePassage } from '../lib/usePassage'
import { useSheetBook } from '../lib/useSheetBook'
import { LifeStage } from '../lib/lifeStage'

const books: Record<string, string> = {
  genesis: 'Génesis', exodus: 'Éxodo', leviticus: 'Levítico', numbers: 'Números', deuteronomy: 'Deuteronomio',
}

type Props = {
  result: SearchResult; matrix: MatrixData; meta: SearchMeta; association?: Secondary
  onLine: (hit: Secondary, term: string, language: 'latin' | 'hebrew') => void
}

export default function StudyTools({ result, matrix, meta, association, onLine }: Props) {
  const restored = useStore(state => state.activeAssociation?.kind === 'adjacent'
    && state.activeAssociation.selectedResultIndex === state.selectedResultIndex ? state.activeAssociation : null)
  const [term, setTerm] = useState(restored?.term ?? '')
  const [language, setLanguage] = useState(restored?.language ?? meta.input.language)
  const [adjacent, setAdjacent] = useState<Secondary | null>(restored?.data.items[0]?.[1] ?? null)
  const secondary: Secondary | null = association ? { ...association, method: association.method ?? 'association' } : adjacent
  const sheet = useStore(state => state.selectedResultIndex)
  const pins = useStore(state => state.wordPins)
  const highlighted = useMemo(() => selectedCells(pins, sheet, association ?? adjacent), [pins, sheet, association, adjacent])
  const [pending, setPending] = useState(false)
  const [error, setError] = useState('')
  const reader = usePassage(result.letterPositions)
  const catalogue = useSheetBook(result, matrix, sheet)
  const [lifeStage, setLifeStage] = useState<HTMLDivElement | null>(null)
  const { verses, failed: readerError } = reader
  const active = useRef<AbortController | null>(null)
  useEffect(() => () => active.current?.abort(), [result])

  function reset() {
    active.current?.abort()
    setPending(false)
    setAdjacent(null)
    setError('')
  }

  async function search(event: FormEvent) {
    event.preventDefault()
    reset()
    const request = new AbortController()
    active.current = request
    setPending(true)
    try {
      const data = await queryStudy<Secondary>('secondary', {
        pattern: term, language,
        window: { position: result.startPosition, distance: result.skip, length: result.letterPositions.length },
      }, request.signal)
      if (!request.signal.aborted) {
        const hit: Secondary = { ...data, method: 'adjacent' }
        setAdjacent(hit)
        onLine(hit, term, language)
      }
    } catch (e) {
      if (!request.signal.aborted) setError(e instanceof Error ? e.message : 'Búsqueda no disponible.')
    } finally {
      if (!request.signal.aborted) setPending(false)
    }
  }

  function save() {
    const blob = new Blob([exportSelection(result, matrix, meta, secondary, verses, highlighted)], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = `codigo-b-${result.id}.json`
    link.click()
    window.setTimeout(() => URL.revokeObjectURL(url), 1000)
  }

  const label = (v: Verse) => v ? `${books[v.book]} ${v.chapter}:${v.verse}` : 'Sin referencia exacta'
  const marks = pins.filter(pin => pin.sheet === sheet && pin.checked)
  const named = new Set(marks.flatMap(mark => mark.cells))
  const other = highlighted.filter(cell => !named.has(cell))
  return <div className="study">
    <div className="life-slot no-print" ref={setLifeStage} />
    <MatrixView light={catalogue.light} rows={matrix.rows} highlightPrimaryCells={matrix.highlightPrimaryCells}
      highlightSecondaryCells={highlighted} skip={matrix.skip} />
    <LifeStage.Provider value={lifeStage}>
      <PassagePanel catalogue={catalogue} result={result} grid={matrix} sheet={sheet} {...reader}
        marks={secondary && other.length ? [...marks, { term: secondary.pattern, cells: other }] : marks} />
    </LifeStage.Provider>
    <div className="study-tools no-print">
      {!association && <form onSubmit={search}>
        <input aria-label="Término secundario" placeholder="Buscar en esta matriz" dir="auto"
          value={term} required maxLength={100} onChange={e => { reset(); setTerm(e.target.value) }} />
        <select aria-label="Idioma secundario" value={language}
          onChange={e => { reset(); setLanguage(e.target.value as typeof language) }}>
          <option value="hebrew">Hebreo</option><option value="latin">Latino</option>
        </select>
        <button className="btn-primary" disabled={pending}>{pending ? 'Buscando…' : 'Localizar'}</button>
      </form>}
      <div className="flex gap-2">
        <button className="btn-secondary" onClick={save} disabled={pending}>Guardar JSON</button>
        <button className="btn-secondary" onClick={() => window.print()}>Imprimir</button>
      </div>
    </div>
    {!association && <p className="text-xs text-slate-600 my-2">Localizar: letras contiguas en 8 direcciones. Solo en esta matriz.</p>}
    {error && <p role="alert" className="text-red-800">{error}</p>}
    {secondary && <p role="status"><bdi>{secondary.pattern}</bdi> · {association
      ? `Celdas (fila:columna desde 0): ${association.paths[0].join(' → ')}`
      : `Líneas: ${secondary.paths.length}`} · Celdas en común: {secondary.intersections.length}</p>}
    <details className="mt-3 text-sm">
      <summary>Referencias del lector · {readerError ? 'No disponibles' : verses ? label(verses[0]) : 'Consultando…'}</summary>
      <p>Solo se asignan versículos completos con una única coincidencia exacta. La numeración corresponde al lector.</p>
      <ul className="grid sm:grid-cols-2 gap-1 mt-2">
        {verses?.map((v, i) => <li key={i}>{result.letterPositions[i]} · {label(v)} {v && <small>({v.start}–{v.end})</small>}</li>)}
      </ul>
    </details>
  </div>
}
