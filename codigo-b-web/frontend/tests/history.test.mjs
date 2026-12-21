import test from 'node:test'
import assert from 'node:assert/strict'
import {
  appendAssociation, decodeAssociations, encodeAssociations, historyId, readHistory, upsertSearch,
  setAssociationSelection, setHistorySelection, writeHistory,
} from '../src/lib/history.ts'

const form = { pattern: 'BITCOIN', language: 'latin', patternMode: 'standard', minSkip: 1, maxSkip: 10, maxResults: 20, direction: 'both', searchIn: 'pentateuch' }
const response = {
  results: [{ id: 'r1', pattern: 'BITCOIN', transformedPattern: 'BITCOIN', matchedSequence: 'BITCOIN', letterPositions: [1], startPosition: 1, skip: 2, direction: 'forward', witness: { p: 1, q: 2, signedStep: 2 }, matrix: null }],
  meta: { partial: false, durationMs: 30, returnedMatches: 1, workUnits: 1, workLimit: 100, notices: [],
    corpus: { sha256: 'same', length: 304858 }, input: { displayPattern: 'BITCOIN', language: 'latin', fragments: [], displayUnits: [], searchPattern: 'BITCOIN' } },
}

class MemoryStorage {
  values = new Map()
  getItem(key) { return this.values.get(key) ?? null }
  setItem(key, value) { this.values.set(key, value) }
  removeItem(key) { this.values.delete(key) }
}

test('keeps one primary snapshot per complete query and appends independent associations', () => {
  const entries = upsertSearch([], { form, response, selectedResultIndex: 0, savedAt: '2026-01-01T00:00:00.000Z' })
  const updated = upsertSearch(entries, { form, response: { ...response, meta: { partial: true } }, selectedResultIndex: 0, savedAt: '2026-01-02T00:00:00.000Z' })
  assert.equal(updated.length, 1)
  const association = { id: 'ARB:latin', term: 'ARB', language: 'latin', savedAt: '2026-01-02T00:00:00.000Z', selectedResultIndex: 0, data: { indices: [0], items: [[0, { pattern: 'ARB', paths: [['0:0']], intersections: [] }]], unavailable: 0 } }
  const withAssociation = appendAssociation(updated, historyId(form), association)
  assert.equal(withAssociation[0].associations.length, 1)
  assert.deepEqual(decodeAssociations(withAssociation[0].associations[0].data).indices, [0])
  assert.deepEqual(encodeAssociations(decodeAssociations(association.data)), association.data)
})

test('returns a warning on storage failure without clearing unrelated data', () => {
  const storage = new MemoryStorage()
  const entries = upsertSearch([], { form, response, selectedResultIndex: 0, savedAt: '2026-01-01T00:00:00.000Z' })
  assert.equal(writeHistory(storage, entries).saved, true)
  const failing = { getItem: storage.getItem.bind(storage), setItem() { throw new Error('quota') }, removeItem() { throw new Error('must not remove') } }
  assert.equal(writeHistory(failing, entries).saved, false)
  assert.equal(readHistory(storage).length, 1)
})

test('ignores malformed history records rather than attempting a restore', () => {
  const storage = new MemoryStorage()
  storage.setItem('codigo-b.search-history.v1', JSON.stringify([{ id: 'bad', response: null }]))
  assert.deepEqual(readHistory(storage), [])
})

test('stored settings must satisfy the form controls even if their history ID matches', () => {
  const storage = new MemoryStorage()
  const [valid] = upsertSearch([], { form, response, selectedResultIndex: 0, savedAt: new Date().toISOString() })
  for (const invalid of [
    { patternMode: 'bogus', minSkip: -1, maxSkip: 1.5, direction: 'sideways' },
    { pattern: '   ' }, { pattern: 'A'.repeat(101) }, { patternMode: 'bogus' }, { direction: 'sideways' },
    { minSkip: 0 }, { minSkip: 11 }, { maxSkip: 1.5 }, { maxSkip: 10001 }, { maxResults: 0 }, { maxResults: 10001 },
  ]) {
    const data = { ...form, ...invalid }
    writeHistory(storage, [{ ...valid, form: data, id: historyId(data) }])
    assert.deepEqual(readHistory(storage), [], JSON.stringify(invalid))
  }
})

