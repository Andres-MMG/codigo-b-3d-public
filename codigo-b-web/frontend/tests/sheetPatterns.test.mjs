import test from 'node:test'
import assert from 'node:assert/strict'
import { findSheetPattern, normalizePatternLetter } from '../src/lib/sheetPatterns.ts'

test('flipping a layer reflects the same pairs and controls, not a new sample', () => {
  const rows = ['ABCCBA', 'DEFFED', 'GHIIHG', 'JKLLKJ', '123456', 'ABCDEF']
  const original = findSheetPattern(rows, ['0:0'])
  const flipped = findSheetPattern([...rows].reverse(), ['5:0'], true)
  assert.deepEqual(flipped.controls, original.controls)
  assert.deepEqual(flipped.best.cells, original.best.cells.map(cell => {
    const [row, col] = cell.split(':')
    return (5 - Number(row)) + ':' + col
  }))
})

test('finds a local vertical mirror while excluding primary-path cells', () => {
  const rows = ['XABCCBAZ', 'XDEFFEDZ', 'XGHIIHGZ', 'XJKLLKJZ']
  const primary = ['0:0', '1:0', '2:0', '3:0']
  const result = findSheetPattern(rows, primary)

  assert.equal(result.best?.axis, 'vertical')
  assert.equal(result.best?.matchedPairs, 12)
  assert.deepEqual([...result.best?.cells ?? []].sort(), [
    '0:1', '0:2', '0:3', '0:4', '0:5', '0:6',
    '1:1', '1:2', '1:3', '1:4', '1:5', '1:6',
    '2:1', '2:2', '2:3', '2:4', '2:5', '2:6',
    '3:1', '3:2', '3:3', '3:4', '3:5', '3:6',
  ])
  assert.ok(result.best?.cells.every(cell => !primary.includes(cell)))
  assert.equal(result.controls.runs, 99)
  assert.equal(result.controls.seed, findSheetPattern(rows, primary).controls.seed)
})

test('normalizes Hebrew final letters for equality without inventing a match', () => {
  assert.equal(normalizePatternLetter('ך'), 'כ')
  assert.equal(normalizePatternLetter('ץ'), 'צ')

  const result = findSheetPattern(['ךXXכ', 'ABCD', 'EFGH', 'IJKL'], [])
  assert.ok(result.best)
  assert.equal(result.best?.matchedPairs >= 1, true)
})

test('reports no marked cells when every possible mirror pair is primary', () => {
  const primary = ['0:0', '0:1', '0:2', '0:3', '1:0', '1:1', '1:2', '1:3', '2:0', '2:1', '2:2', '2:3', '3:0', '3:1', '3:2', '3:3']
  const result = findSheetPattern(['ABBA', 'CDDC', 'EFFE', 'GHHG'], primary)

  assert.equal(result.best, null)
  assert.equal(result.controls.maxMatchedPairs, 0)
})
