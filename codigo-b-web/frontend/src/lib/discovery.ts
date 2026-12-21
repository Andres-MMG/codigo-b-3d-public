import type { HistoryEntry } from './history'

export type ScanMode = 'adjacent' | 'stride'
export type Language = 'es' | 'en' | 'sigla' | 'book'
export type Source = 'hebrew' | 'any' | Language
export type Finding = {
  word: string; gloss?: string | null; baseHint?: string | null; cells: string[]; crossings: string[]
  fragment?: string | null; label?: string; language?: Language
}
export type Additional = { terms: number; suggestions: Finding[] }
export type ScanResult = { items: Finding[]; vocabulary: number } & Partial<Additional>
export type ScanPage = ScanResult & { run: string; page: number; mode: ScanMode; minimum: 3 | 4 }
export type Link = { entry: HistoryEntry; page: number; otherPage: number; shared: number[] }

const cell = /^(?:[0-9]|[12][0-9]|30):(?:[0-9]|[1-3][0-9]|40)$/

export function validScan(value: unknown, count: number): value is ScanPage {
  if (!value || typeof value !== 'object') return false
  const scan = value as ScanPage
  const validPath = (item: Finding) => item && typeof item.word === 'string' && /^[א-ת]+$/.test(item.word)
      && (item.fragment == null || typeof item.fragment === 'string')
      && (item.baseHint == null || typeof item.baseHint === 'string')
      && Array.isArray(item.cells) && item.cells.length === item.word.length && item.cells.length >= scan.minimum
      && new Set(item.cells).size === item.cells.length && item.cells.every(c => typeof c === 'string' && cell.test(c))
      && Array.isArray(item.crossings) && item.crossings.every(c => item.cells.includes(c))
  return typeof scan.run === 'string' && Number.isInteger(scan.page) && scan.page >= 0 && scan.page < count
    && (scan.mode === 'adjacent' || scan.mode === 'stride') && [3, 4].includes(scan.minimum)
    && Number.isInteger(scan.vocabulary) && Array.isArray(scan.items) && scan.items.every(item =>
      validPath(item) && !item.language && !item.label && (item.gloss === null || typeof item.gloss === 'string'))
    && (scan.suggestions === undefined || (Array.isArray(scan.suggestions) && Number.isInteger(scan.terms)
      && scan.suggestions.every(item => validPath(item) && typeof item.label === 'string'
        && item.gloss == null && ['es','en','sigla','book'].includes(item.language ?? ''))))
}

export function normalizeLabel(label: string) {
  return label.trim().toLowerCase().normalize('NFD').replace(/\p{M}/gu, '')
    .replace(/[ךםןףץ]/g, letter => 'כמנפצ'['ךםןףץ'.indexOf(letter)])
}

export function matchesWord(item: Finding, normalizedTerm: string) {
  return !normalizedTerm || normalizeLabel([item.word, item.gloss ?? item.baseHint, item.fragment, item.label].join(' ')).includes(normalizedTerm)
}

export function filterFindings(scans: ScanPage[], query: string, crosses: boolean, translated: boolean, source: Source = 'hebrew') {
  const needle = normalizeLabel(query)
  return scans.flatMap(scan => {
    const extra = scan.suggestions ?? []
    const pool = source === 'hebrew' ? scan.items : source === 'any' ? [...extra, ...scan.items] : extra.filter(i => i.language === source)
    return pool.filter(item => (!crosses || item.crossings.length) &&
      (!translated || (item.gloss && !item.fragment) || item.language === 'book') && matchesWord(item, needle))
      .map(item => ({ page: scan.page, item }))
  })
}

export function findPages(scans: ScanPage[], query: string) {
  const needle = normalizeLabel(query)
  return scans.filter(scan => scan.items.some(item => matchesWord(item, needle))
    || scan.suggestions?.some(item => matchesWord(item, needle)))
}

// One example per shared source page in each other run. Avoid the Cartesian
// product when the same query is submitted many times.
export function relatedEntries(current: Pick<HistoryEntry, 'id' | 'response'>, entries: HistoryEntry[]): Link[] {
  const positions = new Map<number, number[]>()
  current.response.results.forEach((hit, page) => {
    for (const pos of hit.letterPositions) {
      const pages = positions.get(pos) ?? []
      pages.push(page)
      positions.set(pos, pages)
    }
  })
  const links: Link[] = []
  for (const entry of entries) {
    if (entry.id === current.id || entry.response.meta.corpus.sha256 !== current.response.meta.corpus.sha256) continue
    const visited = new Set<number>()
    entry.response.results.forEach((result, otherPage) => {
      for (const pos of result.letterPositions) {
        for (const page of positions.get(pos) ?? []) {
          if (visited.has(page)) continue
          const letters = current.response.results[page].letterPositions
          const shared = result.letterPositions.filter(p => letters.includes(p)).sort((a, b) => a - b)
          links.push({ entry, page, otherPage, shared })
          visited.add(page)
        }
      }
    })
  }
  return links
}
