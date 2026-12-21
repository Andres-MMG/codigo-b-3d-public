export const TERMS_VERSION = '2'
export const CONSENT_STORAGE_KEY = 'codigo-b.consent.v1'
export const CONSENT_EVENT = 'codigo-b-consent'

export type StorageChoice = 'necessary' | 'optional'

export interface ConsentState {
  termsVersion: typeof TERMS_VERSION
  storage: StorageChoice
  analytics: boolean
  decidedAt: string
}

export interface ConsentStorage {
  getItem(key: string): string | null
  setItem(key: string, value: string): void
  removeItem?(key: string): void
}

const blockedChoices = new WeakMap<ConsentStorage, ConsentState>()

function browserStorage(): ConsentStorage | null {
  if (typeof window === 'undefined') return null
  try { return window.localStorage } catch { return null }
}

function valid(value: unknown): value is ConsentState {
  if (!value || typeof value !== 'object') return false
  const state = value as Partial<ConsentState>
  return state.termsVersion === TERMS_VERSION
    && typeof state.analytics === 'boolean'
    && (state.storage === 'necessary' || state.storage === 'optional')
    && typeof state.decidedAt === 'string'
}

export function readConsent(storage: ConsentStorage | null = browserStorage()): ConsentState | null {
  if (!storage) return null
  if (blockedChoices.has(storage)) return blockedChoices.get(storage) ?? null
  try {
    const value: unknown = JSON.parse(storage.getItem(CONSENT_STORAGE_KEY) ?? 'null')
    return valid(value) ? value : null
  } catch { return null }
}

export function saveConsent(storage: StorageChoice, target: ConsentStorage | null = browserStorage(), analytics = false): ConsentState {
  const state: ConsentState = {
    termsVersion: TERMS_VERSION, storage, analytics,
    decidedAt: new Date().toISOString(),
  }
  if (!target) { state.storage = 'necessary'; state.analytics = false }
  else try {
    target.setItem(CONSENT_STORAGE_KEY, JSON.stringify(state))
    blockedChoices.delete(target)
  } catch {
    state.storage = 'necessary'
    state.analytics = false
    blockedChoices.set(target, state)
    try { target.removeItem?.(CONSENT_STORAGE_KEY) } catch { /* Even reads may be restricted. */ }
  }
  if (typeof window !== 'undefined') window.dispatchEvent(new Event(CONSENT_EVENT))
  return state
}

export function journalPersistenceEnabled(target: ConsentStorage | null = browserStorage()): boolean {
  // Node tests and server-side rendering retain the in-memory fallback behavior.
  if (typeof window === 'undefined' && !target) return true
  return readConsent(target)?.storage === 'optional'
}

export function visitSource(referrer: string, query: string) {
  const campaign = new URLSearchParams(query).get('utm_source')?.toLowerCase()
  if (campaign === 'youtube' || campaign === 'google') return campaign
  if (!referrer) return campaign ? 'other' : 'direct'
  try {
    const host = new URL(referrer).hostname
    if (host === 'youtu.be' || host === 'youtube.com' || host.endsWith('.youtube.com')) return 'youtube'
    if (/^(?:www\.)?google\.(?:com|[a-z]{2}|com\.[a-z]{2}|co\.[a-z]{2})$/.test(host)) return 'google'
  } catch { /* Never forward the original referrer or query. */ }
  return 'other'
}

let counted = false
export function countConsentedVisit() {
  if (counted || !readConsent()?.analytics) return
  counted = true
  void fetch('/api/v1/visits', {
    method: 'POST', credentials: 'omit', referrerPolicy: 'no-referrer',
    headers: { 'Content-Type': 'application/json', 'X-Codigo-B': '1' },
    body: JSON.stringify({ consent: TERMS_VERSION, source: visitSource(document.referrer, location.search) }),
  }).catch(() => { /* Metrics must never block the search or trigger retries. */ })
}
