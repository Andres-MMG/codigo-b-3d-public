import { test } from 'node:test'
import assert from 'node:assert/strict'
import { nativeSheets, routeCloud, mirrorCloud, connect, strict, numberLetter } from '../src/lib/geometryLab.ts'

const mask = { cells: [0, 3], letters: 'אא', axis: 'vertical', left: 0, top: 0, width: 4, height: 4 }
const cloud = mirrorCloud([mask, mask, { ...mask, letters: 'בב' }])
test('mirror core preserves four exact corners, prunes leaves recursively; nearest axes do not impose pairs', () => {
  const result = connect(cloud, strict)
  assert.deepEqual(result.live, [0, 1, 2, 3])
  assert.equal(result.edges.length, 4)
  assert.equal(connect(cloud, { ...strict, mirrors: false }).live.length, 0)
  assert.equal(connect(cloud, { ...strict, rule: 'axes', mirrors: false, match: 'all' }).edges.length, 7)
  const line = mirrorCloud([mask, mask, mask])
  assert.deepEqual(connect(line, { ...strict, mirrors: false }).live, [])
  assert.equal(connect(line, { ...strict, mirrors: false, minimum: 1 }).live.length, 6)
})
test('ordinal, conventional gematria, final forms, digital roots and audible notes', () => {
  const shin = numberLetter('ש')
  assert.deepEqual([shin.ordinal, shin.value, shin.root], [21, 300, 3])
  assert.deepEqual(numberLetter('ך'), numberLetter('כ'))
  assert.ok(shin.hz > 0)
  const two = mirrorCloud([mask, { ...mask, letters: 'יי' }])
  assert.equal(connect(two, strict).edges.length, 0)
  assert.equal(connect(two, { ...strict, match: 'root' }).edges.length, 4)
  assert.equal(connect(two, { ...strict, match: 'pitch' }).edges.length, 4)
})
test('26 neighbours exclude self, respect row boundaries and count same-plane cells unlike adjacent sheets', () => {
  const small = mirrorCloud([{...mask, cells:[0, 1, 40, 41], letters:'אאאא'}, {...mask, cells:[42,43]}])
  const options = {...strict, rule:'neighbours', minimum:0, mirrors:false}
  const result = connect(small, options)
  assert.deepEqual(result.neighbours, [3,4,0,3,4,2])
  assert.equal(connect(small, {...options, rule:'near'}).edges.length, 4)
  assert.equal(connect(small, {...options, rule:'radius', radius:1}).edges.length, 3)
})
test('fold overlays partners while retaining original coordinates and IDs', () => {
  const points = mirrorCloud([mask, { ...mask, cells:[0,123], axis:'horizontal' }]).points
  assert.deepEqual(points.map(p=>[p.x,p.y,p.foldX,p.foldY]), [[0,0,0,0],[3,0,0,0],[0,0,0,0],[0,3,0,0]])
})
test('original sheet orientation, overlapping checked paths and manual marks preserve provenance', () => {
  const layers = [{ rows: ['דהו','אבג'], flipped: true, highlightPrimaryCells: ['1:0','1:1'] }]
  const sheets = nativeSheets(layers)
  assert.deepEqual(sheets, [{ rows: ['אבג','דהו'], primary:['0:0','0:1'] }])
  const words = [{ term:'MARTE', paths:[{sheet:0, cells:['1:1','0:1']}] }]
  const marks = [{ word:'test', cells:[[0,0,1],[0,0,2]] }]
  const points = routeCloud(layers, 'ALIEN', words, marks, false).points
  assert.deepEqual(points.map(p=>p.letter), ['א','ב','ה','ו'])
  assert.deepEqual(points[1].labels, ['ALIEN','MARTE'])
  assert.deepEqual(points[2].labels, ['MARTE','test'])
  assert.deepEqual(routeCloud(layers,'ALIEN', words, marks, true).points.map(p=>p.letter), ['א','ב','ו'])
})
