import type { SearchFormData } from '../store'

export function queryForAccount(form: SearchFormData): SearchFormData {
  const { pattern, language, patternMode, minSkip, maxSkip, maxResults, direction, searchIn } = form
  return { pattern, language, patternMode, minSkip, maxSkip, maxResults, direction, searchIn }
}

export function sharedToken(hash: string) {
  return /^#compartir\/([A-Za-z0-9_-]{32})$/.exec(hash)?.[1] ?? null
}
