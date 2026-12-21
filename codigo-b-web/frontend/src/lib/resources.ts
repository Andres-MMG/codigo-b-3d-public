export interface ResourceItem {
  id: string
  kind: 'lexicon' | 'help'
  title: string
  filename: string
  sha256: string
  bytes: number
  noEntries: boolean
}

export interface ResourceCatalog {
  edition?: 'web'
  lexicon: ResourceItem[]
  help: ResourceItem[]
}

export interface TextRun {
  kind: 'plain' | 'legacy-font'
  lang?: 'he'
  text: string
}

export interface ResourceDocument {
  edition?: 'web'
  status: 'complete'
  id: string
  kind: 'lexicon' | 'help'
  title: string
  noEntries: boolean
  source: { filename: string; sha256: string; bytes: number }
  extraction: { format: string; codePage: number; fontMode: string }
  paragraphs: Array<{ runs: TextRun[] }>
  warnings: string[]
}

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL ?? ''

export async function readResource<T>(path: string, signal: AbortSignal): Promise<T> {
  const response = await fetch(`${API_BASE_URL}/api/v1/resources${path}`, { signal })
  if (!response.ok) {
    const body: unknown = await response.json().catch(() => null)
    const detail = body && typeof body === 'object' && 'detail' in body ? body.detail : null
    throw new Error(typeof detail === 'string' ? detail : 'No se pudo leer el recurso original.')
  }
  return await response.json() as T
}
