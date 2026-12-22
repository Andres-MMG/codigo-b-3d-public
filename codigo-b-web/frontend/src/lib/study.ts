import type { MatrixData, SearchMeta, SearchResult } from '../store'

export type Secondary = {
  pattern: string; paths: string[][]; intersections: string[]
  method?: 'association' | 'adjacent' | 'discovery'
}
export type Verse = { book: string; chapter: number; verse: number; start: number; end: number } | null

type MatrixWindow = { position: number; distance: number; length: number }
export type Associations = {
  indices: number[]
  items: Map<number, Secondary>
  unavailable: number
}

export async function scanAssociations(
  results: SearchResult[],
  query: (windows: MatrixWindow[]) => Promise<(Secondary | null)[]>,
  signal: AbortSignal,
  progress?: (count: number) => void,
): Promise<Associations> {
  const items = new Map<number, Secondary>()
  let unavailable = 0
  for (let start = 0; start < results.length; start += 32) {
    signal.throwIfAborted()
    const windows = results.slice(start, start + 32).map(result => ({
      position: result.startPosition, distance: result.skip, length: result.letterPositions.length,
    }))
    const batch = await query(windows)
    signal.throwIfAborted()
    if (batch.length !== windows.length) throw new Error('Respuesta incompleta para las matrices solicitadas.')
    batch.forEach((item, offset) => {
      if (!item) unavailable++
      else if (item.paths.length) items.set(start + offset, item)
    })
    progress?.(start + batch.length)
  }
  return { indices: [...items.keys()], items, unavailable }
}

export async function queryStudy<T>(
  path: 'verses' | 'verses/sheet' | 'secondary' | 'associations' | 'associations/sheet' | 'discover' | 'suggestions', body: object, signal: AbortSignal,
): Promise<T> {
  const response = await fetch(`${import.meta.env.VITE_API_BASE_URL ?? ''}/api/v1/search/${path}`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), signal,
  })
  if (!response.ok) {
    const error = await response.json().catch(() => null)
    throw new Error(typeof error?.detail === 'string' ? error.detail : 'No se pudo consultar la matriz.')
  }
  return response.json()
}

export function markedCells(secondary: Secondary | null) {
  return [...new Set(secondary?.paths.flat() ?? [])]
}

export function exportSelection(
  result: SearchResult, matrix: MatrixData, meta: SearchMeta,
  secondary: Secondary | null, verses: Verse[] | null,
  highlights = markedCells(secondary),
) {
  return JSON.stringify({
    result: { ...result, matrix: { ...matrix, highlightSecondaryCells: highlights } },
    meta, secondary, verses,
  }, null, 2)
}
