import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { check } from 'tla-ts'

const source = readFileSync(new URL('Sharing.tla', import.meta.url), 'utf8')
const config = readFileSync(new URL('Sharing.cfg', import.meta.url), 'utf8')

// Negative control: save must not publish a link before confirmation.
const broken = source.replace(
  "saved' = TRUE /\\ allowed' = FALSE /\\ live' = {}",
  "saved' = TRUE /\\ allowed' = FALSE /\\ live' = {1}",
)
assert.notEqual(broken, source)
const negative = await check({ source: broken, config })
assert.equal(negative.status, 'invariant-violation')
assert.equal(negative.violation.name, 'PrivateByDefault')
console.log('Negative control caught:', negative.violation.name)
const result = await check({ source, config })
assert.equal(result.status, 'success')
assert.equal(result.queuedStates, 0)
assert.ok(result.distinctStates > 1)
console.log('Verified:', result.distinctStates, 'states;', result.generatedStates, 'generated; depth', result.depth)
