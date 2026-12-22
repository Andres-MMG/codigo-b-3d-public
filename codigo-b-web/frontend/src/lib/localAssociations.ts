import type { MatrixData } from '../store'
import { mergePins, pathsFor, type WordPin } from './wordPins.ts'
import type { Secondary } from './study'
import { probeFor } from './searchExamples.ts'

type LocalMatrix = Pick<MatrixData, 'rows' | 'highlightPrimaryCells'>

const FINAL_MAP: Record<string, string> = { ך: 'כ', ם: 'מ', ן: 'נ', ף: 'פ', ץ: 'צ' }
const CONTEXTUAL: Record<string, [string, string]> = {
  C: ['ץ', 'צ'], F: ['ף', 'פ'], P: ['ף', 'פ'], K: ['ך', 'כ'], M: ['ם', 'מ'], N: ['ן', 'נ'],
}
const LITERAL: Record<string, string> = Object.fromEntries([
  ...Array.from('ABGDEHIYJLQRTZ', (letter, index) => [letter, 'אבגדאהייחלקרתז'[index]]),
  ...Array.from('123456789', (letter, index) => [letter, 'אבגדהוזחט'[index]]),
  ['O', 'ו'], ['U', 'ו'], ['V', 'ו'], ['W', 'ו'],
])

function normalizeSpanish(value: string) {
  return value.trim().toUpperCase().normalize('NFD')
    .replace(/N\u0303/g, 'Ñ').replace(/\p{M}/gu, '')
}

function latinPattern(source: string) {
  const fragments = [...source].map((letter, index) => {
    const next = source[index + 1] ?? ''
    const previous = source[index - 1] ?? ''
    if (CONTEXTUAL[letter]) return CONTEXTUAL[letter][index === source.length - 1 || next === ' ' ? 0 : 1]
    if (letter === 'S') return next === 'H' ? 'ש' : 'ס'
    if (letter === 'H' && previous === 'S') return ''
    if (letter === 'Ñ') return 'ינ'
    if (letter === 'X') return 'סכ'
    return LITERAL[letter] ?? ''
  })
  return fragments.reverse().join('')
}

function prepareTerm(value: string) {
  const display = value.trim().toUpperCase()
  if (display === '5780') return { display, pattern: probeFor(display).pattern }
  const normalized = normalizeSpanish(display)
  if (!/^[A-ZÑ]{3,25}$/u.test(normalized)) return null
  const pattern = latinPattern(normalized)
  return pattern.length >= 3 && pattern.length <= 25 ? { display, pattern } : null
}

function normalizeHebrew(value: string) {
  return [...value].map(letter => FINAL_MAP[letter] ?? letter).join('')
}

function passesColumnGuard(cells: number[], width: number) {
  if (Math.floor(cells[0] / width) === Math.floor(cells.at(-1)! / width)) return true
  const columns = cells.map(cell => cell % width)
  const a = (columns[1] + 1) % width
  const b = (columns[2] + 1) % width
  if (a === b) return true
  return a < b
    ? columns.every((column, index) => !index || columns[index - 1] <= column)
    : columns.every((column, index) => !index || columns[index - 1] >= column)
}

function firstForward(text: string, width: number, normalized: string) {
  for (let start = text.indexOf(normalized[0]); start >= 0; start = text.indexOf(normalized[0], start + 1)) {
    const lastSecond = start + Math.floor((text.length - 1 - start) / (normalized.length - 1))
    for (let second = text.indexOf(normalized[1], start + 1); second >= 0 && second <= lastSecond;
      second = text.indexOf(normalized[1], second + 1)) {
      const stride = second - start
      let index = 2
      while (index < normalized.length && text[start + index * stride] === normalized[index]) index++
      if (index < normalized.length) continue
      const cells = Array.from({ length: normalized.length }, (_, i) => start + i * stride)
      if (passesColumnGuard(cells, width)) {
        return cells.map(cell => `${Math.floor(cell / width)}:${cell % width}`)
      }
      break
    }
  }
  return []
}

function firstAssociation(text: string, width: number, term: string) {
  const path = firstForward(text, width, term)
  const reverse = [...term].reverse().join('')
  return path.length || term === reverse ? path : firstForward(text, width, reverse)
}

function adjacentPaths(grid: string[], term: string) {
  const paths: string[][] = []
  for (let row = 0; row < grid.length; row++) for (let column = 0; column < (grid[row]?.length ?? 0); column++) {
    if (grid[row][column] !== term[0]) continue
    for (const rowStep of [-1, 0, 1]) for (const columnStep of [-1, 0, 1]) {
      if (!rowStep && !columnStep) continue
      const last = term.length - 1
      const endRow = row + rowStep * last
      const endColumn = column + columnStep * last
      if (endRow < 0 || endRow >= grid.length || endColumn < 0 || endColumn >= grid[row].length) continue
      if (!Array.from(term).every((letter, index) => grid[row + rowStep * index][column + columnStep * index] === letter)) continue
      paths.push(Array.from(term, (_, index) => `${row + rowStep * index}:${column + columnStep * index}`))
    }
  }
  return paths
}

function uniquePaths(rows: string[], text: string, pattern: string) {
  const first = firstAssociation(text, rows[0].length, pattern)
  const paths = first.length ? [first] : []
  const seen = new Set([first.slice().sort().join('|')])
  for (const path of adjacentPaths(rows, pattern)) {
    const key = path.slice().sort().join('|')
    if (!seen.has(key)) { paths.push(path); seen.add(key) }
  }
  return paths
}

export function localAssociations(
  matrix: LocalMatrix, sheet: number, terms: string[],
): WordPin[] {
  if (!Number.isInteger(sheet) || sheet < 0 || !matrix.rows.length || matrix.rows.some(row => !row.length)) return []
  const rows = matrix.rows.map(normalizeHebrew)
  const text = rows.join('')
  const pins = terms.flatMap(raw => {
    const prepared = prepareTerm(raw)
    if (!prepared) return []
    const paths = uniquePaths(rows, text, normalizeHebrew(prepared.pattern))
    if (!paths.length) return []
    const secondary: Secondary = {
      pattern: prepared.pattern,
      paths,
      intersections: matrix.highlightPrimaryCells.filter(cell => paths.some(path => path.includes(cell))),
      method: 'association',
    }
    return pathsFor({ term: prepared.display, origin: 'IA' }, new Map([[sheet, secondary]]))
  })
  return mergePins([], pins)
}