test('never offers a damaged result or out-of-bounds association for restoration', () => {
  const storage = new MemoryStorage()
  const [entry] = upsertSearch([], { form, response, selectedResultIndex: 0, savedAt: new Date().toISOString() })
  const badFilter = { id: 'ARB:latin', term: 'ARB', language: 'latin', savedAt: entry.savedAt,
    selectedResultIndex: 3, data: { indices: [3], items: [[3, null]], unavailable: 0 } }
  writeHistory(storage, [
    { ...entry, response: { ...response, meta: {} } },
    { ...entry, response: { ...response, results: [null] } },
    { ...entry, associations: [badFilter] }, entry,
  ])
  assert.deepEqual(readHistory(storage), [entry])
})

test('primary and filtered navigation keep separate original page numbers after reload', () => {
  const storage = new MemoryStorage()
  const results = Array.from({ length: 8 }, (_, id) => ({ ...response.results[0], id: String(id) }))
  const savedAt = new Date().toISOString()
  const primary = upsertSearch([], { form, response: { results, meta: { ...response.meta, partial: true, returnedMatches: 8 } }, selectedResultIndex: 0, savedAt })
  const id = historyId(form)
  const hit = { pattern: 'TORAH', paths: [['1:3']], intersections: [] }
  const saved = appendAssociation(primary, id, { id: 'TORAH:latin', term: 'TORAH', language: 'latin', savedAt,
    selectedResultIndex: 5, data: { indices: [5, 7], items: [[5, hit], [7, hit]], unavailable: 0 } })
  writeHistory(storage, setAssociationSelection(setHistorySelection(saved, id, 1), id, 'TORAH:latin', 7))
  const [entry] = readHistory(storage)
  assert.equal(entry.selectedResultIndex, 1)
  assert.equal(entry.associations[0].selectedResultIndex, 7)
  assert.equal(entry.response.meta.partial, true)
})

test('drops saved associations when a repeated query has a different ordered result set', () => {
  const initial = appendAssociation(upsertSearch([], { form, response, selectedResultIndex: 0, savedAt: '2026-01-01T00:00:00.000Z' }), historyId(form), {
    id: 'ARB:latin', term: 'ARB', language: 'latin', savedAt: '2026-01-01T00:00:00.000Z', selectedResultIndex: 0,
    data: { indices: [0], items: [], unavailable: 0 },
  })
  const changed = { ...response, results: [{ ...response.results[0], id: 'changed' }] }
  assert.equal(upsertSearch(initial, { form, response: changed, selectedResultIndex: 0, savedAt: '2026-01-02T00:00:00.000Z' })[0].associations.length, 0)
})

test('a saved Localizar result stays on its own page when browsing other matrices', () => {
  const savedAt = new Date().toISOString()
  const primary = upsertSearch([], { form, response, selectedResultIndex: 0, savedAt })
  const hit = { method: 'adjacent', pattern: 'TEST', paths: [], intersections: [] }
  const adjacent = { id: 'adjacent:0:TEST:latin', kind: 'adjacent', term: 'TEST', language: 'latin', savedAt,
    selectedResultIndex: 0, data: { indices: [0], items: [[0, hit]], unavailable: 0 } }
  const id = historyId(form)
  const withLine = appendAssociation(primary, id, adjacent)
  const storage = new MemoryStorage()
  writeHistory(storage, setAssociationSelection(withLine, id, adjacent.id, 1))
  assert.deepEqual(readHistory(storage)[0].associations, [adjacent])
})
