import test from 'node:test'
import assert from 'node:assert/strict'
import { passageLetters } from '../src/lib/passageLetters.ts'

const eden = { book: 'genesis', chapter: 3, verse: 24, start: 4147, end: 4213 }
const exile = { book: 'genesis', chapter: 3, verse: 23, start: 4105, end: 4146 }

function canonicalGrid() {
  const rows = Array.from({ length: 31 }, () => 'x'.repeat(41))
  for (const [column, letter] of [[6, 'א'], [13, 'ל'], [20, 'י'], [27, 'א'], [34, 'ן']])
    rows[15] = rows[15].slice(0, column) + letter + rows[15].slice(column + 1)
  return {
    rows,
    highlightPrimaryCells: ['15:6', '15:13', '15:20', '15:27', '15:34'],
  }
}

test('maps reversed ALIEN input to exact native cells and preserves the 4155 verse crossing', () => {
  const result = { letterPositions: [4162, 4155, 4148, 4141, 4134] }
  const marks = [
    { term: 'MARTE', cells: ['15:27', '4:4'] },
    { term: 'MARTA', cells: ['15:27'] },
    { term: 'OTRA', cells: ['15:26'] },
    { term: 'MARTE', cells: ['15:27'] },
  ]

  const letters = passageLetters(result, canonicalGrid(), marks, [eden, eden, eden, exile, exile])

  assert.deepEqual(letters.map(({ position, cell, letter }) => ({ position, cell, letter })), [
    { position: 4162, cell: '15:34', letter: 'ן' },
    { position: 4155, cell: '15:27', letter: 'א' },
    { position: 4148, cell: '15:20', letter: 'י' },
    { position: 4141, cell: '15:13', letter: 'ל' },
    { position: 4134, cell: '15:6', letter: 'א' },
  ])
  assert.deepEqual(letters[1].terms, ['MARTE', 'MARTA'])
  assert.equal(letters[1].verse, eden)
  assert.equal(letters[3].verse, exile)
})

test('does not attach an in-length verse when its source range excludes that letter', () => {
  const result = { letterPositions: [4162, 4155, 4148, 4141, 4134] }
  const letters = passageLetters(result, canonicalGrid(), [], [eden, exile, eden, exile, exile])

  assert.equal(letters[1].verse, null)
  assert.equal(letters[2].verse, eden)
})

test('uses displayed coordinates for reflected stack layers without assigning evidence to another sheet', () => {
  const result = { letterPositions: [1, 2, 3] }
  const grid = {
    rows: ['CBA'],
    highlightPrimaryCells: ['0:0', '0:1', '0:2'],
    flipped: true,
  }
  const marks = [{ term: 'solo-en-esta-hoja', cells: ['0:2'] }, { term: 'otra-hoja', cells: ['1:0'] }]

  const letters = passageLetters(result, grid, marks, [null, null, null])

  assert.deepEqual(letters.map(({ position, cell, letter, terms }) => ({ position, cell, letter, terms })), [
    { position: 1, cell: '0:2', letter: 'A', terms: ['solo-en-esta-hoja'] },
    { position: 2, cell: '0:1', letter: 'B', terms: [] },
    { position: 3, cell: '0:0', letter: 'C', terms: [] },
  ])
})

test('does not invent a mapping from unequal grid evidence or unaligned verse evidence', () => {
  const result = { letterPositions: [7, 8, 9] }
  const grid = { rows: ['ABC'], highlightPrimaryCells: ['0:0', '0:1'] }
  assert.deepEqual(passageLetters(result, grid, [], null), [])

  const complete = { rows: ['ABC'], highlightPrimaryCells: ['0:0', '0:1', '0:2'] }
  const letters = passageLetters(result, complete, [], [eden])
  assert.deepEqual(letters.map(({ verse: reference }) => reference), [null, null, null])
})