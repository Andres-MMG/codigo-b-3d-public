import type { Associations, Secondary } from './study'
import type { SearchFormData, SearchResponse } from '../store'

export const LEGACY_STORAGE_KEY = 'codigo-b.search-history.v1'
const MAX_ENTRIES = 6
const MAX_BYTES = 3_000_000

export interface StorageLike {
  getItem(key: string): string | null
  setItem(key: string, value: string): void
  removeItem(key: string): void
}

export interface SerializedAssociations {
  indices: number[]
  items: Array<[number, Secondary]>
  unavailable: number
}

export interface SavedAssociation {
  source?: 'book' | 'es' | 'en' | 'sigla'
  kind?: 'adjacent' | 'discovery'
  gloss?: string | null
  id: string
  term: string
  language: SearchFormData['language']
  savedAt: string
  selectedResultIndex: number
  data: SerializedAssociations
}

export interface HistoryEntry {
  id: string
  form: SearchFormData
  response: SearchResponse
  selectedResultIndex: number
  savedAt: string
  associations: SavedAssociation[]
  openDiscovery?: { mode: 'adjacent' | 'stride'; minimum: 3 | 4; filter: string }
  /** Additive fields from newer archive versions are retained on import/update. */
  [key: string]: unknown
}

export interface HistorySnapshot {
  form: SearchFormData
  response: SearchResponse
  selectedResultIndex: number
  savedAt: string
}

export type HistoryWrite = { saved: true } | { saved: false; reason: 'unavailable' | 'too_large' | 'write_failed' }

export function historyId(form: SearchFormData): string {
  return JSON.stringify([form.pattern, form.language, form.patternMode, form.minSkip, form.maxSkip, form.maxResults, form.direction, form.searchIn])
}

export function encodeAssociations(value: Associations): SerializedAssociations {
  return { indices: [...value.indices], items: [...value.items.entries()], unavailable: value.unavailable }
}

export function decodeAssociations(value: SerializedAssociations): Associations {
  return { indices: [...value.indices], items: new Map(value.items), unavailable: value.unavailable }
}

export function upsertSearch(entries: HistoryEntry[], snapshot: HistorySnapshot): HistoryEntry[] {
  const id = historyId(snapshot.form)
  const previous = entries.find(entry => entry.id === id)
  const associations = previous && sameResultSet(previous.response, snapshot.response) ? previous.associations : []
  const selectedResultIndex = Math.max(0, Math.min(snapshot.selectedResultIndex, snapshot.response.results.length - 1))
  const next: HistoryEntry = { ...snapshot, id, selectedResultIndex, associations }
  return [next, ...entries.filter(entry => entry.id !== id)].slice(0, MAX_ENTRIES)
}

export function createHistoryEntry(snapshot: HistorySnapshot, id = historyId(snapshot.form)): HistoryEntry {
  const selectedResultIndex = Math.max(0, Math.min(snapshot.selectedResultIndex, snapshot.response.results.length - 1))
  return { ...snapshot, id, selectedResultIndex, associations: [] }
}

export function appendAssociation(entries: HistoryEntry[], id: string, association: SavedAssociation): HistoryEntry[] {
  return entries.map(entry => {
    if (entry.id !== id) return entry
    return {
      ...entry,
      associations: [association, ...entry.associations.filter(item => item.id !== association.id)],
    }
  })
}

export function setHistorySelection(entries: HistoryEntry[], id: string, selectedResultIndex: number): HistoryEntry[] {
  return entries.map(entry => entry.id === id ? { ...entry, selectedResultIndex } : entry)
}

export function setAssociationSelection(entries: HistoryEntry[], historyEntryId: string, associationId: string, selectedResultIndex: number): HistoryEntry[] {
  return entries.map(entry => entry.id !== historyEntryId ? entry : {
    ...entry,
    associations: entry.associations.map(association => association.id !== associationId || association.kind === 'adjacent' ? association : {
      ...association, selectedResultIndex,
    }),
  })
}

export function removeHistory(entries: HistoryEntry[], id: string): HistoryEntry[] {
  return entries.filter(entry => entry.id !== id)
}

export function readHistory(storage: StorageLike | null): HistoryEntry[] {
  if (!storage) return []
  try {
    const parsed: unknown = JSON.parse(storage.getItem(LEGACY_STORAGE_KEY) ?? '[]')
    return Array.isArray(parsed) ? parsed.filter(isHistoryEntry) : []
  } catch {
    return []
  }
}

function sameResultSet(left: SearchResponse, right: SearchResponse): boolean {
  const leftDigest = left.meta.corpus?.sha256
  const rightDigest = right.meta.corpus?.sha256
  return leftDigest === rightDigest && left.results.length === right.results.length
    && left.results.every((result, index) => result.id === right.results[index]?.id)
}

export function isHistoryEntry(value: unknown): value is HistoryEntry {
  if (!value || typeof value !== 'object') return false
  const entry = value as Partial<HistoryEntry>
  const { response, selectedResultIndex } = entry
  return isForm(entry.form) && isHistoryId(entry.id, entry.form) && isResponse(response)
    && (entry.openDiscovery === undefined || (!!entry.openDiscovery && isText(entry.openDiscovery.filter)
      && ['adjacent','stride'].includes(entry.openDiscovery.mode) && [3,4].includes(entry.openDiscovery.minimum)))
    && validIndex(selectedResultIndex, response.results.length) && typeof entry.savedAt === 'string'
    && Array.isArray(entry.associations) && entry.associations.every(item =>
      isSavedAssociation(item, response.results.length))
}

