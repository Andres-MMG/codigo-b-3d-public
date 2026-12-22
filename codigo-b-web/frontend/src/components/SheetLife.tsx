import { useCallback, useEffect, useId, useRef, useState } from 'react'
import { advanceLife, createLifeSimulation, type LifeSimulation, type LifeStopReason } from '../lib/sheetLife'

interface SheetLifeProps {
  rows: string[]
  seedCells: string[]
  onExit: () => void
}

interface LifeState {
  simulation: LifeSimulation
  stopReason: LifeStopReason
}

function stopMessage(reason: LifeStopReason): string | null {
  if (reason === 'empty') return 'Sin células vivas'
  if (reason === 'repeat') return 'Patrón repetido'
  if (reason === 'limit') return 'Límite de generaciones'
  return null
}

function LifeMap({ simulation }: { simulation: LifeSimulation }) {
  const grid = useId()
  const { rowLengths, cells } = simulation
  const width = Math.max(...rowLengths)
  const height = rowLengths.length
  // One SVG unit is one displayed cell. Never fit the viewport to the live cells.
  return <svg className="life-map" role="img" viewBox={`0 0 ${width} ${height}`}
    aria-label={`Juego de la vida: hoja completa de ${height} filas y ${width} columnas`}>
    <defs>
      <pattern id={grid} width="1" height="1" patternUnits="userSpaceOnUse">
        <rect width="1" height="1" fill="var(--life-empty)" />
        <path d="M0 1V0H1" fill="none" stroke="var(--life-line)" strokeWidth=".08" />
      </pattern>
    </defs>
    {rowLengths.map((length, row) => (
      <rect key={row} y={row} width={length} height="1" fill={`url(#${grid})`} />
    ))}
    {cells.map(cell => {
      const [row, column] = cell.split(':').map(Number)
      return <rect key={cell} data-alive="true" data-cell={cell} x={column} y={row}
        width="1" height="1" rx=".1" fill="currentColor"><title>{cell}</title></rect>
    })}
  </svg>
}

export default function SheetLife({ rows, seedCells, onExit }: SheetLifeProps) {
  const stage = useRef<HTMLElement>(null)
  const [life, setLife] = useState<LifeState>(() => ({
    simulation: createLifeSimulation(rows, seedCells),
    stopReason: null,
  }))
  const [running, setRunning] = useState(false)

  useEffect(() => {
    stage.current?.focus({ preventScroll: true })
    stage.current?.scrollIntoView({ block: 'center' })
  }, [])

  const step = useCallback(() => {
    setLife(current => {
      const transition = advanceLife(current.simulation)
      return { simulation: transition.simulation, stopReason: transition.stopReason }
    })
  }, [])

  const reset = useCallback(() => {
    setRunning(false)
    setLife({ simulation: createLifeSimulation(rows, seedCells), stopReason: null })
  }, [rows, seedCells])

  useEffect(() => {
    reset()
  }, [reset])

  useEffect(() => {
    if (life.stopReason) setRunning(false)
  }, [life.stopReason])

  useEffect(() => {
    if (!running || life.stopReason) return
    const timer = window.setInterval(step, 420)
    return () => window.clearInterval(timer)
  }, [life.stopReason, running, step])

  const message = stopMessage(life.stopReason)
  const activeCells = life.simulation.cells.length
  const emptySeed = !seedCells.length

  return <section ref={stage} className="sheet-life no-print" aria-label="Juego de la vida" tabIndex={-1}
    onKeyDown={event => { if (event.key === 'Escape') onExit() }}>
    <div className="sheet-life-heading">
      {message ? <strong role="status">{message}</strong> : <h4>Juego de la vida</h4>}
      <output aria-live="polite">Generación {life.simulation.generation} · {activeCells} vivas</output>
    </div>
    <LifeMap simulation={life.simulation} />
    <div className="sheet-life-actions">
      <button type="button" className="btn-primary" onClick={() => setRunning(value => !value)} disabled={emptySeed || !!life.stopReason}>
        {running ? 'Pausar' : 'Ejecutar'}
      </button>
      <button type="button" className="btn-secondary" onClick={step} disabled={emptySeed || !!life.stopReason}>Avanzar</button>
      <button type="button" className="btn-secondary" onClick={reset}>Reiniciar</button>
      <button type="button" className="sheet-life-back" onClick={onExit}>Volver a la hoja</button>
    </div>
  </section>
}
