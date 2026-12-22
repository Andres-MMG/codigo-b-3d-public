import {
  candidatesFor,
  normalizePatternLetter,
  sheetPatternSeed,
  sheetRandom,
  type MirrorAxis,
  type SheetPatternCandidate,
} from './sheetPatterns.ts'

const SHEET_WIDTH = 41
const MAX_CONTROL_RUN = 999

export type GeometrySheet = { rows: string[]; primary: string[] }

export type MirrorMask = {
  cells: number[]
  letters: string
  axis: MirrorAxis
  top: number
  left: number
  height: number
  width: number
}

type CompiledCandidate = SheetPatternCandidate & { pairs: Uint16Array }

type SheetKernel = {
  original: Uint16Array
  mutable: Uint16Array
  candidates: CompiledCandidate[]
  seed: number
}

function flatCell(row: number, column: number): number {
  return row * SHEET_WIDTH + column
}

function compilePairs(candidate: SheetPatternCandidate): Uint16Array {
  const pairs: number[] = []
  if (candidate.axis === 'vertical') {
    for (let row = candidate.top; row < candidate.top + candidate.height; row += 1) {
      for (let offset = 0; offset < candidate.width / 2; offset += 1) {
        pairs.push(
          flatCell(row, candidate.left + offset),
          flatCell(row, candidate.left + candidate.width - offset - 1),
        )
      }
    }
  } else {
    for (let offset = 0; offset < candidate.height / 2; offset += 1) {
      for (let column = candidate.left; column < candidate.left + candidate.width; column += 1) {
        pairs.push(
          flatCell(candidate.top + offset, column),
          flatCell(candidate.top + candidate.height - offset - 1, column),
        )
      }
    }
  }
  return Uint16Array.from(pairs)
}

function makeKernel(sheet: GeometrySheet): SheetKernel {
  const primary = new Set(sheet.primary)
  const primaryByCell = new Uint8Array(sheet.rows.length * SHEET_WIDTH)
  for (const cell of primary) {
    const [row, column] = cell.split(':').map(Number)
    if (Number.isInteger(row) && Number.isInteger(column) && row >= 0 && column >= 0 &&
      row < sheet.rows.length && column < SHEET_WIDTH) primaryByCell[flatCell(row, column)] = 1
  }
  const original = new Uint16Array(primaryByCell.length)
  const mutable: number[] = []
  sheet.rows.forEach((row, y) => {
    for (let x = 0; x < row.length; x++) {
      const cell = flatCell(y, x)
      original[cell] = normalizePatternLetter(row[x]).charCodeAt(0)
      if (!primaryByCell[cell]) mutable.push(cell)
    }
  })
  return {
    original,
    mutable: Uint16Array.from(mutable),
    candidates: candidatesFor(sheet.rows).map(candidate => ({
      ...candidate, pairs: compilePairs(candidate).filter((cell, i, pairs) =>
        !primaryByCell[cell] && !primaryByCell[pairs[i ^ 1]]),
    })),
    seed: sheetPatternSeed(sheet.rows, sheet.primary),
  }
}

// Same Fisher-Yates swaps as shuffleSheetRows, but in native cells with no per-letter objects.
function shuffledGrid({ original, mutable, seed }: SheetKernel, run: number) {
  const grid = original.slice()
  const next = sheetRandom(seed + run)
  for (let i = mutable.length - 1; i > 0; i--) {
    const a = mutable[i], b = mutable[Math.floor(next() * (i + 1))]
    const tmp = grid[a]
    grid[a] = grid[b]
    grid[b] = tmp
  }
  return grid
}

function emptyMask(): MirrorMask {
  return { cells: [], letters: '', axis: 'vertical', top: 0, left: 0, height: 0, width: 0 }
}

