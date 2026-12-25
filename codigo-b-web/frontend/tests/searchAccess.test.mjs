import assert from 'node:assert/strict'
import test from 'node:test'

import { searchAccessIssue, describeCell } from '../src/lib/searchAccess.ts'

const valid = {
  pattern: 'BITCOIN', language: 'latin', minSkip: 1, maxSkip: 10000, maxResults: 10000,
}

test('flags Latin input before a default Hebrew search reaches the API', () => {
  const issue = searchAccessIssue({ ...valid, pattern: 'AMOR', language: 'hebrew' })

  assert.equal(issue?.kind, 'alphabet')
  assert.equal(issue?.switchTo, 'latin')
  assert.match(issue?.message ?? '', /Latino/)
})

test('flags Hebrew input before a Latin search reaches the API', () => {
  const issue = searchAccessIssue({ ...valid, pattern: 'אהבה', language: 'latin' })

  assert.equal(issue?.kind, 'alphabet')
  assert.equal(issue?.switchTo, 'hebrew')
})

test('flags invalid bounds without replacing an existing result', () => {
  const issue = searchAccessIssue({ ...valid, minSkip: 8, maxSkip: 2 })

  assert.equal(issue?.kind, 'bounds')
  assert.match(issue?.message ?? '', /máximo/i)
})

test('accepts a working Latin example with valid bounds', () => {
  assert.equal(searchAccessIssue(valid), null)
})

test('mixed alphabets do not send the user back and forth between language choices', () => {
  for (const language of ['hebrew', 'latin']) {
    const issue = searchAccessIssue({ ...valid, language, pattern: 'אBC' })
    assert.match(issue.message, /mezcla/)
    assert.equal(issue.switchTo, undefined)
  }
})

test('an isolated primary is labeled but only overlapping marks are crossings', () => {
  assert.equal(describeCell(1, 2, 'ב', ['BITCOIN'], true, false), 'Coordenada 1, 2; letra ב; marcas: BITCOIN')
  assert.match(describeCell(1, 2, 'ב', ['BITCOIN', 'B'], true, false), /; cruce$/)
  assert.match(describeCell(1, 2, 'ב', ['BITCOIN'], true, true), /; cruce$/)
  assert.match(describeCell(1, 2, 'ב', [], false, false), /sin marcas$/)
})
