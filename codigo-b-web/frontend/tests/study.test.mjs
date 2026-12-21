import test from 'node:test'
import assert from 'node:assert/strict'
import { exportSelection, markedCells, scanAssociations } from '../src/lib/study.ts'

test('scans in bounded batches, retaining primary indices and unknown windows', async () => {
  const results = Array.from({ length: 34 }, (_, i) => ({ startPosition: i + 1, skip: 90, letterPositions: [1, 2, 3] }))
  const hit = { pattern: 'ברא', paths: [['0:0', '1:2', '2:4']], intersections: [] }
  const sizes = []
  const matches = await scanAssociations(results, async windows => {
    sizes.push(windows.length)
    return windows.map(w => w.position === 1 ? null : w.position % 16 === 0 ? hit : { ...hit, paths: [] })
  }, new AbortController().signal)
  assert.deepEqual(sizes, [32, 2])
  assert.deepEqual(matches.indices, [15, 31])
  assert.equal(matches.unavailable, 1)
  assert.deepEqual(matches.items.get(31), hit)
})

test('a cancelled secondary scan never publishes its partial selection', async () => {
  const controller = new AbortController()
  const results = [{ startPosition: 1, skip: 1, letterPositions: [1, 2, 3] }]
  await assert.rejects(scanAssociations(results, async () => {
    controller.abort()
    return [null]
  }, controller.signal), { name: 'AbortError' })
})

test('export keeps one loaded matrix and actual crossings, with provenance', () => {
  const selection = { id: '4', pattern: 'TEST', matrix: null, letterPositions: [5, 6, 7] }
  const matrix = { rows: ['אבג'], highlightPrimaryCells: ['0:0'], highlightSecondaryCells: [] }
  const secondary = { pattern: 'אבג', paths: [['0:0','0:1','0:2'],['0:1','0:2','0:3']], intersections: ['0:0'] }
  const meta = { partial: true, reason: 'native_cap', returnedMatches: 10000, corpus: { sha256: 'abc' } }
  const saved = JSON.parse(exportSelection(selection, matrix, meta, secondary, [null, null, null]))
  assert.equal(saved.result.id, '4')
  assert.deepEqual(saved.result.matrix.highlightSecondaryCells, ['0:0','0:1','0:2','0:3'])
  assert.equal(saved.meta.partial, true)
  assert.equal(saved.meta.corpus.sha256, 'abc')
  assert.deepEqual(saved.secondary.intersections, ['0:0'])
  assert.deepEqual(saved.verses, [null, null, null])
  assert.deepEqual(matrix.highlightSecondaryCells, [])
  assert.deepEqual(markedCells(null), [])
})
