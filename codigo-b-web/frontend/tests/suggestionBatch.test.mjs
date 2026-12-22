import test from 'node:test'
import assert from 'node:assert/strict'
import { checkSheets, selectPaths, rememberLayers, currentPicks } from '../src/lib/suggestionBatch.ts'
import { stackTerms, visiblePins } from '../src/lib/wordPins.ts'
import { displayedTerms } from '../src/lib/matrixStack.ts'

const grid = { rows: ['גבא', 'הדא'], highlightPrimaryCells: ['0:0'] }
const signal = new AbortController().signal

test('one matrix read per missing sheet, not per word; keep unverified separate', async () => {
  const results = [{matrix: grid}, {id: 'second'}, {id: 'third'}]
  const calls = []
  const load = async (...args) => {
    calls.push(args)
    return { matrix: args[0].id === 'second' ? grid : null }
  }
  const batch = await checkSheets(results, ['ABG','ADH','XYZZY'], signal, load, () => {})
  assert.equal(batch.unavailable, 1)
  assert.deepEqual(calls.map(args => args[0].id), ['second', 'third'])
  assert.equal(calls.every(args => args.length === 2 && args[1] instanceof AbortSignal), true)
  assert.deepEqual(batch.pins.map(p => [p.term, p.sheet]), [['ABG',0],['ADH',0],['ABG',1],['ADH',1]])
})

test('bulk selection is shared by 2D and 3D, respects prior marks and can be undone', async () => {
  const results = [{}, {matrix:grid}]
  const layer = {...grid, flipped: true, rows: [...grid.rows].reverse(), highlightPrimaryCells:['1:0']}
  rememberLayers(results, [layer, {...grid, flipped:false}])
  const {pins} = await checkSheets(results, ['ABG','ADH'], signal, assert.fail, () => {})
  const prior = [{...pins[0], origin:'Caso'}]
  const picked = selectPaths(prior, pins, true, new Set([prior[0].id]))
  const group = [{ word: 'ADH', paths: pins.filter(p => p.term === 'ADH') }]
  assert.deepEqual([...currentPicks(group, picked, new Set())], ['ADH'])
  const manuallyCleared = picked.map(pin => pin.term === 'ADH' ? {...pin, checked: false} : pin)
  assert.equal(currentPicks(group, manuallyCleared, new Set(['ADH'])).size, 0)
  assert.equal(picked.length, 4)
  assert.equal(visiblePins(picked, '', 0).length, 2)
  assert.equal(picked.find(item => item.sheet === 0 && item.term === 'ABG').crosses, true)
  const scene = displayedTerms([layer, {...grid, flipped:false}], stackTerms(picked))
  assert.deepEqual(scene[0].paths.map(p => p.cells[0]), ['1:0','0:0'])
  assert.deepEqual(selectPaths(picked, pins, false, new Set([prior[0].id])).filter(p => p.checked), prior)
})

test('cancelling a matrix read discards all late matches', async () => {
  const controller = new AbortController()
  const load = async () => { controller.abort(); return {matrix:grid} }
  await assert.rejects(checkSheets([{}], ['ABG'], controller.signal, load, assert.fail), {name:'AbortError'})
})

test('a failed read never labels the remaining sheets as misses or retries the server', async () => {
  let calls = 0
  const load = async () => { calls++; throw Error('busy') }
  const batch = await checkSheets([{matrix:grid},{},{}], ['ABG'], signal, load, () => {})
  assert.equal(calls, 1)
  assert.equal(batch.unavailable, 2)
  assert.equal(batch.pins.length, 1)
})
