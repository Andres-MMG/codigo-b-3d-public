import { normalizeLabel } from './discovery.ts'
import { convertDate, yearLetters } from './hebrewDate.ts'
import { originalRow, type StackLayer } from './matrixStack.ts'
import { pathsFor, type WordPin, type WordSource } from './wordPins.ts'

const hebrew = new Intl.DateTimeFormat('he-u-ca-hebrew', {
  day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC',
})

const dayMs = 86400000
const iso = (time: number) => new Date(time).toISOString().slice(0, 10)

function hebrewParts(time: number) {
  const parts = hebrew.formatToParts(time)
  const part = (type: string) => parts.find(p => p.type === type)?.value ?? ''
  return {
    day: Number(part('day')),
    month: part('month').replace(/[^א-ת]/gu, ''),
    year: Number(part('year')),
  }
}

function addYear(terms: Map<string, WordSource>, year: number) {
  const term = yearLetters(year)
  if (term.length >= 3) terms.set(normalizeLabel(term), {
    term, meaning: String(year) + ' · solo año', origin: 'Año',
  })
}

function calendarTerms(from: string, until: string, evening: boolean) {
  const start = Date.parse(from)
  const days = (Date.parse(until) - start) / dayMs
  if (!convertDate(from) || !convertDate(until) || days < 0 || days >= 366)
    throw new Error('Selecciona un intervalo de 1 a 366 días en orden cronológico.')
  const terms = new Map<string, WordSource>()
  for (let i = 0; i <= days; i++) {
    const civil = iso(start + i * dayMs).split('-').reverse().join('/')
    const { day: dayNumber, month, year } = hebrewParts(start + (i + Number(evening)) * dayMs)
    const day = yearLetters(dayNumber)
    const letters = yearLetters(year)
    if (!day || !month || !letters) continue
    addYear(terms, year)
    const term = day + month + letters
    terms.set(normalizeLabel(term), { term, origin: 'Fecha', meaning: civil + (evening ? ' · al anochecer' : '') })
  }
  return terms
}

export function dateMatches(layers: StackLayer[], sheet: number | null, from: string, to: string, evening: boolean) {
  return matchTerms(layers, sheet, calendarTerms(from, to || from, evening))
}

const start = Date.UTC(1900, 0, 1)
const end = Date.UTC(2100, 11, 31)

// A full date must end with a month and a year. Index those suffixes once,
// then expand only months actually seen on the selected sheets.
function calendarIndex() {
  if (hebrew.resolvedOptions().calendar !== 'hebrew') throw new Error('Calendario hebreo no disponible.')
  const months = new Map<string, number>()
  const years = new Map<string, WordSource>()
  const spans = new Map<number, string>()
  for (let civil = 1900; civil <= 2101; civil++) {
    const { year } = hebrewParts(Date.UTC(civil, 0, 1))
    spans.set(year, (civil - 1) + '–' + civil)
  }
  // Sampling every 28 days covers every 29- or 30-day Hebrew month.
  for (let time = start; time <= end + 28 * dayMs; time += 28 * dayMs) {
    const { year, month, day } = hebrewParts(time)
    const first = time - (day - 1) * dayMs
    if (first > end) break
    addYear(years, year)
    months.set(normalizeLabel(month + yearLetters(year)), first)
  }
  return { months, years, spans }
}

let index: ReturnType<typeof calendarIndex> | undefined

export function groupDates(hits: WordPin[]) {
  const groups = new Map<string, WordPin[]>()
  for (const pin of hits) {
    const label = pin.meaning ?? pin.term
    const group = groups.get(label)
    if (group) group.push(pin)
    else groups.set(label, [pin])
  }
  return [...groups].map(([label, pins]) => {
    if (pins[0].origin === 'Fecha') {
      return { pins, label, order: label.slice(0, 10).split('/').reverse().join('') }
    }
    const year = label.split(' ')[0]
    const span = (index ??= calendarIndex()).spans.get(Number(year))
    return { pins, label: span ? span + ' · ' + year : label, order: year }
  }).sort((a, b) => a.order.localeCompare(b.order))
}

export function discoverDates(layers: StackLayer[], sheet: number | null) {
  const { months, years } = index ??= calendarIndex()
  const found = new Set<number>()
  walkTerms(layers, sheet, months, first => found.add(first))
  const terms = new Map(years)
  for (const first of found) {
    const from = iso(Math.max(start, first))
    const to = iso(Math.min(end, first + 29 * dayMs))
    for (const [key, source] of calendarTerms(from, to, false)) terms.set(key, source)
  }
  return matchTerms(layers, sheet, terms)
}

function matchTerms(layers: StackLayer[], sheet: number | null, terms: Map<string, WordSource>) {
  const hits = new Map<string, WordPin>()
  walkTerms(layers, sheet, terms, (source, z, cells, intersections) => {
    const hit = { pattern: source.term, paths: [cells.slice()], intersections }
    const [pin] = pathsFor(source, new Map([[z, hit]]))
    hits.set(pin.id, pin)
  })
  return [...hits.values()].sort((a, b) => Number(b.origin === 'Fecha') - Number(a.origin === 'Fecha'))
}

// Walk each ray once per lookup table, regardless of range length.
function walkTerms<T>(layers: StackLayer[], sheet: number | null, terms: Map<string, T>,
  visit: (value: T, sheet: number, cells: string[], intersections: string[]) => void) {
  const prefixes = new Set([...terms.keys()].flatMap(term => [...term].map((_, i) => term.slice(0, i + 1))))
  layers.forEach((layer, z) => {
    if (sheet !== null && sheet !== z) return
    const rows = layer.rows.map(normalizeLabel)
    for (const [y, row] of rows.entries()) for (let x = 0; x < row.length; x++) {
      if (!prefixes.has(row[x])) continue
      for (const dy of [-1, 0, 1]) for (const dx of [-1, 0, 1]) {
        if (!dx && !dy) continue
        let text = ''
        const cells: string[] = []
        const intersections: string[] = []
        for (let r = y, c = x; rows[r]?.[c]; r += dy, c += dx) {
          text += rows[r][c]
          if (!prefixes.has(text)) break
          const cell = originalRow(layer, r) + ':' + c
          cells.push(cell)
          if (layer.highlightPrimaryCells.includes(r + ':' + c)) intersections.push(cell)
          const value = terms.get(text)
          if (value !== undefined) visit(value, z, cells, intersections)
        }
      }
    }
  })
}
