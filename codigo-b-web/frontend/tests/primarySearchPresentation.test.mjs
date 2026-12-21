import assert from 'node:assert/strict'
import test from 'node:test'
import { isCurrentMatrix, logicalInputDisplay } from '../src/lib/primarySearchPresentation.ts'

test('matrix response requires identical search and selected record identities', () => {
  const response = { results: [] }
  assert.equal(isCurrentMatrix(response, '1', response, '1'), true)
  assert.equal(isCurrentMatrix(response, '2', response, '1'), false)
  assert.equal(isCurrentMatrix(response, '1', { results: [] }, '1'), false)
})

test('human input presentation preserves expansions and Hebrew input order', () => {
  assert.equal(logicalInputDisplay(['סכ', 'ינ', 'א'], 'latin', ''), 'סכינא')
  assert.equal(logicalInputDisplay([], 'hebrew', 'נןא'), 'נןא')
})
