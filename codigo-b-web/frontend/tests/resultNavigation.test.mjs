import assert from 'node:assert/strict'
import test from 'node:test'
import { clampResultIndex, moveResultIndex, replaceResults } from '../src/lib/resultNavigation.ts'

test('navigation clamps both endpoints without wrapping', () => {
  assert.equal(moveResultIndex(0, 3, -1), 0)
  assert.equal(moveResultIndex(2, 3, 1), 2)
  assert.equal(moveResultIndex(0, 3, 1), 1)
  assert.equal(moveResultIndex(2, 3, -1), 1)
})

test('empty and single-result responses have a stable zero index', () => {
  for (const count of [0, 1]) {
    assert.equal(moveResultIndex(0, count, -1), 0)
    assert.equal(moveResultIndex(0, count, 1), 0)
  }
})

test('stale and invalid selection indices normalize safely', () => {
  assert.equal(clampResultIndex(99, 3), 2)
  assert.equal(clampResultIndex(-5, 3), 0)
  assert.equal(clampResultIndex(NaN, 3), 0)
  assert.equal(clampResultIndex(1.8, 3), 1)
  assert.equal(clampResultIndex(99, 0), 0)
})

test('replaced and cleared responses reset selection and preserve returned order', () => {
  const results = [{ id: 'third' }, { id: 'first' }, { id: 'second' }]
  const replacement = replaceResults(results)
  assert.equal(replacement.selectedResultIndex, 0)
  assert.equal(replacement.searchResults, results)
  assert.deepEqual(replaceResults(null), { searchResults: [], selectedResultIndex: 0 })
  assert.deepEqual(replaceResults([]), { searchResults: [], selectedResultIndex: 0 })
  assert.equal(replaceResults(results).selectedResultIndex, 0)
})
