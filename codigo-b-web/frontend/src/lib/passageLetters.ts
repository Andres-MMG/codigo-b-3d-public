import type { SearchResult } from '../store'
import type { Verse } from './study'

export interface PassageGrid {
  rows: string[]
  highlightPrimaryCells: string[]
  flipped?: boolean
}

export interface PassageMark {
  term: string
  cells: string[]
}

export interface PassageLetter {
  position: number
  cell: string
  letter: string
  terms: string[]
  verse: Verse
}

export function readCell(rows: string[], cell: string): string | null {
  const match = /^(\d+):(\d+)$/.exec(cell)
  if (!match) return null
  const row = Number(match[1])
  const column = Number(match[2])
  if (!Number.isSafeInteger(row) || !Number.isSafeInteger(column)) return null
  const character = rows[row] && Array.from(rows[row])[column]
  return character ?? null
}

export function isVerse(value: unknown): value is Exclude<Verse, null> {
  if (!value || typeof value !== 'object') return false
  const verse = value as Record<string, unknown>
  return typeof verse.book === 'string' && verse.book.length > 0
    && ['chapter', 'verse', 'start', 'end'].every(key => Number.isSafeInteger(verse[key]))
    && (verse.chapter as number) > 0 && (verse.verse as number) > 0
    && (verse.start as number) > 0 && (verse.start as number) <= (verse.end as number)
}

function alignedVerses(verses: Verse[] | null, length: number): Verse[] {
  if (!Array.isArray(verses) || verses.length !== length) return Array<Verse>(length).fill(null)
  return verses.map(verse => verse === null || isVerse(verse) ? verse : null)
}

/**
 * Joins independently loaded references only through a confirmed source position.
 * Native matrices list cells in ascending corpus-position order; reflected stack
 * layers display those same cells in the opposite order.
 */
export function passageLetters(
  result: Pick<SearchResult, 'letterPositions'>,
  grid: PassageGrid,
  marks: PassageMark[],
  verses: Verse[] | null,
): PassageLetter[] {
  const positions = result?.letterPositions
  const cells = grid?.highlightPrimaryCells
  const rows = grid?.rows
  if (!Array.isArray(positions) || !Array.isArray(cells) || !Array.isArray(rows)
    || positions.length !== cells.length) return []

  const orderedPositions = [...positions].sort((left, right) => left - right)
  if (orderedPositions.some(position => !Number.isSafeInteger(position) || position < 1)
    || new Set(orderedPositions).size !== orderedPositions.length
    || new Set(cells).size !== cells.length) return []

  const displayedCells = grid.flipped ? [...cells].reverse() : cells
  const evidenceByPosition = new Map<number, { cell: string; letter: string }>()
  for (const [index, position] of orderedPositions.entries()) {
    const cell = displayedCells[index]
    const letter = readCell(rows, cell)
    if (letter === null) return []
    evidenceByPosition.set(position, { cell, letter })
  }

  const references = alignedVerses(verses, positions.length)
  return positions.map((position, index) => {
    const evidence = evidenceByPosition.get(position)!
    const terms = [...new Set(marks
      .filter(mark => typeof mark?.term === 'string' && Array.isArray(mark.cells) && mark.cells.includes(evidence.cell))
      .map(mark => mark.term))]
    const candidate = references[index]
    const verse = candidate && candidate.start <= position && position <= candidate.end ? candidate : null
    return { position, ...evidence, terms, verse }
  })
}
