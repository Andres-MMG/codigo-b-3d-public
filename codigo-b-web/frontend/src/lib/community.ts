import type { SearchFormData } from '../store'

async function communityRequest<T>(path: string, body?: object, signal?: AbortSignal, alias?: string | null): Promise<T> {
  const { libraryRequest } = await import('./account')
  return libraryRequest<T>(path, body, signal, alias)
}

export interface CommunityItem {
  id: string
  query: SearchFormData
  term: string
  parentId: string | null
  pinned: boolean
  likes: number
  liked: boolean
  mine: boolean
  created: number
}

export interface CommunityPage {
  alias: string | null
  owner: boolean
  items: CommunityItem[]
  more: boolean
}

export function communityPath(offset = 0): string {
  return `account/community?offset=${Math.max(0, Math.floor(offset))}`
}

export function displayCommunityTerm(term: string, pattern: string): string {
  const extra = optionalCommunityTerm(pattern, term)
  return extra ? pattern + ' × ' + extra : pattern
}

export function optionalCommunityTerm(pattern: string, term: string): string {
  const value = term.trim()
  return value.localeCompare(pattern.trim(), undefined, { sensitivity: 'accent' }) === 0 ? '' : value
}

export function communityQuery(query: SearchFormData): SearchFormData {
  const clean = { ...query } as SearchFormData & { secondaryPattern?: unknown }
  delete clean.secondaryPattern
  return clean
}

export function listCommunity(offset = 0, signal?: AbortSignal): Promise<CommunityPage> {
  return communityRequest<CommunityPage>(communityPath(offset), undefined, signal)
}

export function contributeCommunity(query: SearchFormData, term: string, parentId?: string | null, alias?: string | null): Promise<{ id: string }> {
  return communityRequest('account/community', { query: communityQuery(query), term: optionalCommunityTerm(query.pattern, term), parentId: parentId ?? null, confirm: true }, undefined, alias)
}

export function setCommunityLike(id: string, active: boolean, alias?: string | null): Promise<{ ok: true }> {
  return communityRequest(`account/community/${encodeURIComponent(id)}/like`, { active }, undefined, alias)
}

export function setCommunityPin(id: string, active: boolean, alias?: string | null): Promise<{ ok: true }> {
  return communityRequest(`account/community/${encodeURIComponent(id)}/pin`, { active }, undefined, alias)
}

export function removeCommunity(id: string, alias?: string | null): Promise<{ ok: true }> {
  return communityRequest(`account/community/${encodeURIComponent(id)}/remove`, {}, undefined, alias)
}
