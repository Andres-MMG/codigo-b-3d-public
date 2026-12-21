import type { SavedAssociation } from './history'
import { normalizeLabel } from './discovery.ts'
import { pathsFor, type WordPin } from './wordPins.ts'
import { stackColor } from './volumeProjection.ts'

export function savedPins(association: SavedAssociation) {
  const discovery = association.kind === 'discovery'
  // The journal stores alternate readings as “language · label” alongside the Hebrew term.
  const label = discovery && association.source ? association.gloss?.split(' · ').slice(1).join(' · ') : ''
  return pathsFor({
    term: label || association.term.trim(),
    meaning: association.gloss ?? undefined,
    origin: discovery ? 'Diccionario' : 'Tu búsqueda',
  }, new Map(association.data.items))
}

type Entry = WordPin & { color: string }

// On paper the default fourth color looks almost like the second (turquoise).
const paperColors = [stackColor(1), stackColor(2), stackColor(3), '#bca2fa', '#ff9970', '#8fbfff', '#d6e66b']

export function sheetWords(pins: WordPin[], sheet: number) {
  const colors = new Map<string, string>()
  const entries: Entry[] = []
  const cells = new Map<string, Entry[]>()
  for (const pin of pins) {
    // Reserve colors in the same order as stackTerms, even on other sheets.
    const key = normalizeLabel(pin.term)
    if (!colors.has(key)) colors.set(key, paperColors[colors.size] ?? stackColor(colors.size + 1))
    if (pin.sheet !== sheet) continue
    const entry = { ...pin, color: colors.get(key)! }
    entries.push(entry)
    if (!entry.checked) continue
    for (const cell of entry.cells) {
      const paths = cells.get(cell) ?? []
      paths.push(entry)
      cells.set(cell, paths)
    }
  }
  return { entries, cells }
}