function isHistoryId(value: unknown, form: SearchFormData): value is string {
  const base = historyId(form)
  return typeof value === 'string' && (value === base || value.startsWith(`${base}:`))
}

function validIndex(value: unknown, count: number): boolean {
  return typeof value === 'number' && Number.isInteger(value) && value >= 0 && value < Math.max(1, count)
}

function validLimit(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= 1 && value <= 10000
}

function isForm(value: unknown): value is SearchFormData {
  if (!value || typeof value !== 'object') return false
  const form = value as Partial<SearchFormData>
  return typeof form.pattern === 'string' && form.pattern.trim().length > 0 && form.pattern.length <= 100
    && (form.language === 'latin' || form.language === 'hebrew')
    && ['standard', 'atbash', 'next', 'previous'].includes(form.patternMode ?? '')
    && ['both', 'forward', 'backward'].includes(form.direction ?? '') && form.searchIn === 'pentateuch'
    && validLimit(form.minSkip) && validLimit(form.maxSkip) && form.minSkip <= form.maxSkip
    && validLimit(form.maxResults)
}

function isResponse(value: unknown): value is SearchResponse {
  if (!value || typeof value !== 'object') return false
  const response = value as Partial<SearchResponse>
  const { meta, results } = response
  if (!meta || !Array.isArray(results) || results.length !== meta.returnedMatches) return false
  const { input, corpus } = meta
  return Number.isFinite(meta.durationMs) && Number.isFinite(meta.workUnits) && Number.isFinite(meta.workLimit)
    && typeof meta.partial === 'boolean' && Array.isArray(meta.notices) && meta.notices.every(isText)
    && Number.isFinite(corpus?.length) && isText(corpus?.sha256)
    && isText(input?.displayPattern) && isText(input?.searchPattern) && Array.isArray(input?.displayUnits)
    && Array.isArray(input?.fragments) && input.fragments.every(isText)
    && results.every(item => item && isText(item.id) && isText(item.pattern) && Number.isFinite(item.skip)
      && Array.isArray(item.letterPositions) && item.letterPositions.every(Number.isInteger)
      && Number.isInteger(item.startPosition) && Number.isInteger(item.witness?.signedStep)
      && (!item.matrix || (Array.isArray(item.matrix.rows) && item.matrix.rows.every(isText)
        && Array.isArray(item.matrix.highlightPrimaryCells) && Array.isArray(item.matrix.highlightSecondaryCells))))
}

function isText(value: unknown): value is string {
  return typeof value === 'string'
}

function isSavedAssociation(value: unknown, count: number): value is SavedAssociation {
  if (!value || typeof value !== 'object') return false
  const association = value as Partial<SavedAssociation>
  const { data } = association
  return typeof association.id === 'string' && typeof association.term === 'string'
    && (association.language === 'latin' || association.language === 'hebrew')
    && (association.kind === undefined || association.kind === 'adjacent' || association.kind === 'discovery')
    && (association.gloss == null || typeof association.gloss === 'string')
    && typeof association.savedAt === 'string' && validIndex(association.selectedResultIndex, count)
    && !!data && Array.isArray(data.indices) && Array.isArray(data.items)
    && (!association.kind || (data.indices.length === 1 && data.indices[0] === association.selectedResultIndex))
    && Number.isInteger(data.unavailable) && data.indices.length === data.items.length
    && data.indices.every((index, pos) => {
      const pair = data.items[pos]
      if (!Number.isInteger(index) || index < 0 || index >= count || !Array.isArray(pair) || pair[0] !== index) return false
      const hit = pair[1]
      return isText(hit?.pattern) && Array.isArray(hit.paths) && (association.kind === 'adjacent' || hit.paths.length > 0)
        && hit.paths.every(path => Array.isArray(path) && path.every(isText))
        && Array.isArray(hit.intersections) && hit.intersections.every(isText)
    })
}

export function writeHistory(storage: StorageLike | null, entries: HistoryEntry[]): HistoryWrite {
  if (!storage) return { saved: false, reason: 'unavailable' }
  const serialized = JSON.stringify(entries)
  if (new Blob([serialized]).size > MAX_BYTES) return { saved: false, reason: 'too_large' }
  try {
    storage.setItem(LEGACY_STORAGE_KEY, serialized)
    return { saved: true }
  } catch {
    return { saved: false, reason: 'write_failed' }
  }
}

export function localHistoryStorage(): StorageLike | null {
  try {
    return typeof window === 'undefined' ? null : window.localStorage
  } catch {
    return null
  }
}

export function historyNotice(result: HistoryWrite): string | null {
  if (result.saved) return null
  if (result.reason === 'too_large') return 'Esta búsqueda es demasiado grande para guardarla localmente.'
  return 'No se pudo guardar el historial local. La búsqueda actual sigue disponible.'
}
