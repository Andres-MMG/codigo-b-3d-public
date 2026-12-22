import test from 'node:test'
import assert from 'node:assert/strict'
import { localAssociations } from '../src/lib/localAssociations.ts'

const matrix = (rows, highlightPrimaryCells = []) => ({ rows, highlightPrimaryCells })

test('finds a forward Latin association and keeps its sheet and origin', () => {
  const pins = localAssociations(matrix(['גבא'], ['0:1']), 4, ['ABG'])
  assert.equal(pins.length, 1)
  assert.deepEqual(pins[0].cells, ['0:0', '0:1', '0:2'])
  assert.equal(pins[0].sheet, 4)
  assert.equal(pins[0].origin, 'IA')
  assert.equal(pins[0].crosses, true)
})

test('tries the reversed first association and deduplicates repeated terms', () => {
  const pins = localAssociations(matrix(['אבג']), 2, ['ABG', 'ABG'])
  assert.equal(pins.length, 1)
  assert.deepEqual(pins[0].cells, ['0:0', '0:1', '0:2'])
})

test('matches accents and Spanish Ñ with the native Latin transcription', () => {
  const rows = ['ראלוד', 'אינאפסא']
  const pins = localAssociations(matrix(rows), 0, ['DÓLAR', 'ESPAÑA'])
  assert.deepEqual(pins.map(pin => pin.term), ['DÓLAR', 'ESPAÑA'])
  assert.deepEqual(pins[0].cells, ['0:0', '0:1', '0:2', '0:3', '0:4'])
  assert.deepEqual(pins[1].cells, ['1:0', '1:1', '1:2', '1:3', '1:4', '1:5', '1:6'])
})

test('normalizes Hebrew final letters and omits invalid terms or misses', () => {
  const pins = localAssociations(matrix(['כבא']), 1, ['ABK', 'AB', 'A B', '123', 'NOTFOUND'])
  assert.equal(pins.length, 1)
  assert.equal(pins[0].term, 'ABK')
  assert.deepEqual(pins[0].cells, ['0:0', '0:1', '0:2'])
})

test('keeps a diagonal and vertical path from the eight adjacent directions', () => {
  const diagonal = localAssociations(matrix(['גxx', 'xבx', 'xxא']), 0, ['ABG'])
  assert.ok(diagonal.some(pin => pin.cells.join('|') === '0:0|1:1|2:2'))
  const vertical = localAssociations(matrix(['ג', 'ב', 'א']), 0, ['ABG'])
  assert.ok(vertical.some(pin => pin.cells.join('|') === '0:0|1:0|2:0'))
})
