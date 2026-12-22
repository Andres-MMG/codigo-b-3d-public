import test from 'node:test'
import assert from 'node:assert/strict'
import { study, sampleControls, unitSquares } from '../src/lib/geometryStudy.ts'
import { mirrorCloud } from '../src/lib/geometryLab.ts'

const mask = { cells:[0,3],letters:'אא',axis:'vertical',top:0,left:0,width:4,height:4 }
test('compares exactly the same edges; a wide rectangle requires a non-unit edge', () => {
  const results = study(mirrorCloud([mask,mask]))
  assert.equal(results[0].shapes[0].kind, 'Rectángulo')
  assert.deepEqual(results.map(result => result.shared.length), [1,1,1,1,0])
  const narrow = { ...mask, cells:[0,1], width:2 }
  assert.ok(study(mirrorCloud([narrow,narrow])).every(row => row.shared.length === 1))
})
test('999 independent run indices counted against observed size, including ties, progress is monotone', () => {
  const progress = []
  const calls = []
  sampleControls(i => { calls.push(i); return i % 10 === 0 ? [mask,mask] : [mask] }, 4, 1,
    update => progress.push(update))
  assert.deepEqual(calls, Array.from({length:999},(_,i)=>i+1))
  assert.deepEqual(progress.at(-1), { done:999, reached:99, squaresReached:0 })
  assert.ok(progress.every((p,i)=>i === 0 || p.done > progress[i-1].done))
})

test('counts only exact inter-sheet unit squares, not long sides, row wraps, or different letters', () => {
  const small = { ...mask, cells:[0,1,41,82,40,41], letters:'אאבבגג' }
  assert.equal(unitSquares([small,small]), 2)
  assert.equal(unitSquares([mask,mask]), 0)
  assert.equal(unitSquares([small,{ ...small, letters:'ההדדגג' }]), 0)
})
