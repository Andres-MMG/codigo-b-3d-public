import assert from 'node:assert/strict'
import test from 'node:test'
import { isCover } from '../src/film/entry.ts'
import { sectionFromHash } from '../src/lib/firstUse.ts'

test('cinematic and application hashes keep their separate navigation domains', () => {
  assert.equal(isCover('#inicio'), true)
  assert.equal(isCover('#app'), false)
  assert.equal(isCover('#biblioteca'), false)
  assert.equal(sectionFromHash('#app'), 'search')
  assert.equal(sectionFromHash('#biblioteca'), 'library')
  assert.equal(sectionFromHash('#els-3d'), 'volume')
})