import test from 'node:test'
import assert from 'node:assert/strict'
import { advanceLife, createLifeSimulation } from '../src/lib/sheetLife.ts'

const board = ['.....', '.....', '.....', '.....', '.....']

test('evolves B3/S23 cells within the finite original grid', () => {
  const simulation = createLifeSimulation(board, ['1:2', '2:2', '3:2'])
  const transition = advanceLife(simulation)

  assert.deepEqual(transition.simulation.cells, ['2:1', '2:2', '2:3'])
  assert.equal(transition.simulation.generation, 1)
  assert.equal(transition.stopReason, null)
})

test('does not wrap cells across the original grid edges', () => {
  const simulation = createLifeSimulation(['...', '...', '...'], ['0:0'])
  const transition = advanceLife(simulation)

  assert.deepEqual(transition.simulation.cells, [])
  assert.equal(transition.stopReason, 'empty')
})

test('stops an oscillator once it repeats a prior state', () => {
  let simulation = createLifeSimulation(board, ['1:2', '2:2', '3:2'])
  simulation = advanceLife(simulation).simulation
  const transition = advanceLife(simulation)

  assert.deepEqual(transition.simulation.cells, ['1:2', '2:2', '3:2'])
  assert.equal(transition.stopReason, 'repeat')
})

test('stops at the requested generation bound', () => {
  const simulation = createLifeSimulation(board, ['1:2', '2:2', '3:2'], 1)
  const transition = advanceLife(simulation)

  assert.equal(transition.simulation.generation, 1)
  assert.equal(transition.stopReason, 'limit')
})
