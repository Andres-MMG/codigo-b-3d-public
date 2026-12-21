import type { SearchResponse, SearchResult } from '../store'
import type { Associations, Secondary } from './study'
import type { VolumePoint, VolumeScene } from './volumeProjection'

export interface StackLayer {
  rows: string[]
  highlightPrimaryCells: string[]
  skip: number
  flipped: boolean
  within: number
  withinCrossings: number
}
export interface StackTerm {
  term: string
  pattern: string
  paths: { sheet: number; cells: string[] }[]
}
export interface StackFinding {
  word: string
  gloss: string | null
  fragment: boolean
  cells: [number, number, number][]
  crossings: number
}
export interface StackData {
  aligned: boolean
  layers: StackLayer[]
  associations: StackTerm[]
  findings: StackFinding[]
  counts: { within: number; between: number; withinCrossings: number; betweenCrossings: number }
}

type PrimaryBinding = { searchResponse: SearchResponse | null; responseVersion: number }

export function bindsToPrimary(active: PrimaryBinding, expected: PrimaryBinding, signal: AbortSignal) {
  return !signal.aborted && active.responseVersion === expected.responseVersion
    && active.searchResponse === expected.searchResponse
}

export function stackWindows(results: SearchResult[]) {
  if (results.length > 64)
    throw new Error('Se admiten hasta 64 hojas juntas. Acote los saltos en Explorar para analizar el conjunto completo.')
  return results.map(result => ({
    position: result.startPosition, distance: result.skip, length: result.letterPositions.length,
  }))
}

// Latin transcription is stored in desktop display order. Use the transformed
// search spelling, not the untransformed label, for other search modes too.
export function alignmentPattern(input: Pick<SearchResponse['meta']['input'], 'language' | 'searchPattern'>) {
  return input.language === 'latin' ? Array.from(input.searchPattern).reverse().join('') : input.searchPattern
}

export function originalRow(layer: StackLayer, row: number) {
  return layer.flipped ? layer.rows.length - 1 - row : row
}

// Reflection is its own inverse. Keep the original paths for the 2D journal.
export function displayedTerms(layers: StackLayer[], terms: StackTerm[]): StackTerm[] {
  return terms.map(term => ({ ...term, paths: term.paths.map(({ sheet, cells }) => ({
    sheet,
    cells: cells.map(cell => {
      const [row, col] = cell.split(':')
      return originalRow(layers[sheet], Number(row)) + ':' + col
    }),
  })) }))
}

export function commonSheets(terms: StackTerm[]) {
  if (!terms.length) return []
  return terms[0].paths.map(path => path.sheet)
    .filter(sheet => terms.every(term => term.paths.some(path => path.sheet === sheet)))
}

export function asAssociation(layers: StackLayer[], term: StackTerm): Associations {
  const items = new Map<number, Secondary>()
  for (const { sheet, cells } of term.paths) {
    const intersections = cells.filter(cell => layers[sheet].highlightPrimaryCells.includes(cell))
    items.set(sheet, { pattern: term.pattern, paths: [cells], intersections, method: 'association' })
  }
  return { items, indices: [...items.keys()], unavailable: 0 }
}

export function matchingFindings(findings: StackFinding[], between: boolean, crosses: boolean, sheet: number | null, translated = false) {
  return findings.filter(({ cells, crossings, gloss }) => {
    if (translated && !gloss?.trim()) return false
    const z = cells[0][0]
    return (cells[cells.length - 1][0] !== z) === between
      && (!crosses || crossings > 0) && (sheet === null || cells.some(([at]) => at === sheet))
  })
}

// Findings retain their identity throughout a search, even when the list is filtered.
export function toggleMark(marks: ReadonlyMap<StackFinding, number>, item: StackFinding, color: number) {
  const next = new Map(marks)
  if (!next.delete(item)) next.set(item, color)
  return next
}

// Positions here identify result cells, not corpus offsets: two sheets may display the same source letter.
export function stackScene(layers: StackLayer[], terms: StackTerm[], only: number | null = null,
  finding?: StackFinding, focus?: number, marks?: ReadonlyMap<StackFinding, number>): VolumeScene {
  const scene: VolumeScene = { layers: [], paths: [], shared: [] }
  const visible = (z: number) => only === null || z === only
  const point = (z: number, y: number, x: number): VolumePoint => ({
    x, y, z, position: (z * 31 + y) * 41 + x + 1, letter: layers[z].rows[y][x],
  })
  const add = (term: number, z: number, cells: string[]) => {
    if (!visible(z)) return
    scene.paths.push({ term, points: cells.map(cell => {
      const [y, x] = cell.split(':').map(Number)
      return point(z, y, x)
    }) })
  }
  layers.forEach(({ rows, highlightPrimaryCells }, z) => {
    if (visible(z)) scene.layers.push({ x: 0, y: 0, z, rows })
    add(0, z, highlightPrimaryCells)
  })
  terms.forEach(({ paths }, index) => {
    for (const path of paths) add(index + 1, path.sheet, path.cells)
  })
  marks?.forEach((term, item) => {
    const cells = item.cells.filter(([z]) => visible(z))
    if (cells.length) scene.paths.push({ term, points: cells.map(([z, y, x]) => point(z, y, x)) })
  })
  if (finding && focus !== undefined && !marks?.has(finding) && finding.cells.every(([z]) => visible(z))) {
    if (!marks?.size) scene.focus = focus
    scene.paths.push({ term: focus, points: finding.cells.map(([z, y, x]) => point(z, y, x)) })
  }
  const used = new Set<number>()
  const shared = new Set<number>()
  for (const { points } of scene.paths) {
    for (const { position } of points) {
      if (used.has(position)) shared.add(position)
      used.add(position)
    }
  }
  scene.shared = [...shared]
  return scene
}
