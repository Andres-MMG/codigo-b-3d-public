import type { SearchFormData } from '../store'

export type SearchWorkspaceStatus = 'ready' | 'draft' | 'loading' | 'completed' | 'cancelled'

const formKeys = Object.keys({
  pattern: '', language: '', patternMode: '', minSkip: 0, maxSkip: 0,
  maxResults: 0, direction: '', searchIn: '',
}) as Array<keyof SearchFormData>

export function hasSearchDraft(form: SearchFormData, submitted: SearchFormData | null): boolean {
  return submitted !== null && formKeys.some(key => form[key] !== submitted[key])
}

export function searchWorkspaceStatus(
  form: SearchFormData,
  submitted: SearchFormData | null,
  isLoading: boolean,
  cancelled = false,
): SearchWorkspaceStatus {
  if (isLoading) return 'loading'
  if (cancelled) return 'cancelled'
  if (hasSearchDraft(form, submitted)) return 'draft'
  return submitted ? 'completed' : 'ready'
}
