import test from 'node:test'
import assert from 'node:assert/strict'
import { pathsFor, mergePins, stackTerms } from '../src/lib/wordPins.ts'
import { stackColor } from '../src/lib/volumeProjection.ts'
import { savedPins, sheetWords } from '../src/lib/sheetWords.ts'

const hit = (pattern, cells) => ({ pattern, paths: [cells], intersections: [] })
const hour = { term: 'רווה', gloss: 'Inglés · HOUR', source: 'en', kind: 'discovery',
  data: { items: [[0, hit('רווה', ['18:5','17:4','16:3','15:2'])]] } }
const other = pathsFor({ term: 'EEUU', origin: 'Tu búsqueda' }, new Map([
  [0, { pattern: 'וואא', paths: [['17:4','18:4','19:4','20:4'], ['1:4','2:4','3:4','4:4']], intersections: [] }],
  [1, hit('וואא', ['0:39','6:36','12:33','18:30'])],
]))

test('saved dictionary words accumulate with human labels, one stable color per word and both names at overlaps', () => {
  const pins = mergePins(other, savedPins(hour))
  const { entries, cells } = sheetWords(pins, 0)
  assert.equal(entries.length, 3)
  assert.deepEqual(stackTerms(pins).map(t => t.term), ['EEUU', 'HOUR'])
  assert.deepEqual(cells.get('17:4').map(item => item.term), ['EEUU','HOUR'])
  assert.equal(cells.get('1:4')[0].color, stackColor(1))
  assert.equal(cells.get('18:5')[0].color, stackColor(2))
  assert.equal(cells.has('0:39'), false)
  assert.equal(sheetWords(pins, 1).entries.length, 1)
})

test('turning off a path preserves other paths, colors and its row for reactivation', () => {
  const pins = mergePins(other, savedPins(hour))
  pins[0].checked = false
  const { entries, cells } = sheetWords(pins, 0)
  assert.equal(entries.length, 3)
  assert.equal(cells.has('20:4'), false)
  assert.equal(cells.get('17:4').length, 1)
  assert.equal(cells.get('17:4')[0].color, stackColor(2))
  assert.equal(cells.get('1:4')[0].color, stackColor(1))
  assert.equal(mergePins(pins, savedPins(hour)).length, 4)
})

test('restoring a previous search keeps the sheet and the translated Hebrew term', () => {
  const [pin] = savedPins({ term: 'ישראל', kind: 'discovery', gloss: 'Israel',
    data: { items: [[1,hit('ישראל', ['1:1','1:2','1:3','1:4','1:5'])]] } })
  assert.equal(pin.meaning, 'Israel')
  assert.equal(pin.sheet, 1)
  assert.equal(pin.origin, 'Diccionario')
  assert.equal(pin.checked, true)
  assert.equal(savedPins({ ...hour, kind: 'adjacent', term: 'hour' })[0].origin, 'Tu búsqueda')
})

test('the first four secondary swatches are visually distinct, including EEUU and YUAN', () => {
  const colors = sheetWords(['CRIMEN','EEUU','HOUR','YUAN'].map(term => ({...other[0], term})), 0)
    .entries.map(entry => entry.color.match(/[0-9a-f]{2}/gi).map(hex => parseInt(hex, 16)))
  for (const [i, color] of colors.entries()) for (const prior of colors.slice(0, i))
    assert.ok(Math.hypot(...color.map((channel, j) => channel - prior[j])) > 75)
})
