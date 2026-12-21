import test from 'node:test'
import assert from 'node:assert/strict'
import { filterFindings, relatedEntries, findPages, validScan } from '../src/lib/discovery.ts'

const money = { word: 'הכסף', gloss: 'el dinero / la plata', cells: ['14:8','14:9','14:10','14:11'], crossings: [] }
const spies = { word: 'מרגלים', gloss: 'espías', cells: ['13:16','13:17','13:18','13:19','13:20','13:21'], crossings: ['13:20'] }

test('the translation checkbox hides unlabeled words without modifying the scan', () => {
  const scan = { page: 0, items: [spies, { ...money, gloss: null }] }
  assert.deepEqual(filterFindings([scan], '', false, true).map(hit => hit.item), [spies])
  assert.equal(filterFindings([scan], '', false, false).length, 2)
})
const page = { run: 'a', page: 1, mode: 'adjacent', minimum: 4, items: [money, spies], vocabulary: 11236 }

test('filters by Spanish, normalized Hebrew and actual crossings without dropping location', () => {
  assert.equal(filterFindings([page], 'plata', false, false)[0].page, 1)
  assert.equal(filterFindings([page], 'הכספ', false, false)[0].item, money)
  assert.equal(filterFindings([page], 'espias', true, true)[0].item, spies)
  assert.deepEqual(filterFindings([page], 'plata', true, false), [])
  assert.equal(findPages([page], 'dinero')[0].page, 1)
})

test('rejects duplicate or invalid cells and fake intersections in backup pages', () => {
  assert.ok(validScan(page, 2))
  assert.equal(validScan(page, 1), false)
  for (const hit of [{...money, cells:['31:0']}, {...money, crossings:['0:0']}, {...money, cells:['0:1','0:1','0:1','0:1']}]) {
    assert.equal(validScan({...page,items:[hit]}, 2), false)
  }
})

function run(id, positions, digest='same') {
  return { id, form:{pattern:id}, response:{meta:{corpus:{sha256:digest}},results:positions.map(letterPositions=>({letterPositions}))} }
}
test('compares exact canonical positions, including backward hits, across same-corpus queries only', () => {
  const current = run('a',[[32,31,30],[2,9,16]])
  const other = run('b',[[11,22,33],[30,31,32],[8,9,10]])
  const links=relatedEntries(current, [current, other, run('other corpus',[[31]],'different'),run('absent',[])])
  assert.deepEqual(links.map(l=>[l.entry.id,l.page,l.otherPage,l.shared]),[['b',0,1,[30,31,32]],['b',1,2,[9]]])
})
