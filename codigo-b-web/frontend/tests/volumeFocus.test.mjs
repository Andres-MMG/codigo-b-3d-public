import test from 'node:test'
import assert from 'node:assert/strict'
import { buildRows, sheetLabels, focusId, sceneFor, sheetTiles, visibleRows, focusPaths } from '../src/lib/volumeFocus.ts'

const primary = { term: 0, positions: [71495, 70138, 68781, 67424, 66067, 64710, 63353], letters: 'ניוצתיב' }
const other = { term: 1, positions: [64706, 64707, 64708, 64709, 64710, 64711], letters: 'מרגלימ' }
const shape = { width: 59, height: 23, layers: 225, paths: [primary, other], terms: ['BITCOIN', 'מרגלים'] }
const sheets = [{ z: 47, count: 3, items: [
  { ...other, word: 'מרגלים', gloss: 'Espías', shared: [64710] },
  { word: 'אבדג', gloss: null, positions: [64713, 64714, 64715, 64716], letters: 'אבדג', shared: [] },
]}, { z: 46, count: 1, items: [
  {word: 'אבדג', gloss: 'Ejemplo', positions: [63353, 63354, 63355, 63356], letters: 'אבדג', shared: [63353]},
]}]

test('each sheet is labelled by the actual contribution, including a single-sheet word', () => {
  assert.deepEqual(sheetLabels(primary, shape).map(s => s.z + 1), [53, 52, 51, 50, 49, 48, 47])
  assert.deepEqual(sheetLabels(other, shape), [{ z: 47, letters: 'מרגלימ' }])
})
test('requested partners precede ranked findings, with no duplicate paths', () => {
  const rows = buildRows(shape, 0, sheets)
  assert.deepEqual(rows.map(r => r.path.positions[0]), [64706, 63353, 64713])
  assert.equal(rows[0].gloss, 'Espías')
  assert.equal(new Set(rows.map(row => row.path.term)).size, rows.length)
})
test('hover temporarily overrides a pinned result, and shared cells are exact', () => {
  const rows = buildRows(shape, 0, sheets)
  assert.equal(focusId(9, 3), 9)
  assert.equal(focusId(undefined, 3), 3)
  assert.equal(focusId(0, 3), 0)
  const scene = sceneFor(shape, [primary, rows[1].path], [], rows[1].path.term)
  assert.deepEqual(scene.shared, [63353])
  assert.equal(scene.focus, rows[1].path.term)
  assert.deepEqual(scene.paths[1].points.map(point => point.position), rows[1].path.positions)
})
test('batch tiles provide actual context for outlying discoveries and final cells', () => {
  const path = {term:8,letters:'אבגד',positions:[304855,304856,304857,304858]}
  const tiles = sheetTiles(shape, [path], [])
  assert.ok(tiles.length)
  assert.deepEqual(sheetTiles(shape, [path], tiles), [])
  assert.ok(tiles.every(t => t.z === 224 && t.x >= 0 && t.y >= 0))
})

test('filtering one sheet and previewing the ninth finding do not replace the primary', () => {
  const rows = buildRows(shape, 0, sheets)
  assert.equal(visibleRows(rows, 47).length, 2)
  assert.equal(visibleRows(rows, 46).length, 1)
  const ninth = { ...rows[1], path: { ...rows[1].path, term: 9 } }
  const initial = [primary, other]
  assert.deepEqual(focusPaths(primary, initial, [ninth], 9), [primary, ninth.path])
  assert.equal(focusPaths(primary, initial, [ninth], undefined), initial)
})
