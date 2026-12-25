import { test } from 'node:test'
import assert from 'node:assert/strict'
import { sectionHash, sectionFromHash, filterEntries } from '../src/lib/firstUse.ts'

test('every section survives reload and browser history with its own stable URL', () => {
  for (const [page, hash] of Object.entries({
    search: '', library: '#biblioteca', volume: '#els-3d', lexicon: '#lexico', help: '#ayuda',
  })) {
    assert.equal(sectionHash[page], hash)
    assert.equal(sectionFromHash(hash), page)
  }
})

test('unrelated fragments remain available for sharing and account actions', () => {
  for (const hash of ['#activar-estadisticas', '#compartir/123', '#unrecognized']) {
    assert.equal(sectionFromHash(hash), 'search')
  }
})

test('filter a Spanish initial ignoring case and accents, never matching legacy glyphs', () => {
  const entry = { runs: [{ kind: 'plain', text: 'Ángel' }, { kind: 'legacy-font', text: 'otra' }] }
  const other = { runs: [{ kind: 'plain', text: 'Artista' }] }
  const all = [entry, other]
  assert.deepEqual(filterEntries(all, '  ANGEL '), [entry])
  assert.deepEqual(filterEntries(all, 'otra'), [])
  assert.deepEqual(filterEntries(all, ' '), all)
  assert.deepEqual(filterEntries(all, 'art'), [other])
})
