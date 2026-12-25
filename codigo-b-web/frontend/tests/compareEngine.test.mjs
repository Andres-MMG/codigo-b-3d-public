import { test } from 'node:test'
import assert from 'node:assert/strict'
import { compareText } from '../src/lib/compareEngine.ts'

function oracle(text, term, minSkip, maxSkip) {
  let count = 0
  let opportunities = 0
  for (let skip = minSkip; skip <= maxSkip; skip += 1) {
    const span = (term.length - 1) * skip
    const starts = text.length - span
    if (starts <= 0) continue
    opportunities += starts * 2
    for (const step of [skip, -skip]) {
      const first = step > 0 ? 0 : span
      for (let offset = 0; offset < starts; offset += 1) {
        if ([...term].every((letter, index) => text[first + offset + index * step] === letter)) count += 1
      }
    }
  }
  return { count, opportunities }
}

test('counts all directed starts, including overlapping paths and palindrome orientations', async () => {
  const result = await compareText('AAAAA', { term: 'AAA', minSkip: 1, maxSkip: 2, trials: 0, seed: 7, gpu: false })
  assert.equal(result.count, 8)
  assert.equal(result.opportunities, 8)
  assert.deepEqual(result.hits, [
    { position: 1, step: 1 }, { position: 2, step: 1 }, { position: 3, step: 1 },
    { position: 3, step: -1 }, { position: 4, step: -1 }, { position: 5, step: -1 },
    { position: 1, step: 2 }, { position: 5, step: -2 },
  ])
})

test('matches an exhaustive independent oracle for short directed ELS fixtures', async () => {
  for (let bits = 0; bits < 128; bits += 1) {
    const text = Array.from({ length: 7 }, (_, index) => ((bits >>> index) & 1) === 0 ? 'A' : 'B').join('')
    const result = await compareText(text, { term: 'ABA', minSkip: 1, maxSkip: 2, trials: 0, seed: 1, gpu: false })
    assert.deepEqual({ count: result.count, opportunities: result.opportunities }, oracle(text, 'ABA', 1, 2), text)
  }
})

test('uses reproducible Fisher-Yates controls and stays on CPU when GPU is disabled', async () => {
  const query = { term: 'ABC', minSkip: 1, maxSkip: 2, trials: 3, seed: 19, gpu: false }
  const first = await compareText('ABCXABCXABC', query)
  const second = await compareText('ABCXABCXABC', query)
  assert.deepEqual(first.controls, second.controls)
  assert.equal(first.controls.length, 3)
  assert.equal(first.engine, 'cpu')
})

test('falls back to CPU with a neutral reason when WebGPU is unavailable', async () => {
  const result = await compareText('ABCXABC', { term: 'ABC', minSkip: 1, maxSkip: 1, trials: 1, seed: 2, gpu: true })
  assert.equal(result.engine, 'cpu')
  assert.match(result.reason ?? '', /GPU/)
})

function probeClock() {
  const ticks = [0, 20, 20, 22]
  return () => ticks.shift()
}

test('uses a parity-checked faster GPU counter for controls without CPU recomputation', async () => {
  const calls = []
  const text = 'A'.repeat(100_000)
  const factory = async () => ({
    counter: {
      async count(value) {
        calls.push(value)
        return { count: calls.length === 1 ? 199_996 : calls.length * 2 }
      },
      dispose() {},
    },
  })
  const result = await compareText(text, { term: 'AAA', minSkip: 1, maxSkip: 1, trials: 2, seed: 5, gpu: true }, factory, probeClock())
  assert.equal(result.engine, 'webgpu')
  assert.deepEqual(result.controls, [4, 6])
  assert.equal(calls.length, 3)
  assert.equal(result.gpuMs, 2)
})

test('falls back to CPU for a failed GPU control and uses CPU for later controls', async () => {
  const calls = []
  const factory = async () => ({
    counter: {
      async count(value) {
        calls.push(value)
        return calls.length === 1 ? { count: 199_996 } : { reason: 'La GPU falló; se usó CPU.' }
      },
      dispose() {},
    },
  })
  const result = await compareText('A'.repeat(100_000), { term: 'AAA', minSkip: 1, maxSkip: 1, trials: 2, seed: 3, gpu: true }, factory, probeClock())
  assert.equal(result.engine, 'cpu')
  assert.deepEqual(result.controls, [199_996, 199_996])
  assert.equal(calls.length, 2)
  assert.match(result.reason ?? '', /GPU/)
})
