import test from 'node:test'
import assert from 'node:assert/strict'
import { prepareMirrors, strictCoreSize } from '../src/lib/geometryControls.ts'
import { findSheetPattern, sheetPatternSeed, shuffleSheetRows } from '../src/lib/sheetPatterns.ts'

test('optimized replay preserves excluded cells, normalization, shuffle order and ties', () => {
  const rows = ['אמםמככ', 'בללדככ', 'בבבבלל', 'כלםממב']
  const primary = ['0:0', '2:5']
  const run = prepareMirrors([{ rows, primary }])
  for (const i of [0, 1, 51, 999]) {
    const input = i ? shuffleSheetRows(rows, new Set(primary), sheetPatternSeed(rows, primary) + i) : rows
    const best = findSheetPattern(input, primary).best
    assert.deepEqual(run(i)[0].cells, (best?.cells ?? []).map(cell => {
      const [r, c] = cell.split(':').map(Number)
      return r * 41 + c
    }))
  }
})

test('prepareMirrors returns the strongest native mirror in flattened 31 by 41 coordinates', () => {
  const rows = ['ABBA', 'CDDC', 'EFFE', 'GHHG']
  const sample = prepareMirrors([{ rows, primary: [] }])

  assert.deepEqual(sample(0), [{
    axis: 'vertical', top: 0, left: 0, height: 4, width: 4,
    cells: [0, 3, 1, 2, 41, 44, 42, 43, 82, 85, 83, 84, 123, 126, 124, 125],
    letters: 'AABBCCDDEEFFGGHH',
  }])
})

test('prepareMirrors applies deterministic per-sheet shuffled controls while keeping primary cells fixed', () => {
  const rows = ['ABBA', 'CDDC', 'EFFE', 'GHHG']
  const sample = prepareMirrors([{ rows, primary: ['0:0'] }])

  assert.deepEqual(sample(1), sample(1))
  assert.notDeepEqual(sample(1), sample(0))
  assert.throws(() => sample(1000), RangeError)
})

test('strict links cannot jump across a missing sheet or a changed letter', () => {
  const a = { cells:[0, 1], letters:'אא' }
  assert.equal(strictCoreSize([a, a]), 4)
  assert.equal(strictCoreSize([a, { cells:[], letters:'' }, a]), 0)
  assert.equal(strictCoreSize([a, { ...a, letters:'בב' }]), 0)
})

test('strictCoreSize repeatedly removes mirror nodes without two surviving edges', () => {
  const mask = (cells, letters) => ({
    cells, letters, axis: 'vertical', top: 0, left: 0, height: 4, width: 4,
  })

  assert.equal(strictCoreSize([
    mask([0, 1, 2, 3], 'AABB'),
    mask([0, 1, 2, 3], 'AABB'),
  ]), 8)
  assert.equal(strictCoreSize([
    mask([0, 1, 2, 3], 'AAAA'),
    mask([0, 2], 'AA'),
  ]), 0)
})
