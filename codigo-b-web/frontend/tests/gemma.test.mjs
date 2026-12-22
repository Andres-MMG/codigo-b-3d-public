import test from 'node:test'
import assert from 'node:assert/strict'
import { suggestions, runLocal } from '../src/lib/gemma.ts'

test('only distinct searchable suggestions, not the input or prose, up to twenty', () => {
  assert.deepEqual(suggestions('COVID19, 1. Virus, VIRUS, país, España, dos palabras, X', 'covid19'), ['VIRUS', 'PAÍS', 'ESPAÑA'])
  assert.equal(suggestions(Array.from({length: 30}, (_, n) => 'word' + n).join(','), '').length, 20)
  assert.deepEqual(suggestions('#COVID19 #Salud #vacuna #Salud #', 'COVID19'), ['SALUD', 'VACUNA'])
})

test('Gemma ranks Spanish labels, not English aliases, prompt echoes or incomplete tokens', async () => {
  const { rankSpanish } = await import('../src/lib/spanishWords.ts')
  const ids = new Map([[' virus', 1], [' masks', 2], [' vaccine', 3], [' vacuna', 4], [' Spain', 5]])
  const encode = word => ids.has(word) ? [ids.get(word)] : [0, 1]
  const scores = new Float32Array([100, 99, 9, 8, 7, 6])
  assert.deepEqual(rankSpanish(scores, encode, 'Virus'), ['MASCARILLAS', 'VACUNA', 'ESPAÑA'])
  scores[5] = 10
  assert.deepEqual(rankSpanish(scores, encode, 'Virus'), ['ESPAÑA', 'MASCARILLAS', 'VACUNA'])
})

test('cancel terminates the worker and discards stale responses without retry', () => {
  const calls = []
  const worker = { terminate: () => calls.push('stop'), postMessage: data => calls.push(data) }
  const cancel = runLocal(worker, 'private', text => calls.push(text))
  assert.deepEqual(calls, [])
  worker.onmessage({ data: { ready: true } })
  cancel()
  worker.onmessage({ data: { result: 'ignored' } })
  assert.deepEqual(calls, ['Generando en este dispositivo…', 'private', 'stop'])
})
