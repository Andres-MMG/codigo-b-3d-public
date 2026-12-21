import test from 'node:test'
import assert from 'node:assert/strict'
import { dateMatches, discoverDates, groupDates } from '../src/lib/dateMatches.ts'

const layer = (row, flipped = false) => ({
  rows: [row, 'ז'.repeat(row.length)], flipped, highlightPrimaryCells: ['0:0'],
})

test('browse dates without input, including a year too short for a standalone result', () => {
  const hits = discoverDates([layer('ידאבתת'), layer('אניסנתשפ', true)], null)
  const dates = hits.filter(hit => hit.origin === 'Fecha')
  // The first seven letters of 1 Nisan 5780 also spell 1 Nisan 5700.
  assert.deepEqual(dates.map(hit => hit.meaning).sort(), ['09/04/1940', '14/07/2040', '24/07/2040', '26/03/2020'])
  assert.equal(dates.find(hit => hit.sheet === 1).cells[0], '1:0')
  assert.ok(hits.every(hit => hit.origin !== 'Año' || hit.term.length >= 3))
  assert.equal(new Set(hits.map(hit => hit.id)).size, hits.length)
})

test('browsing a single sheet never infers a full date from just a year or an invalid day', () => {
  const layers = [layer('אניסנתשפ'), layer('תשפ'), layer('לאאבתת')]
  const hits = discoverDates(layers, 1)
  assert.deepEqual(hits.map(hit => [hit.sheet, hit.origin, hit.meaning]), [[1, 'Año', '5780 · solo año']])
  assert.equal(discoverDates(layers, 2).some(hit => hit.cells[0] === '0:0' && hit.origin === 'Fecha'), false)
  assert.deepEqual(discoverDates([layer('זזזז')], null), [])
})

test('the list shows a single year with its civil span and all its paths', () => {
  const hits = discoverDates([layer('תשפ'), layer('תשפ')], null)
  const groups = groupDates(hits)
  assert.equal(groups.length, 1)
  assert.equal(groups[0].label, '2019–2020 · 5780')
  assert.deepEqual(groups[0].pins.map(pin => pin.sheet), [0, 1])
})

test('a full date is distinguished from a year alone, even on a reflected sheet', () => {
  const hits = dateMatches([layer('אניסנתשפ', true), layer('תשפ')], null, '2020-03-25', '2020-03-27', false)
  const dates = hits.filter(hit => hit.origin === 'Fecha')
  assert.equal(dates.length, 1)
  assert.match(dates[0].meaning, /26\/03\/2020/)
  assert.equal(dates[0].sheet, 0)
  assert.equal(dates[0].cells[0], '1:0')
  assert.ok(dates[0].crosses)
  assert.deepEqual(hits.filter(hit => hit.origin === 'Año').map(hit => hit.sheet), [0, 1])
  assert.ok(hits.every(hit => hit.checked))
})

test('date scope and sunset use the chosen civil day, not a nearby year match', () => {
  const layers = [layer('אניסנתשפ'), layer('תשפ')]
  assert.equal(dateMatches(layers, 1, '2020-03-26', '', false).length, 1)
  assert.equal(dateMatches(layers, 0, '2020-03-25', '', true).filter(hit => hit.origin === 'Fecha').length, 1)
  assert.equal(dateMatches(layers, 0, '2020-03-25', '', false).filter(hit => hit.origin === 'Fecha').length, 0)
  for (const end of ['2019-01-01', '2024-05-01']) {
    assert.throws(() => dateMatches(layers, null, '2020-03-25', end, false), /366/)
  }
})
