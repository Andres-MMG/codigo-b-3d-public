import { chapterStory } from './chapterGuide.ts'
import { isVerse, passageLetters, readCell, type PassageGrid, type PassageMark } from './passageLetters.ts'
import { describeVerse } from './passageReading.ts'
import type { Verse } from './study'
import type { SearchResult } from '../store'

export interface SheetResponse {
  verses: (NonNullable<Verse> & { cells: number[] })[]
  unverified: number
}

interface Passage {
  id: number
  number: number
  label: string
  url: string
  summary: string
  scope: string
  letters: string
  cells: string[]
  complete: boolean
}

interface Chapter {
  title: string
  story: string
  passages: Passage[]
}

export interface Lighting {
  sheet: number
  verse: Set<string>
  pattern: Set<string>
}

// Positions arrive in reading order, regardless of the orientation of the 3D layer.
export function indexSheet(data: SheetResponse, grid: PassageGrid) {
  const height = grid.rows.length
  const width = grid.rows[0].length
  const seen = new Set<number>()
  const chapters = new Map<string, Chapter>()
  const passages = new Map<number, Passage>()
  const invalid = () => new Error('Invalid sheet coverage')
  if (!Array.isArray(data.verses) || !Number.isSafeInteger(data.unverified)
    || grid.rows.some(row => row.length !== width)) throw invalid()
  for (const item of data.verses) {
    const info = isVerse(item) && describeVerse(item)
    if (!info || !Array.isArray(item.cells) || !item.cells.length || passages.has(item.start)) throw invalid()
    let letters = ''
    const cells = item.cells.map(index => {
      if (!Number.isSafeInteger(index) || index < 0 || index >= width * height || seen.has(index)) throw invalid()
      seen.add(index)
      const native = Math.floor(index / width)
      const row = grid.flipped ? height - 1 - native : native
      const column = index % width
      letters += grid.rows[row][column]
      return row + ':' + column
    })
    const passage = { ...info, cells, letters, id: item.start, number: item.verse,
      complete: cells.length === item.end - item.start + 1 }
    const title = info.label.split(':')[0]
    const story = chapterStory(item.book, item.chapter)!
    if (!chapters.has(title)) chapters.set(title, { title, story, passages: [] })
    chapters.get(title)!.passages.push(passage)
    passages.set(item.start, passage)
  }
  if (seen.size + data.unverified !== width * height) throw invalid()
  return { chapters: [...chapters.values()], passages, unverified: data.unverified }
}

export function listenWords(result: Pick<SearchResult, 'pattern' | 'letterPositions'>, grid: PassageGrid, marks: PassageMark[]) {
  const words = new Map<string, string>()
  const primary = passageLetters(result, grid, [], null).map(item => item.letter).join('')
  if (primary) words.set(result.pattern, primary)
  for (const { term, cells } of marks) {
    if (!cells.length || words.has(term)) continue
    const letters = cells.map(cell => readCell(grid.rows, cell))
    if (letters.every(letter => letter !== null)) words.set(term, letters.join(''))
  }
  return Array.from(words, ([term, letters]) => ({ term, letters }))
}
