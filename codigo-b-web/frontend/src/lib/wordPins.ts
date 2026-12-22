import type { StackTerm } from './matrixStack'
import type { Secondary } from './study'
import { normalizeLabel } from './discovery.ts'
import { historicalExamples, isVideoExample, probeFor, videoExample, videoTerms } from './searchExamples.ts'

export type WordSource = {
  term: string
  origin: 'Video' | 'Caso' | 'Ejemplo' | 'Comparación' | 'Tu búsqueda' | 'Fecha' | 'Año' | 'Diccionario' | 'IA'
  meaning?: string
}

export interface WordPin extends WordSource {
  id: string
  sheet: number
  pattern: string
  cells: string[]
  crosses: boolean
  checked: boolean
}

export const bitcoinTerms = ['EEUU', 'COIN', 'MARKET']

// These are search terms, never precomputed results. Extra terms come from
// the local comparison report, not the video or a dictionary translation.
export function references(primary: string, term = ''): WordSource[] {
  const words = builtInReferences(primary)
  const label = normalizeLabel(term)
  if (label && !words.some(word => normalizeLabel(word.term) === label)) {
    words.push({ term: term.trim(), origin: 'Tu búsqueda' })
  }
  return words
}

function builtInReferences(primary: string): WordSource[] {
  const name = normalizeLabel(primary)
  if (isVideoExample(primary)) return videoTerms.map(term => {
    if (term === '5780') return { term, origin: 'Año', meaning: 'Año hebreo · ' + probeFor(term).pattern }
    return { term, origin: term === videoExample.association.term ? 'Video' : 'Ejemplo' }
  })
  if (name === 'bitcoin') return bitcoinTerms.map(term => ({ term, origin: 'Ejemplo' }))
  const example = historicalExamples.find(item => normalizeLabel(item.pattern) === name)
  if (!example) return []
  const words: WordSource[] = example.association ? [{ ...example.association, origin: 'Caso' }] : []
  const extra = example.pattern === 'יצחקרבין'
    ? [['מצרים', 'Egipto'], ['באבנים', 'con piedras'], ['בנים', 'hijos'], ['ישלח', 'enviará']]
    : example.pattern === 'לינקולן' ? [['נשיא', 'presidente'], ['אברהם', 'Abraham']] : []
  return words.concat(extra.map(([term, meaning]) => ({ term, meaning, origin: 'Comparación' })))
}

export function pathsFor(source: WordSource, items: Map<number, Secondary>, offset = 0): WordPin[] {
  return [...items].flatMap(([index, hit]) => hit.paths.map(cells => {
    const sheet = index + offset
    const key = cells[0] < cells[cells.length - 1] ? cells : [...cells].reverse()
    return {
      ...source, sheet, pattern: hit.pattern, cells, checked: true,
      crosses: cells.some(cell => hit.intersections.includes(cell)),
      id: [normalizeLabel(source.term), sheet, ...key].join('|'),
    }
  }))
}

export function mergePins(current: WordPin[], incoming: WordPin[], recheck = false) {
  const byId = new Map(current.map(pin => [pin.id, pin]))
  for (const pin of incoming) {
    const old = byId.get(pin.id)
    if (!old) byId.set(pin.id, pin)
    else {
      const preferred = old.origin === 'Tu búsqueda' ? pin : old
      byId.set(pin.id, { ...preferred, checked: recheck || old.checked })
    }
  }
  return [...byId.values()]
}

export function visiblePins(pins: WordPin[], filter: string, sheet: number | null) {
  const query = normalizeLabel(filter)
  const visible = pins.filter(pin => (sheet === null || pin.sheet === sheet) &&
    (!query || [pin.term, pin.pattern, pin.meaning ?? ''].some(label => normalizeLabel(label).includes(query))))
  const newest = new Map<string, number>()
  visible.forEach(({ origin, term }, index) => {
    if (origin === 'Tu búsqueda' || origin === 'Año' || origin === 'Fecha' || origin === 'IA') newest.set(normalizeLabel(term), index)
  })
  return visible.sort((a, b) => (newest.get(normalizeLabel(b.term)) ?? -1) - (newest.get(normalizeLabel(a.term)) ?? -1))
}

export function selectedCells(all: WordPin[], sheet: number, secondary: Secondary | null) {
  const pins = all.filter(pin => pin.sheet === sheet)
  // Preserve a dictionary pick or a restored path not managed by a checkbox.
  const other = secondary?.paths.filter(cells => secondary.method === 'discovery' ||
    !pins.some(pin => pin.pattern === secondary.pattern && pin.cells.length === cells.length &&
      pin.cells.every(cell => cells.includes(cell)))) ?? []
  return [...new Set([...other.flat(), ...pins.filter(pin => pin.checked).flatMap(pin => pin.cells)])]
}

export function stackTerms(pins: WordPin[]) {
  const terms = new Map<string, StackTerm>()
  for (const { term, pattern, sheet, cells, checked } of pins) {
    const key = normalizeLabel(term)
    if (!terms.has(key)) terms.set(key, { term, pattern, paths: [] })
    if (checked) terms.get(key)!.paths.push({ sheet, cells })
  }
  return [...terms.values()]
}
