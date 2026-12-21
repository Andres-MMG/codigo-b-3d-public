import test from 'node:test'
import assert from 'node:assert/strict'
import { chooseScene, locate, layerWindows, nearby, summarize } from '../src/lib/volumeStudy.ts'

const paths = [
  { term: 0, positions: [71495, 70138, 68781, 67424, 66067, 64710, 63353] },
  { term: 1, positions: [64706, 64707, 64708, 64709, 64710, 64711] },
  { term: 2, positions: [55155, 63353, 71551, 79749, 87947] },
  { term: 2, positions: [63354, 63355, 63356] },
]
const shape = { width: 59, height: 23, layers: 225 }

test('canonical coordinates and crossings stay distinct from visual proximity', () => {
  assert.deepEqual(locate(63353, shape), { x: 45, y: 15, z: 46 })
  assert.deepEqual(nearby(paths[0], paths[1], shape), { common: [64710], distance: 0 })
  assert.deepEqual(nearby(paths[0], paths[3], shape), { common: [], distance: 1 })
  assert.deepEqual(summarize(paths, shape, 1).map(r => [r.a, r.b]), [[0, 1], [0, 2], [0, 3], [1, 2], [1, 3]])
})

test('select the closest crossing by default and allow independent overlays', () => {
  assert.deepEqual(chooseScene(paths, shape, 0, 'auto'), [0, 1])
  assert.deepEqual(chooseScene(paths, shape, 0, 'all'), [0, 1, 2])
  assert.deepEqual(chooseScene(paths, shape, 1, 'none'), [1])
  assert.deepEqual(chooseScene(paths, shape, 0, 3), [0, 3])
})

test('sampled plane windows include depth endpoints, respect bounds and real gaps', () => {
  const layers = layerWindows([paths[0], paths[1]], shape, 9)
  assert.deepEqual(layers.map(layer => layer.z), [45, 46, 47, 48, 49, 50, 51, 52, 53])
  assert.ok(layers.every(layer => layer.x <= 41 && layer.y <= 15))
  const ends = layerWindows([{ term: 0, positions: [1, 304858] }], shape, 3)
  assert.deepEqual(ends.map(layer => layer.z), [0, 112, 224])
  assert.deepEqual(layerWindows([], shape, 3), [])
})

test('anchors every selected point with an actual 13 by 13 crop across sparse sheets', () => {
  const position = (x, y, z) => z * shape.width * shape.height + y * shape.width + x + 1
  const selected = [
    { term: 0, positions: [position(0, 0, 4), position(58, 22, 4)] },
    { term: 1, positions: [position(10, 22, 53), position(48, 1, 224)] },
  ]
  const layers = layerWindows(selected, shape, 9)

  for (const path of selected) for (const point of path.positions) {
    const { x, y, z } = locate(point, shape)
    assert.ok(layers.some(layer => layer.z === z && x >= layer.x && x < layer.x + 13 && y >= layer.y && y < layer.y + 13),
      `position ${point} must be inside a layer from its own sheet`)
  }
  assert.deepEqual([...new Set(layers.map(layer => layer.z))].filter(z => [4, 53, 224].includes(z)), [4, 53, 224])
})

test('anchors every cell from the reported 59 by 23 screenshot paths', () => {
  const selected = [
    { term: 0, positions: [147973, 146854, 145735, 144616, 143497, 142378] },
    { term: 1, positions: [146562, 138431, 130300, 122169, 114038] },
  ]
  const layers = layerWindows(selected, shape, 9)

  for (const { positions } of selected) for (const position of positions) {
    const { x, y, z } = locate(position, shape)
    assert.ok(layers.some(layer => layer.z === z && x >= layer.x && x < layer.x + 13 && y >= layer.y && y < layer.y + 13),
      `screenshot position ${position} must stay anchored to a real crop`)
  }
})

test('a single depth path is centered in its own evenly aligned glass panels', () => {
  const windows = layerWindows([paths[0]], shape, 9)
  assert.ok(windows.every(({x, y}) => x === 39 && y === 9))
  assert.equal(windows.length, 9)
})
