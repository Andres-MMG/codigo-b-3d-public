import test from 'node:test'
import assert from 'node:assert/strict'
import { suggestions, runLocal } from '../src/lib/gemma.ts'

test('only distinct searchable suggestions, not the input or prose, up to fifteen', () => {
  assert.deepEqual(suggestions('COVID19, 1. Virus, VIRUS, país, España, dos palabras, X', 'covid19'), ['VIRUS', 'PAIS', 'ESPAÑA'])
  assert.equal(suggestions(Array.from({length: 30}, (_, n) => 'word' + n).join(','), '').length, 15)
  assert.deepEqual(suggestions('#COVID19 #Salud #vacuna #Salud #', 'COVID19'), ['SALUD', 'VACUNA'])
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
