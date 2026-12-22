export type LifeStopReason = 'empty' | 'repeat' | 'limit' | null

export interface LifeSimulation {
  rowLengths: number[]
  cells: string[]
  generation: number
  seen: string[]
  maxGenerations: number
}

export interface LifeTransition {
  simulation: LifeSimulation
  stopReason: LifeStopReason
}

export const LIFE_MAX_GENERATIONS = 80

function cellKey(row: number, column: number): string {
  return `${row}:${column}`
}

function parseCell(cell: string): [number, number] | null {
  const [row, column] = cell.split(':').map(Number)
  return Number.isInteger(row) && Number.isInteger(column) ? [row, column] : null
}

function isOnOriginalGrid(rowLengths: number[], row: number, column: number): boolean {
  return row >= 0 && row < rowLengths.length && column >= 0 && column < rowLengths[row]
}

function signature(cells: Iterable<string>): string {
  return [...cells].sort().join('|')
}

function nextGeneration(rowLengths: number[], cells: Set<string>): Set<string> {
  const neighborCounts = new Map<string, number>()
  for (const cell of cells) {
    const coordinate = parseCell(cell)
    if (!coordinate) continue
    const [row, column] = coordinate
    for (let rowOffset = -1; rowOffset <= 1; rowOffset += 1) {
      for (let columnOffset = -1; columnOffset <= 1; columnOffset += 1) {
        if (!rowOffset && !columnOffset) continue
        const neighborRow = row + rowOffset
        const neighborColumn = column + columnOffset
        if (!isOnOriginalGrid(rowLengths, neighborRow, neighborColumn)) continue
        const neighbor = cellKey(neighborRow, neighborColumn)
        neighborCounts.set(neighbor, (neighborCounts.get(neighbor) ?? 0) + 1)
      }
    }
  }
  return new Set([...neighborCounts].flatMap(([cell, count]) =>
    count === 3 || (count === 2 && cells.has(cell)) ? [cell] : []))
}

/** Starts Conway's B3/S23 evolution from coordinates on the unwrapped source grid. */
export function createLifeSimulation(rows: string[], seedCells: string[], maxGenerations = LIFE_MAX_GENERATIONS): LifeSimulation {
  const rowLengths = rows.map(row => row.length)
  const cells = [...new Set(seedCells.filter(cell => {
    const coordinate = parseCell(cell)
    return coordinate !== null && isOnOriginalGrid(rowLengths, coordinate[0], coordinate[1])
  }))].sort()
  return { rowLengths, cells, generation: 0, seen: [signature(cells)], maxGenerations }
}

/** Advances one finite-grid B3/S23 generation and reports a terminal state when reached. */
export function advanceLife(simulation: LifeSimulation): LifeTransition {
  const evolved = nextGeneration(simulation.rowLengths, new Set(simulation.cells))
  const cells = [...evolved].sort()
  const generation = simulation.generation + 1
  const current = signature(cells)
  const stopReason: LifeStopReason = !cells.length
    ? 'empty'
    : simulation.seen.includes(current)
      ? 'repeat'
      : generation >= simulation.maxGenerations
        ? 'limit'
        : null
  return {
    simulation: { ...simulation, cells, generation, seen: [...simulation.seen, current] },
    stopReason,
  }
}
