import { test } from 'node:test'
import assert from 'node:assert/strict'
import { bindsToPrimary } from '../src/lib/matrixStack.ts'

for (const [name, next] of [
  ['new search', { results: ['B'] }],
  ['restored history entry', { results: ['A'] }],
  ['empty search', { results: [] }],
]) {
  test('a delayed stack cannot replace a ' + name, async () => {
    const first = { results: ['A'] }
    const pending = Promise.withResolvers()
    const controller = new AbortController()
    let active = { searchResponse: first, responseVersion: 1 }
    let displayed
    const publish = async (payload, expected) => {
      const resolved = await payload
      if (bindsToPrimary(active, expected, controller.signal)) displayed = resolved
    }
    const a = publish(pending.promise, active)
    active = { searchResponse: next, responseVersion: 2 }
    await publish(next.results, active)
    pending.resolve(first.results)
    await a
    assert.equal(displayed, next.results)
  })
}

test('restoring the very same object invalidates pending associations; cancellation also wins', () => {
  const first = { searchResponse: { results: [] }, responseVersion: 12 }
  const controller = new AbortController()
  assert.equal(bindsToPrimary({ ...first, responseVersion: 13 }, first, controller.signal), false)
  assert.equal(bindsToPrimary({ ...first, searchResponse: null }, first, controller.signal), false)
  controller.abort()
  assert.equal(bindsToPrimary(first, first, controller.signal), false)
})
