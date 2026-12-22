import { useId, useState } from 'react'
import type { SearchResult } from '../store'
import type { PassageGrid, PassageMark } from '../lib/passageLetters'
import { listenWords } from '../lib/sheetBook'
import type { SheetBook } from '../lib/useSheetBook'
import SheetAudio from './SheetAudio'
import SheetPatterns from './SheetPatterns'
import './sheetExplorer.css'

interface Props {
  grid: PassageGrid
  result: SearchResult
  marks: PassageMark[]
  catalogue: SheetBook
}

export default function SheetExplorer({ grid, result, marks, catalogue }: Props) {
  const { book, selected, light, choose, highlight, retry } = catalogue
  const [expanded, setExpanded] = useState(false)
  const id = useId()
  const words = listenWords(result, grid, marks)
  function selectVerse(start: number) {
    choose(start)
    setExpanded(false)
  }

  return <section className="folio" aria-label="Historia y sonido de la hoja">
    <div className="folio-bar">
      <h4>Historia de la hoja {light.sheet + 1}</h4>
      {book ? <>
        {book.passages.size > 0 && <>
          <button type="button" aria-expanded={expanded} aria-controls={id}
            onClick={() => setExpanded(!expanded)}>
            {expanded ? 'Cerrar historia' : 'Ver historia'} · {book.chapters.length} {book.chapters.length === 1 ? 'capítulo' : 'capítulos'}
          </button>
          <select aria-label="Iluminar versículo" value={selected?.id ?? 0}
            onChange={e => selectVerse(Number(e.target.value))}>
            <option value={0}>Iluminar versículo · {book.passages.size}</option>
            {book.chapters.map(chapter => <optgroup key={chapter.title} label={chapter.title}>
              {chapter.passages.map(item => <option key={item.id} value={item.id}>
                {item.label}{item.complete ? '' : ' · parcial'}
              </option>)}
            </optgroup>)}
          </select>
        </>}
        {book.unverified > 0 && <span role="status">{book.unverified} letras sin referencia confirmada</span>}
      </> : book === null ? <span role="status">
        No se pudo verificar esta hoja. <button type="button" onClick={retry}>Reintentar lectura</button>
      </span> : <span role="status">Localizando los versículos…</span>}
    </div>

    <div id={id} className="folio-chapters" hidden={!expanded}>
      {book?.chapters.map(chapter => <article key={chapter.title}>
        <h5>{chapter.title}</h5>
        <p>{chapter.story}</p>
        <div>
          {chapter.passages.map(item => <button key={item.id} type="button"
            aria-pressed={item === selected} aria-label={'Iluminar ' + item.label}
            onClick={() => selectVerse(item.id)}>
            {item.number}{!item.complete && <small> parcial</small>}
          </button>)}
        </div>
      </article>)}
    </div>

    {selected && <div className="folio-selection" aria-live="polite">
      <div className="folio-bar">
        <strong>{selected.label} · {selected.cells.length} letras iluminadas</strong>
        <span>{selected.complete ? 'Versículo completo' : 'Fragmento · solo letras visibles, puede haber saltos'}</span>
        <a href={selected.url} target="_blank" rel="noopener noreferrer">Leer el pasaje ↗</a>
        <button type="button" onClick={() => choose(0)}>Quitar luz</button>
      </div>
      <p><b>{selected.scope}.</b> {selected.summary}</p>
      <p className="folio-letters" dir="rtl" lang="he">{selected.letters}</p>
    </div>}
    <SheetAudio words={words} verse={selected} />
    <SheetPatterns rows={grid.rows} flipped={grid.flipped} primary={grid.highlightPrimaryCells} onHighlight={highlight} />
  </section>
}
