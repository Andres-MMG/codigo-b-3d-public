import test from 'node:test'
import assert from 'node:assert/strict'
import { hasSearchDraft, searchWorkspaceStatus } from '../src/lib/workspace.ts'

const submitted = {
  pattern: 'בראשית', language: 'hebrew', patternMode: 'standard', minSkip: 1, maxSkip: 20,
  maxResults: 100, direction: 'both', searchIn: 'pentateuch',
}

test('marks an edited completed search as a draft', () => {
  assert.equal(hasSearchDraft({ ...submitted, maxSkip: 21 }, submitted), true)
  assert.equal(hasSearchDraft(submitted, submitted), false)
  assert.equal(searchWorkspaceStatus({ ...submitted, maxSkip: 21 }, submitted, false), 'draft')
  assert.equal(searchWorkspaceStatus(submitted, submitted, false), 'completed')
})

test('reports an active search ahead of draft or completed states', () => {
  assert.equal(searchWorkspaceStatus({ ...submitted, maxSkip: 21 }, submitted, true), 'loading')
})

test('distinguishes cancellation from an empty or restarted search', () => {
  assert.equal(searchWorkspaceStatus(submitted, null, false, true), 'cancelled')
  assert.equal(searchWorkspaceStatus(submitted, null, true, true), 'loading')
  assert.equal(searchWorkspaceStatus(submitted, null, false, false), 'ready')
})
