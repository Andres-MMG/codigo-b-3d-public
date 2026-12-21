import { normalizeLabel, type Additional, type Finding, type ScanMode, type ScanPage, type ScanResult } from './discovery.ts'
import type { HistoryEntry } from './history.ts'

export type Readings = { glosses: Record<string,string>; fragments: Record<string,string>; books: string[] }

export function refreshPage(page: ScanPage, readings: Readings | null): ScanPage {
  if (!readings) return page
  return { ...page, items: page.items.map(item => {
    const key = normalizeLabel(item.word)
    const fragment = readings.fragments[key] ?? item.fragment
    const gloss = readings.glosses[key] ?? item.gloss
    return { ...item, gloss, fragment, baseHint: gloss ? null : item.baseHint }
  }) }
}

export const languageNames = { es: 'Español', en: 'Inglés', sigla: 'Sigla', book: 'Otros libros' }

export function readingLabel(item: Finding) {
  if (item.language && item.label) return languageNames[item.language] + ' · ' + item.label
  if (item.fragment) return 'Fragmento de ' + item.fragment + (item.gloss ? ' · ' + item.gloss : '')
  return item.gloss ?? null
}

export function refreshEntry(entry: HistoryEntry, readings: Readings | null): HistoryEntry {
  if (!readings) return entry
  return { ...entry, associations: entry.associations.map(a => {
    if (a.kind !== 'discovery' || a.language !== 'hebrew' || a.source === 'book') return a
    const key = normalizeLabel(a.term)
    const gloss = readings.glosses[key] ?? a.gloss
    if (!readings.glosses[key] && (!readings.fragments[key] || gloss?.startsWith('Fragmento de '))) return a
    return { ...a, gloss: readingLabel({word:a.term, gloss, fragment:readings.fragments[key], cells:[], crossings:[]}) }
  }) }
}

export function automaticPages(page: number, count: number, mode: ScanMode) {
  if (count > 32 || mode === 'stride') return [page]
  return [page, ...Array.from({length:count}, (_, i) => i).filter(i => i !== page)]
}

export async function completePage(
  existing: ScanPage | undefined,
  query: <T extends ScanResult | Additional>(path: 'discover' | 'suggestions') => Promise<T>,
): Promise<ScanResult> {
  if (existing?.suggestions) return existing
  const original = existing ?? await query<ScanResult>('discover')
  const { terms, suggestions } = await query<Additional>('suggestions')
  if (!Number.isInteger(terms) || !Array.isArray(suggestions)) throw new Error('El servidor no devolvió las sugerencias.')
  return { ...original, terms, suggestions }
}
