import test from 'node:test'
import { beginRun, finishRun, readScans, saveScan } from '../src/lib/journal.ts'
import assert from 'node:assert/strict'
import { createRun, exportArchive, getEntry, importArchive, listActivity, listEntries, recordAttempt, saveEntry, updateEntry } from '../src/lib/journal.ts'

const form = { pattern: 'casa', language: 'latin', patternMode: 'standard', minSkip: 1, maxSkip: 10, maxResults: 20, direction: 'both', searchIn: 'pentateuch' }
const zeroResponse = {
  results: [],
  meta: { partial: false, durationMs: 30, returnedMatches: 0, workUnits: 1, workLimit: 100, notices: [],
    corpus: { sha256: 'same', length: 304858 }, input: { displayPattern: 'casa', language: 'latin', fragments: [], displayUnits: [], searchPattern: 'casa' } },
}

test('keeps repeated completed zero-result searches as distinct durable runs', async () => {
  const first = createRun({ form, response: zeroResponse, selectedResultIndex: 0, savedAt: '2026-01-01T00:00:00.000Z' })
  const second = createRun({ form, response: zeroResponse, selectedResultIndex: 0, savedAt: '2026-01-02T00:00:00.000Z' })
  assert.notEqual(first.id, second.id)
  await saveEntry(first)
  await saveEntry(second)
  const entries = await listEntries()
  assert.equal(entries.filter(entry => entry.id === first.id || entry.id === second.id).length, 2)
  assert.equal((await getEntry(first.id))?.response.results.length, 0)
})

test('updates one archive entry without discarding unknown additive fields', async () => {
  const entry = { ...createRun({ form: { ...form, pattern: 'CASA-EXTRA' }, response: zeroResponse, selectedResultIndex: 0, savedAt: '2026-01-03T00:00:00.000Z' }), discoveredTerms: ['CASA'] }
  await saveEntry(entry)
  await updateEntry(entry.id, current => ({ ...current, selectedResultIndex: 0, associations: current.associations, inspectedAt: 'now' }))
  const updated = await getEntry(entry.id)
  assert.deepEqual(updated?.discoveredTerms, ['CASA'])
  assert.equal(updated?.inspectedAt, 'now')
})

test('imports backups without replacing existing entries with the same id', async () => {
  const entry = createRun({ form: { ...form, pattern: 'ARCHIVE' }, response: zeroResponse, selectedResultIndex: 0, savedAt: '2026-01-04T00:00:00.000Z' })
  await saveEntry(entry)
  await importArchive(exportArchive([entry]))
  const entries = await listEntries()
  assert.equal(entries.filter(item => item.form.pattern === 'ARCHIVE').length, 2)
})

test('keeps cancelled and failed attempts distinct from completed zero-result runs', async () => {
  await recordAttempt({ ...form, pattern: 'CANCELLED' }, 'cancelled')
  await recordAttempt({ ...form, pattern: 'FAILED' }, 'failed', 'Sin conexión')
  const activity = await listActivity()
  assert.equal(activity.find(item => item.form.pattern === 'CANCELLED')?.status, 'cancelled')
  assert.equal(activity.find(item => item.form.pattern === 'FAILED')?.status, 'failed')
  assert.equal((await listEntries()).some(item => item.form.pattern === 'CANCELLED'), false)
})

test('a repeated archive identifier cannot silently overwrite a completed query', async () => {
  const entry = createRun({ form, response: zeroResponse, selectedResultIndex: 0, savedAt: new Date().toISOString() })
  await saveEntry(entry)
  await assert.rejects(saveEntry({ ...entry, savedAt: 'tomorrow' }))
  assert.equal((await getEntry(entry.id)).savedAt, entry.savedAt)
})

test('the submitted query survives interruption and completes under its original ID only', async () => {
  const id = await beginRun(form)
  assert.equal((await listActivity()).find(e => e.id === id).status, 'pending')
  assert.equal(await getEntry(id), undefined)
  const run = createRun({ form, response: zeroResponse, selectedResultIndex: 0, savedAt: new Date().toISOString() })
  await finishRun(id, { ...run, id })
  assert.equal((await getEntry(id)).response.results.length, 0)
  await assert.rejects(finishRun(id, { ...run, id }))
})

test('retains more than six entries and rejects invalid backups without partial import', async () => {
  const entries = Array.from({ length: 8 }, () => createRun({ form, response: zeroResponse, selectedResultIndex: 0, savedAt: new Date().toISOString() }))
  for (const entry of entries) await saveEntry(entry)
  const count = (await listActivity()).length
  assert.ok(count >= 8)
  await assert.rejects(importArchive(exportArchive([entries[0], {kind:'attempt', form:{}, id:'invalid', status:'failed', savedAt:'a'}])))
  assert.equal((await listActivity()).length, count)
})

test('restore associates findings with the imported run, never the existing run', async () => {
  const response = { ...zeroResponse, meta: { ...zeroResponse.meta, returnedMatches: 1 }, results: [
    { id: 'first', pattern: 'casa', letterPositions: [1, 2, 3], startPosition: 1, skip: 1, witness: {signedStep:1} },
  ] }
  const saved = createRun({ form, response, selectedResultIndex: 0, savedAt: new Date().toISOString() })
  await saveEntry(saved)
  const scan = { run: saved.id, page: 0, mode:'adjacent', minimum: 3, vocabulary: 1,
    items:[{word:'בית', gloss:'casa', cells:['1:1','1:2','1:3'], crossings:['1:1']}] }
  await saveScan(scan)
  await importArchive(exportArchive([saved], [scan]))
  assert.deepEqual((await readScans(saved.id + ':import-2'))[0].items, scan.items)
  await assert.rejects(importArchive(exportArchive([saved], [{ ...scan, page: 10 }])))
  assert.deepEqual(await readScans(saved.id), [scan])
})

test('backup sees the same committed state for queries and scans during a concurrent import', async t => {
  const { backupArchive } = await import('../src/lib/journal.ts?backup')
  const state = { records: [{ id: 'a' }], discoveries: [{ run: 'a' }] }
  const database = {
    transaction(stores) {
      const snapshot = structuredClone(state)
      const tx = { objectStore: name => ({
        get: () => ({ result: true }),
        getAll: () => {
          // Another tab commits a new record and its scan after the first read starts.
          if (state.records.length === 1) {
            state.records.push({ id: 'b' })
            state.discoveries.push({ run: 'b' })
          }
          assert.ok(stores.includes(name))
          return { result: snapshot[name] }
        },
      }) }
      queueMicrotask(() => tx.oncomplete())
      return tx
    },
  }
  const previous = globalThis.indexedDB
  t.after(() => { if (previous === undefined) delete globalThis.indexedDB; else globalThis.indexedDB = previous })
  globalThis.indexedDB = { open() {
    const request = { result: database }
    queueMicrotask(() => request.onsuccess())
    return request
  } }
  const copy = JSON.parse(await backupArchive())
  assert.deepEqual(copy.entries, [{ id: 'a' }])
  assert.deepEqual(copy.scans, [{ run: 'a' }])
  const next = JSON.parse(await backupArchive())
  assert.deepEqual(next.entries, state.records)
  assert.deepEqual(next.scans, state.discoveries)
})
