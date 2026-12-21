import type { SearchResponse } from '../store'
import { alignmentPattern, stackWindows, type StackData } from './matrixStack'

export function requestStack(primary: SearchResponse, signal: AbortSignal): Promise<StackData>
export function requestStack(primary: SearchResponse, signal: AbortSignal, terms: string[]): Promise<Pick<StackData, 'associations'>>
export async function requestStack(primary: SearchResponse, signal: AbortSignal, terms?: string[]) {
  const { results, meta } = primary
  const response = await fetch((import.meta.env.VITE_API_BASE_URL ?? '') + '/api/v1/search/stack', {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, signal,
    body: JSON.stringify({
      windows: stackWindows(results), terms, associationsOnly: !!terms, alignPattern: alignmentPattern(meta.input),
    }),
  })
  const data = await response.json().catch(() => null)
  signal.throwIfAborted()
  if (!response.ok || !data)
    throw new Error(typeof data?.detail === 'string' ? data.detail : 'No se pudieron analizar las hojas. Revise los términos y vuelva a intentarlo.')
  if (!Array.isArray(data.associations) || (terms ? data.associations.length !== terms.length :
    typeof data.aligned !== 'boolean' || data.layers?.length !== results.length ||
      results.some((r, i) => data.layers[i].skip !== r.skip || typeof data.layers[i].flipped !== 'boolean')))
    throw new Error('La respuesta no coincide con la búsqueda principal.')
  return data
}
