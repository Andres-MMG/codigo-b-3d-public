import test from 'node:test'
import assert from 'node:assert/strict'
import { reading, focusLetter, stackReading } from '../src/lib/passageReading.ts'

const verse = { book: 'genesis', chapter: 3, verse: 24, start: 4147, end: 4213 }
const adam = { verse, letter: 'א', position: 4155, cell: '15:27', terms: ['MARTE', 'MARTA'] }
const primary = { ...adam, position: 4162, terms: [], letter: 'ן' }

test('the exact Gen 3:24 aleph is explained, not other letters of that verse', () => {
  const passage = reading(adam)
  assert.equal(passage.label, 'Génesis 3:24')
  assert.equal(passage.url, 'https://www.sefaria.org/Genesis.3.24')
  assert.match(passage.summary, /Edén/)
  assert.equal(passage.adam, true)
  assert.equal(reading(primary).adam, false)
  assert.equal(reading({ ...adam, letter: 'ד' }).adam, false)
  assert.equal(reading({ ...adam, verse: null }), null)
  const exodus = reading({ ...primary, verse: { book: 'exodus', chapter: 14, verse: 21 } })
  assert.equal(exodus.label, 'Éxodo 14:21')
  assert.match(exodus.summary, /mar/)
  assert.equal(exodus.scope, 'Resumen del capítulo')
})

test('prioritizes a crossing even without a verified verse, otherwise the first verified letter', () => {
  const unknown = { ...adam, verse: null }
  assert.equal(focusLetter([primary, unknown]), unknown)
  assert.equal(focusLetter([{ ...unknown, terms: [] }, primary]), primary)
  assert.equal(focusLetter([]), undefined)
})

test('3D overview picks a real crossing; isolated sheets use only their own visible marks', () => {
  const layers = [{ highlightPrimaryCells: ['1:2'] }, { highlightPrimaryCells: ['4:5'] }]
  const terms = [{ term: 'MARTE', paths: [
    { sheet: 0, cells: ['4:5'] }, { sheet: 1, cells: ['4:5'] },
  ] }]
  const marks = [{ word: 'אדם', cells: [[0, 3, 4], [1, 4, 5]] }]
  assert.deepEqual(stackReading(layers, terms, marks, null), { sheet: 1, marks: [
    { term: 'MARTE', cells: ['4:5'] }, { term: 'אדם', cells: ['4:5'] },
  ] })
  assert.deepEqual(stackReading(layers, terms, marks, 0), { sheet: 0, marks: [
    { term: 'MARTE', cells: ['4:5'] }, { term: 'אדם', cells: ['3:4'] },
  ] })
  assert.deepEqual(stackReading(layers, [], [], null), { sheet: 0, marks: [] })
})

test('a marked 3D word stays a single playable path in displayed order on each layer', () => {
  const layers = [{ highlightPrimaryCells: ['1:2'] }]
  const marked = [{ word: 'אדם', cells: [[0, 3, 4], [0, 2, 3], [0, 1, 2]] }]
  assert.deepEqual(stackReading(layers, [], marked, 0).marks, [
    { term: 'אדם', cells: ['3:4', '2:3', '1:2'] },
  ])
})
