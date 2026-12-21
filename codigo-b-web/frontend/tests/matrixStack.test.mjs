import test from 'node:test'
import assert from 'node:assert/strict'
import { stackWindows, stackScene, commonSheets, asAssociation, matchingFindings, alignmentPattern, displayedTerms, originalRow, toggleMark } from '../src/lib/matrixStack.ts'

const layers = Array.from({ length: 11 }, (_, sheet) => ({
  skip: [8429, 1357, 4717, 4878][sheet] ?? 5000,
  rows: Array.from({ length: 31 }, (_, y) => 'א'.repeat(20) + ('ביתצוינ'[y - 12] ?? 'א') + 'א'.repeat(20)),
  highlightPrimaryCells: Array.from({ length: 7 }, (_, i) => (i + 12) + ':20'),
}))
const path = (sheet, ...cells) => ({ sheet, cells })
const associations = [
  { term: 'EEUU', pattern: 'וואא', paths: [path(0, '5:25', '6:29', '7:33', '8:37'), path(2, '0:0')] },
  { term: 'COIN', pattern: 'ניוצ', paths: [path(0, '6:15', '8:19', '10:23', '12:27')] },
  { term: 'MARKET', pattern: 'תאכראמ', paths: [path(0, '0:13', '1:14', '2:15', '3:16', '4:17', '5:18')] },
]
const between = { word: 'אבגד', crossings: 1, cells: [[2, 12, 19], [3, 12, 20], [4, 12, 21], [5, 12, 22]] }

test('hiding missing translations keeps glossed hits, respects sheet and crossing filters, and is reversible', () => {
  const translated = { ...between, gloss: 'palabra' }
  const local = { ...translated, cells: [[1, 1, 1], [1, 1, 2]] }
  const hits = [between, { ...between, gloss: ' ' }, translated, local, { ...local, gloss: null }]
  assert.deepEqual(matchingFindings(hits, true, true, 2, true), [translated])
  assert.deepEqual(matchingFindings(hits, false, false, null, true), [local])
  assert.deepEqual(matchingFindings(hits, true, false, 1, true), [])
  assert.deepEqual(matchingFindings(hits, true, true, 2), hits.slice(0, 3))
})

test('preserves all original descriptors or rejects the whole set; never pads or truncates', () => {
  const results = layers.map((layer, i) => ({ startPosition: i + 1, skip: layer.skip, letterPositions: Array(7) }))
  assert.deepEqual(stackWindows(results), layers.map(({ skip }, i) => ({ position: i + 1, distance: skip, length: 7 })))
  assert.deepEqual(stackWindows([]), [])
  assert.throws(() => stackWindows(Array(65).fill(results[0])))
})

test('eleven complete primaries and three associated terms share fixed layers; only the first contains all three', () => {
  const scene = stackScene(layers, associations)
  assert.deepEqual(commonSheets(associations), [0])
  assert.deepEqual(commonSheets([]), [])
  assert.deepEqual(commonSheets([...associations, { paths: [] }]), [])
  assert.equal(scene.layers.length, 11)
  assert.deepEqual(scene.shared, [])
  const primaries = scene.paths.filter(p => p.term === 0)
  assert.equal(primaries.length, 11)
  for (const [z, { points }] of primaries.entries()) {
    assert.equal(points.map(p => p.letter).join(''), 'ביתצוינ')
    assert.ok(points.every((p, i) => p.x === 20 && p.y === 12 + i && p.z === z))
  }
  assert.deepEqual(stackScene(layers, associations, 0).paths.map(p => p.term), [0, 1, 2, 3])
  assert.deepEqual(stackScene(layers, associations, 3).paths.map(p => p.term), [0])
})

test('highlighting intersheet discoveries neither moves sheets nor shares cells across z', () => {
  const base = stackScene(layers, [])
  const scene = stackScene(layers, [], null, between, 5)
  assert.deepEqual(scene.layers, base.layers)
  assert.equal(scene.focus, 5)
  assert.equal(scene.shared.length, 1)
  assert.equal(scene.shared[0], scene.paths.at(-1).points[1].position)
  assert.deepEqual(scene.paths.at(-1).points.map(p => p.letter), ['א','ב','א','א'])
  const within = { cells: [[0, 1, 2], [0, 1, 3]], crossings: 0 }
  assert.deepEqual(matchingFindings([between, within], true, true, null), [between])
  assert.deepEqual(matchingFindings([between, within], false, false, 0), [within])
  assert.deepEqual(matchingFindings([between, within], false, false, 1), [])
})

