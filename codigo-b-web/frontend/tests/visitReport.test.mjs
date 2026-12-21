import test from 'node:test'
import assert from 'node:assert/strict'
import { completeDaily, countryLabel, sourceLabel, chartMax } from '../src/lib/visitReport.ts'

test('completes the UTC thirty-day series with zero days in order', () => {
  const daily = completeDaily([{ date: '2025-01-01', count: 4 }, { date: '2025-01-03', count: 2 }], new Date('2025-01-03T14:00:00Z'))
  assert.equal(daily.length, 30)
  assert.deepEqual(daily.at(-1), { date: '2025-01-03', count: 2 })
  assert.deepEqual(daily.at(-2), { date: '2025-01-02', count: 0 })
  assert.deepEqual(daily[0], { date: '2024-12-05', count: 0 })
})

test('uses safe Spanish labels for countries and traffic sources', () => {
  assert.equal(countryLabel('ES'), 'España')
  assert.equal(countryLabel('ZZ'), 'Desconocido')
  assert.equal(sourceLabel('youtube'), 'YouTube')
  assert.equal(sourceLabel('other'), 'Otro')
  assert.equal(sourceLabel('unknown'), 'Otro')
})

test('chart scale remains useful for an empty report', () => {
  assert.equal(chartMax([{ date: '2025-01-01', count: 0 }]), 1)
  assert.equal(chartMax([{ date: '2025-01-01', count: 9 }]), 9)
})
