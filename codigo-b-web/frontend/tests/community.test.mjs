import test from 'node:test'
import assert from 'node:assert/strict'
import { communityPath, communityQuery, displayCommunityTerm, optionalCommunityTerm } from '../src/lib/community.ts'

test('community API pages are explicit and stay within the account namespace', () => {
  assert.equal(communityPath(0), 'account/community?offset=0')
  assert.equal(communityPath(12), 'account/community?offset=12')
  assert.equal(communityPath(-4), 'account/community?offset=0')
})

test('community cards show a safe associated term or a neutral fallback', () => {
  assert.equal(displayCommunityTerm('  portal  ', 'patrón'), 'patrón × portal')
  assert.equal(displayCommunityTerm('', 'patrón'), 'patrón')
})

test('the optional secondary never repeats the primary pattern', () => {
  assert.equal(optionalCommunityTerm('portal', ' portal '), '')
  assert.equal(optionalCommunityTerm('portal', 'umbral'), 'umbral')
})

test('community payloads keep the secondary out of the saved primary search', () => {
  const query = { pattern: 'portal', secondaryPattern: 'umbral', language: 'latin' }
  assert.deepEqual(communityQuery(query), { pattern: 'portal', language: 'latin' })
})
