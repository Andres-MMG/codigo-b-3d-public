import type { SearchFormData } from '../store'

export interface SavedQuery {
  id: string
  query: SearchFormData
  created: number
  share: string | null
}

export type Session = { alias: string | null; enabled?: boolean; owner?: boolean }

export class LibraryError extends Error {
  status: number
  constructor(status: number, message: string) {
    super(message)
    this.status = status
  }
}

export async function libraryRequest<T>(path: string, body?: object, signal?: AbortSignal, alias?: string | null): Promise<T> {
  const write = body !== undefined
  const response = await fetch('/api/v1/' + path, {
    credentials: 'same-origin', cache: 'no-store', signal,
    method: write ? 'POST' : 'GET',
    headers: {
      ...(write && { 'Content-Type': 'application/json', 'X-Codigo-B': '1' }),
      ...(alias && { 'X-Codigo-B-Account': alias }),
    },
    body: write ? JSON.stringify(body) : undefined,
  })
  const data = await response.json().catch(() => null)
  if (!response.ok || !data) {
    const wait = response.headers.get('retry-after')
    const message = typeof data?.detail === 'string' ? data.detail : 'No se pudo acceder a la biblioteca.'
    throw new LibraryError(response.status, message + (wait ? ' Espera ' + wait + ' s.' : ''))
  }
  return data as T
}
