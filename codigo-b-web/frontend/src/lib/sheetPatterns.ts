export type MirrorAxis = 'horizontal' | 'vertical'

export interface SheetPattern {
  axis: MirrorAxis
  top: number
  left: number
  height: number
  width: number
  matchedPairs: number
  eligiblePairs: number
  cells: string[]
}

export interface SheetPatternResult {
  best: SheetPattern | null
  searchedAreas: number
  controls: {
    runs: number
    seed: number
    maxMatchedPairs: number
    meanMatchedPairs: number
    atOrAboveObserved: number
  }
}

export type SheetPatternCandidate = Pick<SheetPattern, 'axis' | 'top' | 'left' | 'height' | 'width'>

const CONTROL_RUNS = 99
const MAX_CANDIDATES = 480
const WINDOW_SIZES = [4, 6, 8, 12]
const FINAL_HEBREW: Record<string, string> = { ך: 'כ', ם: 'מ', ן: 'נ', ף: 'פ', ץ: 'צ' }

/** Compares Hebrew final forms as their ordinary letter without changing displayed cells. */
export function normalizePatternLetter(letter: string): string {
  return FINAL_HEBREW[letter] ?? letter
}

function stepFor(size: number, edge: number): number {
  return edge <= 16 ? 1 : Math.max(1, Math.floor(size / 2))
}

export function candidatesFor(rows: string[]): SheetPatternCandidate[] {
  const candidates: SheetPatternCandidate[] = []
  const widest = Math.max(0, ...rows.map(row => row.length))
  for (const height of WINDOW_SIZES) for (const width of WINDOW_SIZES) {
    if (height > rows.length || width > widest) continue
    const rowStep = stepFor(height, rows.length)
    const columnStep = stepFor(width, widest)
    for (let top = 0; top + height <= rows.length; top += rowStep) {
      for (let left = 0; left + width <= widest; left += columnStep) {
        if (rows.slice(top, top + height).some(row => row.length < left + width)) continue
        candidates.push({ axis: 'vertical', top, left, height, width })
        candidates.push({ axis: 'horizontal', top, left, height, width })
      }
    }
  }
  if (candidates.length <= MAX_CANDIDATES) return candidates
  return Array.from({ length: MAX_CANDIDATES }, (_, index) => candidates[Math.floor(index * candidates.length / MAX_CANDIDATES)])
}

function key(row: number, column: number): string { return `${row}:${column}` }

function score(rows: string[], primary: Set<string>, candidate: SheetPatternCandidate): SheetPattern {
  const cells: string[] = []
  let matchedPairs = 0
  let eligiblePairs = 0
  const compare = (aRow: number, aColumn: number, bRow: number, bColumn: number) => {
    const a = key(aRow, aColumn)
    const b = key(bRow, bColumn)
    if (primary.has(a) || primary.has(b)) return
    eligiblePairs += 1
    if (normalizePatternLetter(rows[aRow][aColumn]) !== normalizePatternLetter(rows[bRow][bColumn])) return
    matchedPairs += 1
    cells.push(a, b)
  }
  if (candidate.axis === 'vertical') {
    for (let row = candidate.top; row < candidate.top + candidate.height; row += 1) {
      for (let offset = 0; offset < candidate.width / 2; offset += 1) {
        compare(row, candidate.left + offset, row, candidate.left + candidate.width - offset - 1)
      }
    }
  } else {
    for (let offset = 0; offset < candidate.height / 2; offset += 1) {
      for (let column = candidate.left; column < candidate.left + candidate.width; column += 1) {
        compare(candidate.top + offset, column, candidate.top + candidate.height - offset - 1, column)
      }
    }
  }
  return { ...candidate, matchedPairs, eligiblePairs, cells }
}

function bestScore(rows: string[], primary: Set<string>, candidates: SheetPatternCandidate[]): SheetPattern | null {
  let best: SheetPattern | null = null
  for (const candidate of candidates) {
    const current = score(rows, primary, candidate)
    if (!current.matchedPairs) continue
    if (!best || current.matchedPairs > best.matchedPairs ||
      (current.matchedPairs === best.matchedPairs && current.eligiblePairs < best.eligiblePairs)) best = current
  }
  return best
}

export function sheetPatternSeed(rows: string[], primary: readonly string[]): number {
  return hash(rows.join('\u0001') + '\u0002' + [...new Set(primary)].sort().join(','))
}

function hash(value: string): number {
  let valueHash = 2166136261
  for (const character of value) {
    valueHash ^= character.codePointAt(0) ?? 0
    valueHash = Math.imul(valueHash, 16777619)
  }
  return valueHash >>> 0
}

export function sheetRandom(seed: number): () => number {
  let state = seed || 1
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0
    return state / 0x1_0000_0000
  }
}

export function shuffleSheetRows(rows: string[], primary: ReadonlySet<string>, seed: number): string[] {
  const mutable = rows.flatMap((row, rowIndex) => row.split('').flatMap((letter, columnIndex) =>
    primary.has(key(rowIndex, columnIndex)) ? [] : [{ rowIndex, columnIndex, letter }]))
  const letters = mutable.map(item => item.letter)
  const next = sheetRandom(seed)
  for (let index = letters.length - 1; index > 0; index -= 1) {
    const swap = Math.floor(next() * (index + 1))
    ;[letters[index], letters[swap]] = [letters[swap], letters[index]]
  }
  const grid = rows.map(row => row.split(''))
  mutable.forEach((cell, index) => { grid[cell.rowIndex][cell.columnIndex] = letters[index] })
  return grid.map(row => row.join(''))
}

/**
 * Finds the strongest exact local reflection, then compares that same bounded search
 * with deterministic shuffled controls. It reports geometry only, never an image.
 */
export function findSheetPattern(rows: string[], primary: string[], flipped = false): SheetPatternResult {
  if (flipped) {
    const reflect = (cell: string) => {
      const [row, col] = cell.split(':')
      return key(rows.length - 1 - Number(row), Number(col))
    }
    // Always sample the native orientation. Only the drawing coordinates change.
    const native = findSheetPattern([...rows].reverse(), primary.map(reflect))
    const { best } = native
    if (!best) return native
    return { ...native, best: { ...best, top: rows.length - best.top - best.height, cells: best.cells.map(reflect) } }
  }
  const primaryCells = new Set(primary)
  const candidates = candidatesFor(rows)
  const best = bestScore(rows, primaryCells, candidates)
  const seed = sheetPatternSeed(rows, primary)
  const controlScores = Array.from({ length: CONTROL_RUNS }, (_, index) =>
    bestScore(shuffleSheetRows(rows, primaryCells, seed + index + 1), primaryCells, candidates)?.matchedPairs ?? 0)
  const observed = best?.matchedPairs ?? 0
  return {
    best,
    searchedAreas: candidates.length,
    controls: {
      runs: CONTROL_RUNS,
      seed,
      maxMatchedPairs: Math.max(0, ...controlScores),
      meanMatchedPairs: controlScores.reduce((sum, value) => sum + value, 0) / CONTROL_RUNS,
      atOrAboveObserved: controlScores.filter(value => value >= observed).length,
    },
  }
}
