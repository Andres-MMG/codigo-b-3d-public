import assert from 'node:assert/strict'
import test from 'node:test'
import { researchExamples, resolveShortcut, videoExample } from '../src/lib/searchExamples.ts'
import { references } from '../src/lib/wordPins.ts'

test('each research shortcut replays the measured interval and points to a sheet with the pair', () => {
  const pairs = new Map()
  for (const item of researchExamples) {
    const { form, associatedTerm } = resolveShortcut(item)
    assert.equal(form.minSkip, 1)
    assert.equal(form.direction, 'both')
    assert.equal(form.language, /[א-ת]/u.test(item.pattern) ? 'hebrew' : 'latin')
    assert.ok(item.presence > 0 && item.presence <= item.sheets && item.sheets <= 64)
    assert.ok(item.sheet > 0 && item.sheet <= item.sheets)
    assert.ok(!item.crossings.length || item.crossings.includes(item.sheet))
    pairs.set(form.pattern + '/' + associatedTerm, [form.maxSkip, item.sheet])
  }
  assert.deepEqual(pairs.get('ALIEN/MARTE'), [25, 1])
  assert.deepEqual(pairs.get('ALIEN/MARTA'), [25, 1])
  assert.deepEqual(pairs.get('VATICANO/PAPA'), [10000, 2])
  assert.deepEqual(pairs.get('FUTURO/HUMANO'), [2000, 35])
  assert.deepEqual(pairs.get('EGIPTO/NILO'), [500, 1])
  assert.deepEqual(pairs.get('ESFERA/ORBE'), [1000, 2])
  assert.deepEqual(pairs.get('GUERRA/PAZ'), [1000, 9])
  assert.deepEqual(pairs.get('GALAXIA/SOL'), [10000, 1])
  assert.deepEqual(pairs.get('TIEMPO/VIAJE'), [1000, 4])
  assert.deepEqual(pairs.get('PORTAL/LUZ'), [1000, 6])
  assert.deepEqual(pairs.get('MENTE/ALMA'), [25, 1])
  assert.deepEqual(pairs.get('שערהשמים/סלם'), [1, 1])
  assert.equal(pairs.size, researchExamples.length)
})

test('explicit replay adds only its own secondary and does not duplicate existing references', () => {
  assert.deepEqual(references('ALIEN'), [])
  assert.deepEqual(references('ALIEN', 'MARTE').map(w => w.term), ['MARTE'])
  assert.deepEqual(references('ALIEN', 'MARTA').map(w => w.term), ['MARTA'])
  assert.deepEqual(references('USER', 'MOON').map(w => w.term), ['MOON'])
  assert.deepEqual(references('BITCOIN', 'coin'), references('BITCOIN'))
  assert.equal(references(videoExample.pattern, 'CRIMEN').length, 25)
  assert.equal(references(videoExample.pattern, 'MARTE').length, 26)
})
