import type { VolumeLayer } from './volumeProjection'
import type { Sheet } from './volumeFocus'

export interface Query {
  terms: string[]
  width: number
  height: number
  minimum: number
  maximum: number
  vector: number[] | null
  trials: number
}

export type Path3D = { term: number; positions: number[]; step: number; vector: number[]; letters: string }
export type Study = Query & {
  patterns: string[]; paths: Path3D[]; crossings: number; counts: number[]; partial: boolean
  limited: boolean; length: number; layers: number; empty: number
  control: null | { seed: number; crossings: number[]; tail: number }
}

async function post<T>(suffix: string, body: unknown, signal: AbortSignal): Promise<T> {
  const base = import.meta.env.VITE_API_BASE_URL ?? ''
  const response = await fetch(base + '/api/v1/search/volume' + suffix, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, signal,
    body: JSON.stringify(body),
  })
  if (!response.ok) {
    const error = await response.json().catch(() => null)
    throw new Error(typeof error?.detail === 'string' ? error.detail
      : 'Revise los parámetros. Use de uno a cuatro términos, separados por comas.')
  }
  return response.json()
}

export async function searchVolume(query: Query, signal: AbortSignal): Promise<Study> {
  const result = await post<Omit<Study, keyof Query>>('', query, signal)
  return { ...query, ...result }
}

export async function readLayers({ width, height }: Query, layers: Omit<VolumeLayer, 'rows'>[], signal: AbortSignal) {
  const rows: VolumeLayer[] = []
  for (let i = 0; i < layers.length; i += 17) {
    const group = layers.slice(i, i + 17)
    rows.push(...await post<VolumeLayer[]>('/layers', { width, height, layers: group }, signal))
  }
  return rows
}

export function readWords({ width, height }: Query, positions: number[], signal: AbortSignal) {
  return post<Sheet[]>('/words', { width, height, positions }, signal)
}
