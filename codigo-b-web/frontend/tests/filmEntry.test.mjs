import assert from 'node:assert/strict'
import test from 'node:test'
import { isCover } from '../src/film/entry.ts'
import { cyclePalette } from '../src/film/light.ts'

test('the home page and its chapter links start on the cover', () => {
  for (const hash of ['', '#inicio', '#historia', '#investigacion', '#archivo']) {
    assert.equal(isCover(hash), true, hash)
  }
})

test('the story behind the project has its own link', () => {
  assert.equal(isCover('#origen'), true)
})

test('the archive opens only its three known web editions', () => {
  for (const name of ['dossier', 'vigilantes', 'locucion']) {
    assert.equal(isCover('#archivo/' + name), true, name)
  }
  assert.equal(isCover('#archivo/inexistente'), false)
})

test('direct links to the app, searches and account never go through the film', () => {
  for (const hash of ['#app', '#els-3d', '#compartir/' + 'a'.repeat(32), '#activar-estadisticas']) {
    assert.equal(isCover(hash), false, hash)
  }
})

test('a cyclic palette changes only selected intensities, not pixel positions', () => {
  const image = new Uint8ClampedArray([252, 185, 92, 255, 5, 10, 14, 255])
  const light = cyclePalette(image, 2, 0)
  const layer = new Uint8ClampedArray(8)
  light(layer, 0)
  const start = layer.slice()
  light(layer, 32)
  assert.notEqual(start[3], layer[3])
  assert.equal(layer[7], 0)
  light(layer, 64)
  assert.deepEqual(layer, start)
  assert.equal(image[3], 255)
})
