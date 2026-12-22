import assert from 'node:assert/strict'
import { readFileSync, existsSync } from 'node:fs'
import test from 'node:test'
import { screenplay } from '../src/film/screenplay.ts'

const media = file => new URL('../src/film/media/' + file, import.meta.url)
const read = name => readFileSync(media(name), 'utf8').replaceAll('\r\n', '\n').trim()

test('the 11 scenes of the original retain their images, direction and references', () => {
  const { scenes, sources } = JSON.parse(read('Guion-original.json'))
  assert.equal(scenes.length, 11)
  assert.equal(sources.length, 10)
  for (const { frame, notes, lines } of scenes) {
    assert.ok(existsSync(media(frame)), frame)
    assert.equal(notes.length, 3)
    assert.ok(lines.length)
  }
})

test('removing only production cues from the later script reproduces the complete narration', () => {
  const scenes = screenplay(read('Guion-v2.md'))
  assert.equal(scenes.length, 11)
  assert.ok(scenes.every(s => s.lines.some(l => l.style === 'cue')))
  const narration = scenes.flatMap(s => s.lines.filter(l => l.style !== 'cue').map(l => l.text))
  assert.equal(narration.join('\n\n'), read('Locucion-v2.txt'))
})
