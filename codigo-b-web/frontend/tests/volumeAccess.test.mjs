import { test } from 'node:test'
import assert from 'node:assert/strict'
import { cameraForKey, cameraStatus } from '../src/lib/volumeAccess.ts'

const camera = { yaw: 0, pitch: 0, zoom: 1, spacing: 5.2, opacity: .72, offset: 0 }
const reset = { ...camera, yaw: -.98, pitch: .31 }

test('maps keyboard rotation, zoom and reset without changing other camera settings', () => {
  assert.deepEqual(cameraForKey(camera, 'ArrowRight', reset), { ...camera, yaw: .1 })
  assert.deepEqual(cameraForKey(camera, '+', reset), { ...camera, zoom: 1.1 })
  assert.deepEqual(cameraForKey({ ...camera, zoom: .36 }, '-', reset), { ...camera, zoom: .35 })
  assert.deepEqual(cameraForKey(camera, 'Home', reset), reset)
  assert.equal(cameraForKey(camera, 'x', reset), undefined)
})

test('keeps keyboard pitch inside the same practical camera bounds and describes the change in Spanish', () => {
  assert.equal(cameraForKey({ ...camera, pitch: 1.34 }, 'ArrowDown', reset)?.pitch, 1.35)
  assert.match(cameraStatus({ ...camera, yaw: Math.PI / 2, pitch: -.2, zoom: 1.4 }), /Vista 3D/)
  assert.match(cameraStatus({ ...camera, yaw: Math.PI / 2, pitch: -.2, zoom: 1.4 }), /zoom 140 %/)
})