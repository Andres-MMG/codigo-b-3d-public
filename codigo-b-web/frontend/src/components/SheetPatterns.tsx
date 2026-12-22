import { useContext, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { LifeStage } from '../lib/lifeStage'
import { findSheetPattern, type SheetPattern, type SheetPatternResult } from '../lib/sheetPatterns'
import SheetLife from './SheetLife'
import './sheetPatterns.css'

export interface SheetPatternsProps {
  rows: string[]
  primary: string[]
  flipped?: boolean
  onHighlight: (cells: string[]) => void
}

function MirrorMap({ rows, pattern }: { rows: string[]; pattern: SheetPattern }) {
  const { width, height, top, left, axis, cells } = pattern
  const matched = new Set(cells)
  return <figure className="mirror-map">
    <div className="mirror-grid" dir="ltr" style={{ gridTemplateColumns: 'repeat(' + width + ', 1fr)' }}>
      {Array.from({ length: height * width }, (_, i) => {
        const row = top + Math.floor(i / width)
        const column = left + i % width
        const cell = row + ':' + column
        return <span key={cell} data-pair={matched.has(cell) || undefined} title={cell}>
          {matched.has(cell) ? rows[row][column] : ''}
        </span>
      })}
    </div>
    <figcaption>Espejo {axis === 'vertical' ? 'vertical' : 'horizontal'} · filas {top}–{top + height - 1}, columnas {left}–{left + width - 1} (desde 0).</figcaption>
  </figure>
}

export default function SheetPatterns({ rows, primary, flipped, onHighlight }: SheetPatternsProps) {
  const [result, setResult] = useState<SheetPatternResult | null>(null)
  const [marked, setMarked] = useState(false)
  const stage = useContext(LifeStage)
  const launch = useRef<HTMLButtonElement>(null)
  const [playing, setPlaying] = useState(false)

  function closeLife() {
    setPlaying(false)
    launch.current?.focus({ preventScroll: true })
  }

  function analyze() {
    onHighlight([])
    setMarked(false)
    setPlaying(false)
    setResult(findSheetPattern(rows, primary, flipped))
  }

  function toggleCells() {
    if (!result?.best) return
    const next = !marked
    onHighlight(next ? result.best.cells : [])
    setMarked(next)
  }

  function clear() {
    onHighlight([])
    setMarked(false)
    setPlaying(false)
    setResult(null)
  }

  const comparison = result && result.best
    ? `${result.controls.atOrAboveObserved} de ${result.controls.runs} controles alcanzaron o superaron ${result.best.matchedPairs} pares.`
    : ''

  return <aside className="sheet-patterns no-print" aria-label="Patrones geométricos">
    <header>
      <div>
        <h3>Patrones geométricos</h3>
        <p>Busca reflejos de letras sin completar dibujos.</p>
      </div>
      <button type="button" className="btn-secondary" onClick={analyze} disabled={rows.length < 4}>
        Buscar simetrías
      </button>
    </header>
    {rows.length < 4 && <p role="status">Se requieren al menos cuatro filas para esta prueba.</p>}
    {result && <div className="sheet-pattern-report">
      {result.best ? <>
        <MirrorMap rows={rows} pattern={result.best} />
        <p role="status"><strong>Mayor simetría:</strong> {result.best.matchedPairs} de {result.best.eligiblePairs} pares coinciden en {result.best.cells.length} celdas · {result.searchedAreas} comparaciones.</p>
        <p>{comparison} Máximo aleatorio: {result.controls.maxMatchedPairs}; media: {result.controls.meanMatchedPairs.toFixed(1)}.</p>
        <button type="button" className="btn-secondary" aria-pressed={marked} onClick={toggleCells}>
          {marked ? 'Quitar marcas geométricas' : 'Marcar pares en la hoja'}
        </button>
        <button ref={launch} type="button" className="btn-secondary sheet-life-launch" disabled={!stage}
          aria-pressed={playing} onClick={() => setPlaying(!playing)}>
          Juego de la vida
        </button>
        {playing && stage && createPortal(
          <SheetLife rows={rows} seedCells={result.best.cells} onExit={closeLife} />, stage,
        )}
      </> : <p role="status">No hubo pares exactos fuera de la línea principal en las áreas comparadas.</p>}
      <p className="sheet-pattern-limits"><strong>Límites:</strong> se excluye la línea principal y se conservan sus posiciones en 99 controles deterministas. Las letras finales hebreas se comparan con su forma regular. El resultado no demuestra intención, significado ni una imagen.</p>
      <button type="button" className="sheet-pattern-clear" onClick={clear}>Limpiar análisis</button>
    </div>}
  </aside>
}