function bestMirror(kernel: SheetKernel, grid: Uint16Array): MirrorMask {
  let best: CompiledCandidate | undefined
  let bestMatchedPairs = 0
  let bestEligiblePairs = 0

  for (const candidate of kernel.candidates) {
    let matchedPairs = 0
    const eligiblePairs = candidate.pairs.length / 2
    for (let index = 0; index < candidate.pairs.length; index += 2) {
      const first = candidate.pairs[index]
      const second = candidate.pairs[index + 1]
      if (grid[first] === grid[second]) matchedPairs += 1
    }
    if (!matchedPairs) continue
    if (!best || matchedPairs > bestMatchedPairs ||
      (matchedPairs === bestMatchedPairs && eligiblePairs < bestEligiblePairs)) {
      best = candidate
      bestMatchedPairs = matchedPairs
      bestEligiblePairs = eligiblePairs
    }
  }

  if (!best) return emptyMask()
  const cells: number[] = []
  const letters: string[] = []
  for (let index = 0; index < best.pairs.length; index += 2) {
    const first = best.pairs[index]
    const second = best.pairs[index + 1]
    if (grid[first] !== grid[second]) continue
    cells.push(first, second)
    letters.push(String.fromCharCode(grid[first], grid[second]))
  }
  return {
    axis: best.axis,
    top: best.top,
    left: best.left,
    height: best.height,
    width: best.width,
    cells,
    letters: letters.join(''),
  }
}

/** Precompiles local mirror candidates and returns the original or one deterministic shuffled control. */
export function prepareMirrors(sheets: GeometrySheet[]): (run: number) => MirrorMask[] {
  const kernels = sheets.map(makeKernel)
  return (run: number): MirrorMask[] => {
    if (!Number.isInteger(run) || run < 0 || run > MAX_CONTROL_RUN) {
      throw new RangeError(`Control run must be an integer from 0 to ${MAX_CONTROL_RUN}`)
    }
    return kernels.map(kernel => bestMirror(
      kernel,
      run === 0 ? kernel.original : shuffledGrid(kernel, run),
    ))
  }
}

function addEdge(neighbors: number[][], first: number, second: number): void {
  if (first === second || neighbors[first].includes(second)) return
  neighbors[first].push(second)
  neighbors[second].push(first)
}

/** Counts sheet-local mirror members that remain after repeatedly requiring two independent edges. */
export function strictCoreSize(masks: MirrorMask[]): number {
  const neighbors: number[][] = []
  const sheetNodes: Array<Array<{ cell: number; letter: string; node: number }>> = []

  for (const mask of masks) {
    const nodes: Array<{ cell: number; letter: string; node: number }> = []
    const length = Math.min(mask.cells.length, mask.letters.length)
    for (let index = 0; index + 1 < length; index += 2) {
      const first = neighbors.length
      neighbors.push([], [])
      nodes.push(
        { cell: mask.cells[index], letter: mask.letters[index], node: first },
        { cell: mask.cells[index + 1], letter: mask.letters[index + 1], node: first + 1 },
      )
      addEdge(neighbors, first, first + 1)
    }
    sheetNodes.push(nodes)
  }

  for (let sheetIndex = 0; sheetIndex + 1 < sheetNodes.length; sheetIndex += 1) {
    const previous = new Map<string, number[]>()
    for (const entry of sheetNodes[sheetIndex]) {
      const key = `${entry.cell}\u0000${entry.letter}`
      const matches = previous.get(key)
      if (matches) matches.push(entry.node)
      else previous.set(key, [entry.node])
    }
    for (const entry of sheetNodes[sheetIndex + 1]) {
      for (const matchingNode of previous.get(`${entry.cell}\u0000${entry.letter}`) ?? []) {
        addEdge(neighbors, matchingNode, entry.node)
      }
    }
  }

  const degree = Int16Array.from(neighbors, entries => entries.length)
  const alive = new Uint8Array(neighbors.length).fill(1)
  const pending: number[] = []
  for (let node = 0; node < degree.length; node += 1) if (degree[node] < 2) pending.push(node)

  for (let index = 0; index < pending.length; index += 1) {
    const node = pending[index]
    if (!alive[node]) continue
    alive[node] = 0
    for (const neighbor of neighbors[node]) {
      if (!alive[neighbor]) continue
      degree[neighbor] -= 1
      if (degree[neighbor] === 1) pending.push(neighbor)
    }
  }
  return alive.reduce((count, value) => count + value, 0)
}
