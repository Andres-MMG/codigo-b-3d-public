import { test } from 'node:test'
import assert from 'node:assert/strict'
import { commonShapes, detectShapes } from '../src/lib/geometryShapes.ts'

test('a cycle along a single row is not a triangle', () => {
  const points = [0, 1, 2].map(x => ({ x, y: 0, z: 0 }))
  assert.deepEqual(detectShapes(points, [[0,1],[1,2],[2,0]]).shapes, [])
})

test('detects triangles, exact 3D rectangles and other closed polygons from active sparse edges', () => {
  const points = [
    { x: 0, y: 0, z: 0 }, { x: 4, y: 0, z: 0 }, { x: 4, y: 3, z: 5 }, { x: 0, y: 3, z: 5 },
    { x: 10, y: 0, z: 0 }, { x: 12, y: 0, z: 0 }, { x: 11, y: 2, z: 0 },
    { x: 20, y: 0, z: 0 }, { x: 22, y: 0, z: 0 }, { x: 23, y: 2, z: 0 }, { x: 21, y: 3, z: 0 }, { x: 19, y: 2, z: 0 },
  ]
  const edges = [[0, 1], [1, 2], [2, 3], [3, 0], [4, 5], [5, 6], [6, 4], [7, 8], [8, 9], [9, 10], [10, 11], [11, 7], [99, 1]]

  const result = detectShapes(points, edges)

  assert.equal(result.truncated, false)
  assert.deepEqual(result.shapes.map(({ kind, vertices }) => ({ kind, vertices })), [
    { kind: 'Rectángulo', vertices: [0, 1, 2, 3] },
    { kind: 'Triángulo', vertices: [4, 5, 6] },
    { kind: 'Polígono', vertices: [7, 8, 9, 10, 11] },
  ])
})

test('recognizes near-circular closed chains and spiral open chains with evidence', () => {
  const circle = Array.from({ length: 8 }, (_, index) => {
    const angle = (Math.PI * 2 * index) / 8
    return { x: Math.cos(angle), y: Math.sin(angle), z: 4 }
  })
  const spiral = [
    { x: 1, y: 0, z: 0 }, { x: 0, y: 2, z: 0 }, { x: -3, y: 0, z: 0 },
    { x: 0, y: -4, z: 0 }, { x: 5, y: 0, z: 0 },
  ]
  const points = [...circle, ...spiral]
  const edges = [...Array.from({ length: 8 }, (_, index) => [index, (index + 1) % 8]), [8, 9], [9, 10], [10, 11], [11, 12]]

  const result = detectShapes(points, edges)

  assert.deepEqual(result.shapes, [
    { kind: 'Círculo', vertices: [0, 1, 2, 3, 4, 5, 6, 7] },
    { kind: 'Espiral', vertices: [8, 9, 10, 11, 12] },
  ])
})

test('bounds dense graph cycle enumeration and reports truncation', () => {
  const points = Array.from({ length: 8 }, (_, index) => ({ x: index, y: index % 2, z: 0 }))
  const edges = []
  for (let left = 0; left < points.length; left += 1) {
    for (let right = left + 1; right < points.length; right += 1) edges.push([left, right])
  }

  assert.equal(detectShapes(points, edges).truncated, true)
})

test('returns only closed figures with the exact same source edges, invariant to rotation and reversal', () => {
  const shared = { kind: 'Rectángulo', vertices: [4, 1, 7, 9] }
  const reversedAndRotated = { kind: 'Polígono', vertices: [7, 1, 4, 9] }
  const sameKindDifferentEdges = { kind: 'Rectángulo', vertices: [4, 1, 7, 8] }

  assert.deepEqual(commonShapes([shared], [reversedAndRotated, sameKindDifferentEdges]), [shared])
})
