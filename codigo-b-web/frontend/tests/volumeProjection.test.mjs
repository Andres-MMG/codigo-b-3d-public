import assert from 'node:assert/strict'
import test from 'node:test'

import {
  centerScene,
  DEFAULT_CAMERA,
  fitProjection,
  PATH_COLORS,
  pathColor,
  projectPoint,
  STACK_CAMERA,
  stackColor,
  toCanvasPoint,
} from '../src/lib/volumeProjection.ts'

test('assigns a stable visible color to arbitrary path terms while preserving legacy colors', () => {
  assert.deepEqual(PATH_COLORS, ['#ffbd45', '#5ee8dd', '#ff8abd', '#c9a7ff'])
  assert.deepEqual(PATH_COLORS.map((_, term) => pathColor(term)), PATH_COLORS)
  assert.match(pathColor(8), /^#[0-9a-f]{6}$/)
  assert.notEqual(pathColor(8), pathColor(9))
  assert.equal(pathColor(350), pathColor(350))
})

test('uses the stack palette without changing legacy path colors', () => {
  assert.equal(stackColor(0), '#ffbd45')
  assert.equal(stackColor(1), '#ff8abd')
  assert.equal(stackColor(2), '#5ee8dd')
  assert.equal(stackColor(3), '#74df8d')
  assert.equal(stackColor(8), pathColor(8))
})

test('uses the original perspective camera for a readable result stack', () => {
  assert.notEqual(STACK_CAMERA.orthographic, true)
  assert.equal(STACK_CAMERA.yaw, DEFAULT_CAMERA.yaw)
  assert.equal(STACK_CAMERA.pitch, DEFAULT_CAMERA.pitch)
  assert.ok(STACK_CAMERA.spacing > DEFAULT_CAMERA.spacing)
  const near = projectPoint({ x: 0, y: 0, z: 0 }, STACK_CAMERA)
  const far = projectPoint({ x: 0, y: 0, z: 10 }, STACK_CAMERA)
  assert.ok(far.scale < near.scale)
})

test('distant corpus offsets do not change the camera and letters stay in front', () => {
  const make = z => ({ layers: [{ x: 35, y: 15, z, rows: ['אב'] }],
    paths: [{ term: 0, points: [{ x: 35, y: 15, z, position: 1, letter: 'א' }] }], shared: [] })
  const centered = centerScene(make(76200), DEFAULT_CAMERA)
  assert.deepEqual(centered, centerScene(make(0), DEFAULT_CAMERA))
  assert.equal(centered.scene.paths[0].points[0].position, 1)
  assert.equal(centered.scene.layers[0].x, -1)
})

test('projects greater depth smaller and toward the upper right at the default camera', () => {
  const near = projectPoint({ x: 0, y: 0, z: 0 }, DEFAULT_CAMERA)
  const far = projectPoint({ x: 0, y: 0, z: 8 }, DEFAULT_CAMERA)

  assert.ok(far.scale < near.scale)
  assert.ok(far.x > near.x)
  assert.ok(far.y < near.y)
})

test('the fitted perspective stays finite during full turns in either direction', () => {
  const layers = [0, 3, 75].map(z => ({ x: 19, y: 7, z, rows: ['אבגד', 'הוזח'] }))
  for (let i = -24; i <= 24; i++) {
    const camera = { ...DEFAULT_CAMERA, yaw: i * Math.PI / 12 }
    const { scene, focal } = centerScene({ layers, paths: [], shared: [] }, camera)
    const fit = fitProjection(scene, camera, 640, 480, focal)
    assert.ok(fit.scale > 0 && Number.isFinite(fit.scale))
    for (const layer of scene.layers) {
      const point = toCanvasPoint(projectPoint(layer, camera, focal), fit)
      assert.ok(point.x >= 0 && point.x <= 640 && point.y >= 0 && point.y <= 480)
    }
  }
})

test('spacing and visual layer shear both change a layer projection', () => {
  const point = { x: 2, y: 3, z: 4 }
  const compact = projectPoint(point, { ...DEFAULT_CAMERA, spacing: 0.5, offset: 0 })
  const separated = projectPoint(point, { ...DEFAULT_CAMERA, spacing: 2, offset: 0 })
  const sheared = projectPoint(point, { ...DEFAULT_CAMERA, spacing: 2, offset: 0.75 })

  assert.notDeepEqual(separated, compact)
  assert.notEqual(sheared.x, separated.x)
})

test('fits all scene corners within the requested viewport with a margin', () => {
  const scene = {
    layers: [
      { x: 0, y: 0, z: 0, rows: ['אבגד', 'הוזח'] },
      { x: 0, y: 0, z: 7, rows: ['טיכל', 'מנסע'] },
    ],
    paths: [{ term: 0, points: [{ x: 9, y: 1, z: 7, position: 1, letter: 'ע' }] }],
    shared: [],
  }
  const fit = fitProjection(scene, DEFAULT_CAMERA, 900, 500)

  assert.ok(fit.scale > 0)
  assert.ok(fit.bounds.width * fit.scale <= 900 * 0.9)
  assert.ok(fit.bounds.height * fit.scale <= 500 * 0.9)
  const selected = toCanvasPoint(projectPoint({ x: 10, y: 2, z: 7 }, DEFAULT_CAMERA), fit)
  assert.ok(selected.x >= 0 && selected.x <= 900)
  assert.ok(selected.y >= 0 && selected.y <= 500)
})
