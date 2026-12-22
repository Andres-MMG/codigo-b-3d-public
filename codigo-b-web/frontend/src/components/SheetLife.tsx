import { useCallback, useEffect, useState } from 'react'
import { advanceLife, createLifeSimulation, type LifeSimulation, type LifeStopReason } from '../lib/sheetLife'

interface SheetLifeProps {
  rows: string[]
  seedCells: string[]
}

interface LifeState {
  simulation: LifeSimulation
  stopReason: LifeStopReason
}

function readCoordinate(cell: string): [number, number] | null {
  const [row, column] = cell.split(':').map(Number)
  return Number.isInteger(row) && Number.isInteger(column) ? [row, column] : null
}

function stopMessage(reason: LifeStopReason): string | null {
  if (reason === 'empty') return 'La población quedó vacía.'
  if (reason === 'repeat') return 'La simulación volvió a un estado anterior.'
  if (reason === 'limit') return 'La simulación alcanzó su límite de generaciones.'
  return null
}

function LifeMap({ rows, originalCells, cells }: { rows: string[]; originalCells: string[]; cells: string[] }) {
  const original = new Set(originalCells)
  const alive = new Set(cells)
  const coordinates = [...new Set([...original, ...alive])].map(readCoordinate).filter(pair => pair !== null)
  if (!coordinates.length) return null
  const rowsWithCells = coordinates.map(([row]) => row)
  const columnsWithCells = coordinates.map(([, column]) => column)
  const top = Math.max(0, Math.min(...rowsWithCells) - 1)
  const bottom = Math.min(rows.length - 1, Math.max(...rowsWithCells) + 1)
  const left = Math.max(0, Math.min(...columnsWithCells) - 1)
  const right = Math.min(rows[0].length - 1, Math.max(...columnsWithCells) + 1)

  return <div className="life-map" role="img" aria-label="Celdas iniciales y generación actual del Juego de la vida">
    <div className="life-grid" style={{ gridTemplateColumns: `repeat(${right - left + 1}, 1fr)` }}>
      {Array.from({ length: bottom - top + 1 }, (_, rowOffset) => {
        const row = top + rowOffset
        return Array.from({ length: right - left + 1 }, (_, columnOffset) => {
          const column = left + columnOffset
          const cell = `${row}:${column}`
          const initial = original.has(cell)
          const current = alive.has(cell)
          return <span
            key={cell}
            title={cell}
            data-initial={initial || undefined}
            data-alive={current || undefined}
            data-overlap={initial && current || undefined}
          />
        })
      })}
    </div>
  </div>
}

export default function SheetLife({ rows, seedCells }: SheetLifeProps) {
  const [life, setLife] = useState<LifeState>(() => ({
    simulation: createLifeSimulation(rows, seedCells),
    stopReason: null,
  }))
  const [running, setRunning] = useState(false)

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

  return <section className="sheet-life" aria-label="Juego de la vida">
    <div className="sheet-life-heading">
      <div>
        <h4>Juego de la vida</h4>
        <p>B3/S23 · sin envolver el borde de la hoja.</p>
      </div>
      <output aria-live="polite">Generación {life.simulation.generation} · {activeCells} vivas</output>
    </div>
    <LifeMap rows={rows} originalCells={seedCells} cells={life.simulation.cells} />
    <p className="sheet-life-legend"><i data-kind="initial" /> Semilla del espejo <i data-kind="alive" /> Estado derivado <i data-kind="overlap" /> Coinciden</p>
    {message && <p role="status" className="sheet-life-status">{message}</p>}
    <div className="sheet-life-actions">
      <button type="button" className="btn-secondary" onClick={() => setRunning(value => !value)} disabled={emptySeed || !!life.stopReason}>
        {running ? 'Pausar' : 'Ejecutar'}
      </button>
      <button type="button" className="btn-secondary" onClick={step} disabled={emptySeed || !!life.stopReason}>Avanzar</button>
      <button type="button" className="sheet-life-reset" onClick={reset}>Reiniciar</button>
    </div>
  </section>
}
