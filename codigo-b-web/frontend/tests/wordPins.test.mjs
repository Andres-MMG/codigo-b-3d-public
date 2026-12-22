import test from 'node:test'
import assert from 'node:assert/strict'
import { references, pathsFor, mergePins, visiblePins, stackTerms, selectedCells } from '../src/lib/wordPins.ts'
import * as examples from '../src/lib/searchExamples.ts'

test('manual input and shortcuts use the same documented references, without inventing video claims', () => {
  assert.deepEqual(references('covid19')[0], { term: 'CRIMEN', origin: 'Video' })
  for (const [primary, word] of [
    ['יצחקרבין', 'רוצחאשרירצח'], ['הנשיאקנדי', 'דאלאס'], ['פרלהרבור', 'הוואי'],
    ['היטלר', 'נאצי'], ['לינקולן', 'נשיא'], ['BITCOIN', 'EEUU'],
  ]) assert.ok(references(primary).some(r => r.term === word))
  assert.deepEqual(references('unrelated'), [])
})

test('COVID19 uses all 25 probes once, including the Hebrew year and the Spanish Ñ', () => {
  const sources = references(' covid19 ')
  const expected = 'CRIMEN 5780 EEUU IRAN CHINA ESPAÑA ITALIA RUSIA OMS PUTIN YUAN EURO DOLAR ELITE PLAN HAMBRE ARMA NUEVO WAR DIE GUERRA MUERTE CURA ALIEN ALIENIGENA'.split(' ')
  assert.deepEqual(sources.map(word => word.term), expected)
  assert.deepEqual(sources.map(word => examples.probeFor(word.term).pattern),
    expected.map(term => term === '5780' ? 'תשפ' : term))
  assert.equal(examples.probeFor('5780').language, 'hebrew')
  assert.equal(examples.probeFor('ESPAÑA').language, 'latin')
  assert.deepEqual(sources.filter(w => w.origin === 'Video').map(w => w.term), ['CRIMEN'])
})

const line = ['25:34', '24:35', '23:36', '22:37']
const variable = ['0:17', '3:22', '6:27', '9:32']
const input = { term: 'YUAN', origin: 'Tu búsqueda' }
const match = paths => ({ pattern: 'נאוי', paths, intersections: [] })

test('non-crossing user paths stay checkable by label and sheet even without dictionary glosses', () => {
  const pins = pathsFor(input, new Map([[0, match([variable, line])], [1, match([variable])]]))
  assert.equal(visiblePins(pins, 'yuan', null).length, 3)
  assert.equal(visiblePins(pins, 'נאוי', 1).length, 1)
  assert.equal(visiblePins(pins, 'yuan', 2).length, 0)
  assert.equal(visiblePins(pins, 'EEUU', 0).length, 0)
  assert.ok(pins.every(pin => pin.checked && !pin.crosses))
  assert.equal(stackTerms(pins)[0].paths.length, 3)
})

test('the same path in reverse is one checkbox; reloading references respects a manual uncheck', () => {
  const pins = pathsFor(input, new Map([[0, match([line])]]))
  pins[0].checked = false
  const repeated = pathsFor(input, new Map([[0, match([[...line].reverse(), variable])]]))
  const merged = mergePins(pins, repeated)
  assert.equal(merged.length, 2)
  assert.deepEqual(stackTerms(merged)[0].paths, [{ sheet: 0, cells: variable }])
  assert.deepEqual(selectedCells(merged, 0, match([[...line].reverse()])), variable)
  assert.deepEqual(selectedCells(merged, 1, null), [])
})

test('new searches appear ahead of example rows without changing the drawing order', () => {
  const example = pathsFor({ term: 'CRIMEN', origin: 'Video' }, new Map([[0, match([variable])]]))
  const saved = mergePins(example, pathsFor(input, new Map([[0, match([line])]])))
  assert.deepEqual(visiblePins(saved, '', null).map(pin => pin.term), ['YUAN', 'CRIMEN'])
  assert.deepEqual(stackTerms(saved).map(term => term.term), ['CRIMEN', 'YUAN'])
})

test('meaning, crossing and origin belong to the actual path and not the whole page', () => {
  const source = { term: 'דאלאס', origin: 'Ejemplo', meaning: 'Dallas' }
  const pins = pathsFor(source, new Map([[2, { ...match([line, variable]), intersections: ['25:34'] }]]))
  assert.deepEqual(visiblePins(pins, 'dallas', 2).map(pin => pin.crosses), [true, false])
  assert.equal(pins[0].origin, 'Ejemplo')
})
