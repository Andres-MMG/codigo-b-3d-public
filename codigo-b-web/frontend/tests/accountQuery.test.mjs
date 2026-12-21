import { test } from 'node:test'
import assert from 'node:assert/strict'
import { queryForAccount, sharedToken } from '../src/lib/accountQuery.ts'

test('save only the submitted search, never response, journal metadata or private associated terms', () => {
  const form = { pattern: 'COVID19', language: 'latin', patternMode: 'standard', minSkip: 1,
    maxSkip: 10000, maxResults: 10000, direction: 'both', searchIn: 'pentateuch' }
  const imported = { ...form, associations: ['private'], results: ['secret'], token: 'key', secondaryPattern: 'private' }
  assert.deepEqual(queryForAccount(imported), form)
})

test('an unlisted link has exactly one opaque identifier and cannot override the API path', () => {
  const token = 'A_b-'.repeat(8)
  assert.equal(sharedToken('#compartir/' + token), token)
  for (const hash of ['#els-3d', '#compartir/foo', '#compartir/' + token + '?x', '#compartir/../private']) {
    assert.equal(sharedToken(hash), null)
  }
})
