import type { MatrixResponse, SearchFormData, SearchResponse, SearchResult } from '../store'

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL ?? ''

export async function readMatrix(result: SearchResult, signal: AbortSignal): Promise<MatrixResponse> {
  const response = await fetch(`${API_BASE_URL}/api/v1/search/matrix`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, signal,
    body: JSON.stringify({ position: result.startPosition, distance: result.skip, length: result.letterPositions.length }),
  })
  if (!response.ok) throw new Error(`No se pudo cargar la matriz (API ${response.status}).`)
  return await response.json() as MatrixResponse
}

export async function searchEls(payload: SearchFormData, signal?: AbortSignal): Promise<SearchResponse> {
  const response = await fetch(`${API_BASE_URL}/api/v1/search/els`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    signal,
    body: JSON.stringify(payload),
  })
  if (!response.ok) {
    const body: unknown = await response.json().catch(() => null)
    const detail = body && typeof body === 'object' && 'detail' in body
      ? body.detail
      : null
    throw new Error(typeof detail === 'string'
      ? detail
      : `No se pudo completar la búsqueda (API ${response.status}). Revise los parámetros.`)
  }
  return await response.json() as SearchResponse
}
