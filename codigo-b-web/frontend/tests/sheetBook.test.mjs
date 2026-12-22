import test from 'node:test'
import assert from 'node:assert/strict'
import { indexSheet, listenWords } from '../src/lib/sheetBook.ts'

const grid = { rows: ['ואב', 'גדה'], highlightPrimaryCells: ['0:1', '1:1'] }
const verse = { book: 'genesis', chapter: 3, verse: 24, start: 4147, end: 4213, cells: [1,2,3] }
const next = { book: 'genesis', chapter: 4, verse: 1, start: 4214, end: 4215, cells: [4,5] }
const sheet = { verses: [verse, next], unverified: 1 }

test('groups only present chapters; distinguishes a fragment from a complete verse', () => {
  const book = indexSheet(sheet, grid)
  assert.deepEqual(book.chapters.map(c => c.title), ['Génesis 3', 'Génesis 4'])
  assert.equal(book.unverified, 1)
  const first = book.chapters[0].passages[0]
  assert.equal(first.label, 'Génesis 3:24')
  assert.equal(first.complete, false)
  assert.equal(first.letters, 'אבג')
  assert.deepEqual(first.cells, ['0:1', '0:2', '1:0'])
  assert.equal(book.chapters[1].passages[0].complete, true)
  assert.deepEqual(indexSheet({ verses: [], unverified: 6 }, grid).chapters, [])
})

test('reflects rows, not columns or the canonical sound order, on aligned layers', () => {
  const result = indexSheet(sheet, { ...grid, flipped: true, rows: [...grid.rows].reverse() })
  const selected = result.chapters[0].passages[0]
  assert.equal(selected.letters, 'אבג')
  assert.deepEqual(selected.cells, ['1:1', '1:2', '0:0'])
})

test('incomplete, duplicated and out-of-bounds evidence never lights the wrong letter', () => {
  for (const cells of [[1, 1, 3], [1, 2, 6], [1, 2, 4], [1, 2]]) {
    assert.throws(() => indexSheet({ ...sheet, verses: [{ ...verse, cells }, next] }, grid))
  }
})

test('uses the displayed letters of the primary in query order and one path per added word', () => {
  const marks = [{ term: 'MARTE', cells: ['1:2', '0:1'] }, { term: 'MARTE', cells: ['0:0','0:1'] }]
  assert.deepEqual(listenWords({ pattern: 'ALIEN', letterPositions: [5, 2] }, grid, marks), [
    { term: 'ALIEN', letters: 'דא' }, { term: 'MARTE', letters: 'הא' },
  ])
})
