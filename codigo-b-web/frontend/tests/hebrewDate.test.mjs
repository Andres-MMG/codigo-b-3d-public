import test from 'node:test'
import assert from 'node:assert/strict'
import { convertDate } from '../src/lib/hebrewDate.ts'

test('civil dates give Hebrew day, month and year, including both Adars in leap years', () => {
  assert.deepEqual(convertDate('2024-03-24'), { day: 14, month: 'adar II', year: 5784, letters: 'תשפד' })
  assert.equal(convertDate('2024-02-29').month, 'adar I')
  assert.deepEqual(convertDate('2020-03-26'), { day: 1, month: 'nisan', year: 5780, letters: 'תשפ' })
})

test('after sunset advances the civil day, including Rosh Hashanah', () => {
  assert.equal(convertDate('2024-10-02').year, 5784)
  assert.deepEqual(convertDate('2024-10-02', true), convertDate('2024-10-03'))
  assert.equal(convertDate('2024-10-02', true).letters, 'תשפה')
})

test('invalid or incomplete dates are not silently moved to another month', () => {
  for (const input of ['', '2023-02-29', '2020-04-31', '2024-02', '0000-01-01']) assert.equal(convertDate(input), null)
})
