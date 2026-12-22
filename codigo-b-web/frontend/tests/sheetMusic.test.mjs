import assert from 'node:assert/strict'
import test from 'node:test'
import {
  GENESIS_3_24_HEBREW,
  GENESIS_3_24_SOURCE,
  createGenesis324Score,
  extractScoreSigns,
  makeWordScore,
  makeVerseScore,
} from '../src/lib/sheetMusic.ts'

test('keeps Genesis 3:24 cantillation marks in their source order', () => {
  assert.equal(GENESIS_3_24_SOURCE, 'https://gloss.ibc.oarc.science/en/80.html')
  assert.equal(
    extractScoreSigns(GENESIS_3_24_HEBREW).join(''),
    '֖֑֤֖֥֩֨֜֗֨֙֙֔֕׃',
  )
})

test('turns the verified marks into a deterministic, playable short score', () => {
  const score = createGenesis324Score()
  assert.equal(score.length, 15)
  assert.deepEqual(score.map(note => note.mark).join(''), '֖֑֤֖֥֩֨֜֗֨֙֙֔֕׃')
  assert.ok(score.every(note => note.hz > 0 && note.seconds > 0))
  assert.deepEqual(createGenesis324Score(), score)
})

test('creates a distinct local cue for each non-empty word', () => {
  assert.deepEqual(makeWordScore('אב').map(note => note.hz), [261.626, 311.127])
  assert.deepEqual(makeWordScore('אב').map(note => note.seconds), [0.13, 0.15])
  assert.deepEqual(makeWordScore(''), [])
})

test('plays every visible letter of a 67-letter verse and keeps long words in range', () => {
  assert.equal(makeVerseScore('א'.repeat(67)).length, 67)
  assert.ok(makeWordScore('ת'.repeat(25)).every(note => note.hz <= 1400))
})
