import type { ResourceDocument } from './resources'

export const sectionHash = {
  search: '', library: '#biblioteca', volume: '#els-3d', lexicon: '#lexico', help: '#ayuda',
} as const
export type Page = keyof typeof sectionHash

export function sectionFromHash(hash: string): Page {
  return (Object.keys(sectionHash) as Page[]).find(key => sectionHash[key] === hash) ?? 'search'
}

function normalize(text: string) {
  return text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
}

export function filterEntries(entries: ResourceDocument['paragraphs'], query: string) {
  const needle = normalize(query.trim())
  if (!needle) return entries
  return entries.filter(({ runs }) => normalize(runs.map(run =>
    run.kind === 'plain' && !('lang' in run && run.lang) ? run.text : ' ',
  ).join('')).includes(needle))
}