test('archive conversion respects zero hits, matrix indices and real intersections', () => {
  const assoc = asAssociation(layers, { term: 'ABC', pattern: 'אבג', paths: [path(2, '12:20', '12:21')] })
  assert.deepEqual(assoc.indices, [2])
  assert.deepEqual(assoc.items.get(2).intersections, ['12:20'])
  assert.deepEqual(asAssociation(layers, { paths: [] }).indices, [])
})

test('alignment uses the requested reading direction without hard-coded words or sheet numbers', () => {
  assert.equal(alignmentPattern({ language: 'latin', searchPattern: 'ניוצתיב' }), 'ביתצוינ')
  assert.equal(alignmentPattern({ language: 'hebrew', searchPattern: 'אבגד' }), 'אבגד')
  assert.equal(alignmentPattern({ language: 'latin', searchPattern: 'גבא' }), 'אבג')
})

test('reflect only the displayed desktop markers and keep 2D associations untouched', () => {
  const aligned = layers.map((layer, i) => ({ ...layer, flipped: [0, 4, 6, 7].includes(i) }))
  const transformed = displayedTerms(aligned, associations)
  assert.deepEqual(transformed[0].paths[0].cells, ['25:25', '24:29', '23:33', '22:37'])
  assert.deepEqual(transformed[0].paths[1], associations[0].paths[1])
  assert.deepEqual(asAssociation(aligned, associations[0]).items.get(0).paths, [['5:25', '6:29', '7:33', '8:37']])
  assert.equal(originalRow(aligned[0], 0), 30)
  assert.equal(originalRow(aligned[2], 1), 1)
  assert.deepEqual(displayedTerms(aligned, transformed), associations)
  const scene = stackScene(aligned, transformed)
  assert.equal(scene.layers.length, 11)
  assert.equal(scene.paths.find(p => p.term === 1).points[0].y, 25)
})

test('inter-sheet filter includes every path touching the selected sheet, not just its starting layer', () => {
  assert.deepEqual(matchingFindings([between], true, true, 4), [between])
  assert.deepEqual(matchingFindings([between], true, true, 6), [])
})

const across = { word: 'אאאא', cells: [[2, 12, 18], [2, 12, 19], [2, 12, 20], [2, 12, 21]] }
const otherSheet = { ...across, cells: across.cells.map(([, y, x]) => [6, y, x]) }

test('marks accumulate per occurrence, and toggling one off leaves the other colors and paths intact', () => {
  const first = toggleMark(new Map(), across, 4)
  const both = toggleMark(first, otherSheet, 5)
  const remaining = toggleMark(both, across, 4)
  assert.deepEqual([...first.keys()], [across])
  assert.deepEqual([...both.keys()], [across, otherSheet])
  assert.deepEqual([...remaining], [[otherSheet, 5]])
  assert.equal(toggleMark(remaining, otherSheet, 5).size, 0)
})

test('in-sheet and transversal marks share actual cells and survive previews alongside manual terms', () => {
  const marks = new Map([[across, 4], [between, 5]])
  const scene = stackScene(layers, associations, null, undefined, undefined, marks)
  assert.deepEqual(scene.paths.map(p => p.term), [...Array(11).fill(0), 1, 1, 2, 3, 4, 5])
  const [flat, diagonal] = scene.paths.slice(-2)
  assert.deepEqual(scene.shared.sort(), [flat.points[2].position, diagonal.points[0].position, diagonal.points[1].position].sort())
  const preview = stackScene(layers, associations, null, otherSheet, 6, marks)
  assert.deepEqual(preview.paths.slice(0, -1), scene.paths)
  assert.equal(preview.paths.at(-1).term, 6)
  assert.equal(preview.focus, undefined, 'do not fade the crossword while previewing')
  assert.deepEqual(stackScene(layers, associations, null, across, 4, marks).paths, scene.paths)
})

test('an enlarged sheet shows only its actual marked letters and going back restores the full diagonal', () => {
  const marks = new Map([[across, 4], [between, 5]])
  const detail = stackScene(layers, [], 2, undefined, undefined, marks)
  assert.deepEqual(detail.paths.map(p => p.term), [0, 4, 5])
  assert.deepEqual(detail.paths.at(-1).points, [detail.paths[1].points[1]])
  assert.deepEqual(stackScene(layers, [], 0, undefined, undefined, marks).paths.map(p => p.term), [0])
  const restored = stackScene(layers, [], null, undefined, undefined, marks)
  assert.deepEqual(restored.paths.at(-1).points.map(p => [p.z, p.y, p.x]), between.cells)
})
