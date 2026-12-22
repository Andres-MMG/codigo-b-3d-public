import { useState } from 'react'
import type { SearchResult } from '../store'
import { usePassage } from '../lib/usePassage'
import { passageLetters, type PassageGrid, type PassageLetter, type PassageMark } from '../lib/passageLetters'
import { focusLetter, reading } from '../lib/passageReading'
import type { SheetBook } from '../lib/useSheetBook'
import SheetExplorer from './SheetExplorer'
import './passage.css'

interface SheetProps {
  catalogue: SheetBook
  result: SearchResult
  grid: PassageGrid
  sheet: number
  marks: PassageMark[]
}

const number = (position: number) => position.toLocaleString('es-CL')

// The stack mounts one reader per focused result. Never send the marked words.
export function StackPassage(props: SheetProps) {
  const reader = usePassage(props.result.letterPositions)
  return <PassagePanel {...props} {...reader} />
}

export default function PassagePanel({ result, grid, sheet, marks, verses, failed, retry, catalogue }: SheetProps & ReturnType<typeof usePassage>) {
  const letters = passageLetters(result, grid, marks, verses)
  const message = failed ? 'No se pudo consultar el lector.' : !verses ? 'Consultando el lector…'
    : !letters.length ? 'No se pudo verificar la posición de las letras.' : ''
  // A new crossing takes priority over a previous manual choice.
  const selectionKey = JSON.stringify(letters.map(({ position, terms }) => [position, terms]))
  return <section className="passage" aria-label="Contexto bíblico">
    {message ? <p role="status">Contexto bíblico · {message} {failed && <button className="btn-secondary" type="button" onClick={retry}>Reintentar</button>}</p>
      : <Reading key={selectionKey} letters={letters} sheet={sheet} primary={result.pattern} choose={catalogue.choose} />}
    <SheetExplorer catalogue={catalogue} result={result} marks={marks} grid={grid} />
  </section>
}

function Reading({ letters, sheet, primary, choose }: { letters: PassageLetter[]; sheet: number; primary: string; choose: SheetBook['choose'] }) {
  const [index, setIndex] = useState(() => letters.indexOf(focusLetter(letters)))
  const selected = letters[index]
  const passage = reading(selected)
  const { letter, terms, position } = selected
  const crossings = letters.filter(item => item.terms.length).length
  return <>
    <div className="passage-text" aria-live="polite">
      <div className="passage-heading">
        <h3>{passage?.label ?? 'Sin referencia exacta'}</h3>
        {passage && <a href={passage.url} target="_blank" rel="noopener noreferrer">Leer en Sefaria ↗</a>}
      </div>
      {passage ? <>
        <p><strong>{passage.scope}.</strong> {passage.summary}</p>
        {passage.adam && <p className="passage-gloss">
          En <bdi dir="rtl" lang="he">ה<mark>א</mark>דם</bdi> (ha-adam, «el ser humano»), la <bdi lang="he">ה</bdi> es el artículo
          y la álef (<bdi lang="he">א</bdi>) inicia <bdi dir="rtl" lang="he">אדם</bdi> (adam).
        </p>}
      </> : <p>El lector no confirmó un versículo único para esta letra. No se le asigna un relato.</p>}
    </div>
    <div className="passage-evidence">
      <div className="passage-point">
        <bdi className="passage-glyph" dir="rtl" lang="he">{letter}</bdi>
        <div>
          <span>Hoja {sheet + 1} · Letra {number(position)}</span>
          <strong><bdi>{primary}</bdi>{terms.map(term => <span key={term}> × <bdi>{term}</bdi></span>)}</strong>
        </div>
      </div>
      <label>
        <span>Explorar letras · {crossings === 1 ? '1 cruce' : crossings + ' cruces'}</span>
        <select aria-label="Letra y pasaje" value={position}
          onChange={event => {
            const next = event.target.selectedIndex
            setIndex(next)
            choose(letters[next].verse?.start ?? 0)
          }}>
          {letters.map(item => <option key={item.position} value={item.position}>
            {number(item.position)} · {reading(item)?.label ?? 'Sin referencia exacta'}
            {item.terms.length ? ' × ' + item.terms.join(', ') : ''}
          </option>)}
        </select>
      </label>
    </div>
    {crossings > 0 && <p className="passage-note">El cruce indica una letra compartida en la matriz. Las palabras buscadas no son una traducción del pasaje.</p>}
  </>
}
