import test from 'node:test'
import assert from 'node:assert/strict'
import { CONSENT_STORAGE_KEY, TERMS_VERSION, journalPersistenceEnabled, readConsent, saveConsent, visitSource } from '../src/lib/consent.ts'

test('only coarse source categories can leave the browser', () => {
  for (const [url, label] of [['https://m.youtube.com/watch?v=x','youtube'], ['https://www.google.cl/?q=x','google'],
    ['https://youtube.com.example/private','other'], ['','direct'], ['bad','other']]) {
    assert.equal(visitSource(url, ''), label)
  }
  assert.equal(visitSource('', '?utm_source=YouTube&term=secret'), 'youtube')
})

class MemoryStorage {
  values = new Map()
  getItem(key) { return this.values.get(key) ?? null }
  setItem(key, value) { this.values.set(key, value) }
}

test('necessary consent keeps anonymous use free but does not enable journal persistence', () => {
  const storage = new MemoryStorage()
  const state = saveConsent('necessary', storage)
  assert.equal(state.termsVersion, TERMS_VERSION)
  assert.equal(state.termsAccepted, undefined)
  assert.equal(readConsent(storage)?.storage, 'necessary')
  assert.equal(journalPersistenceEnabled(storage), false)
  assert.equal(state.analytics, false)
})

test('visit statistics and local history are independent and legacy choices do not opt in', () => {
  const storage = new MemoryStorage()
  saveConsent('optional', storage)
  assert.equal(readConsent(storage).analytics, false)
  saveConsent('necessary', storage, true)
  assert.equal(readConsent(storage).analytics, true)
  assert.equal(journalPersistenceEnabled(storage), false)
  storage.setItem(CONSENT_STORAGE_KEY, JSON.stringify({termsVersion:'1', storage:'optional', decidedAt:'yesterday'}))
  assert.notEqual(readConsent(storage)?.analytics, true)
})

test('optional consent enables journal persistence and can later be reduced', () => {
  const storage = new MemoryStorage()
  saveConsent('optional', storage)
  assert.equal(journalPersistenceEnabled(storage), true)
  saveConsent('necessary', storage)
  assert.equal(journalPersistenceEnabled(storage), false)
})

test('refusal or malformed stored consent does not mutate unrelated storage', () => {
  const storage = new MemoryStorage()
  storage.setItem('unrelated', 'keep')
  assert.equal(readConsent(storage), null)
  assert.equal(journalPersistenceEnabled(storage), false)
  assert.equal(storage.getItem('unrelated'), 'keep')
  storage.setItem(CONSENT_STORAGE_KEY, '{bad')
  assert.equal(readConsent(storage), null)
})

test('cookie choice does not infer server-side terms acceptance', () => {
  const storage = new MemoryStorage()
  const state = saveConsent('optional', storage)
  assert.equal(state.termsAccepted, undefined)
  assert.equal(readConsent(storage)?.termsAccepted, undefined)
})

test('a failed preference write cannot keep a previous opt-in active in the current tab', () => {
  const storage = new MemoryStorage()
  saveConsent('optional', storage)
  storage.setItem = () => { throw new Error('quota') }
  saveConsent('necessary', storage)
  assert.equal(journalPersistenceEnabled(storage), false)
  assert.equal(saveConsent('optional', null).storage, 'necessary')
  assert.equal(saveConsent('optional', null, true).analytics, false)
})
