import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import {
  createRun, parseCatalog, readLocal, verifyBook, summarize, executeRun,
} from '../src/lib/library.ts'
import { compareText } from '../src/lib/compareEngine.ts'

const data = name => readFileSync(new URL('../public/library/' + name, import.meta.url))
const catalog = parseCatalog(JSON.parse(data('catalog.json')))
const [torah, , , , , , gita, dhamma, moby] = catalog
const query = { term: 'LOVE', minSkip: 2, maxSkip: 20, trials: 9, seed: 1729, gpu: false }

test('published editions are independent; Moby-Dick cannot enter the study list or Hebrew runs', () => {
  assert.equal(catalog.filter(b => b.role === 'study').length, 8)
  assert.equal(moby.role, 'control')
  assert.throws(() => parseCatalog([...catalog.slice(0, 8), { ...moby, role: 'study' }]))
  assert.throws(() => createRun([torah, moby], query, false), /alfabeto/)
  assert.throws(() => createRun([torah], query, false), /alfabeto/)
  assert.throws(() => createRun([gita], { ...query, term: 'LOאVE' }, false), /alfabeto/)
  assert.throws(() => createRun([], query, false), /texto/)
  assert.throws(() => createRun([moby], { ...query, maxSkip: 100 }, false), /límite/)
  assert.throws(() => createRun([dhamma], { ...query, minSkip: 22 }, false), /saltos/)
})

test('local TXT folds accents or Hebrew finals, strips Gutenberg framing and rejects mixed or invalid files', async () => {
  const file = (name, text) => new File([text], name)
  const he = await readLocal(file('salmo.txt', 'מֶלֶךְ שָׁלוֹם'))
  assert.equal(he.text, 'מלכשלומ')
  assert.equal(he.lang, 'he')
  const latin = await readLocal(file('song.txt', 'license\n*** START OF THE PROJECT GUTENBERG EBOOK X ***\nÁrbol.\n*** END OF THE PROJECT GUTENBERG EBOOK X ***\ntrailer'))
  assert.equal(latin.text, 'ARBOL')
  assert.equal(latin.role, 'local')
  await assert.rejects(readLocal(file('PENTA.H', 'wrong')), /original/)
  await assert.rejects(readLocal(file('x.txt', 'abcאבג')), /alfabeto/)
  await assert.rejects(readLocal(file('x.txt', '1.2.3')), /letras/)
  await assert.rejects(readLocal(file('x.txt', 'abc\u0000def')), /texto/)
  await assert.rejects(readLocal(file('x.txt', 'a'.repeat(1_500_001))), /letras/)
})

test('one normalized query runs on matching prefixes, never concatenates books, and separates control results', async () => {
  const run = createRun([moby, gita, dhamma], { ...query, term: 'lóve', trials: 0 }, true)
  assert.equal(run.query.term, 'LOVE')
  const rows = await executeRun(run, book => verifyBook(book, data(book.id + '.txt')), () => {})
  assert.deepEqual(rows.map(r => r.id), ['gita', 'dhammapada', 'moby-dick'])
  assert.deepEqual(rows.map(r => r.length), [48856, 48856, 48856])
  assert.equal(rows[2].role, 'control')
  assert.equal(new Set(rows.map(r => r.opportunities)).size, 1)
  assert.equal(rows[0].controls.length, 0)
})

test('WLC and its coordinate system reproduce the reference; damaged content is refused', async () => {
  const raw = data('torah-wlc.txt')
  const run = createRun([torah], { ...query, term: 'תּוֹרָה', maxSkip: 100, trials: 0 }, false)
  const [row] = await executeRun(run, book => verifyBook(book, raw), () => {})
  assert.equal(row.count, 1923)
  assert.deepEqual(row.hits[0], { position: 8467, step: 2 })
  raw[1] ^= 1
  await assert.rejects(verifyBook(torah, raw), /integridad/)
})

test('frequencies use valid directed starts and an inclusive, plus-one permutation tail', () => {
  assert.deepEqual(summarize({ count: 3, opportunities: 600, controls: [2, 3, 4] }),
    { rate: 5000, mean: 3, tail: 0.75 })
  assert.deepEqual(summarize({ count: 0, opportunities: 0, controls: [] }),
    { rate: null, mean: null, tail: null })
})

test('the English editions reproduce full-text LOVE counts with a separate literary control', async () => {
  const run = createRun([gita, dhamma, moby], { ...query, trials: 0 }, false)
  const rows = await executeRun(run, book => verifyBook(book, data(book.id + '.txt')), () => {})
  assert.deepEqual(rows.map(row => [row.role, row.count]), [['study', 15], ['study', 8], ['control', 126]])
})

test('a failed parity probe discards the GPU counts, releases the device and preserves CPU controls', async () => {
  let disposed = false
  const text = 'LOVELOVELOVE'
  const options = { ...query, minSkip: 1 }
  const cpu = await compareText(text, options)
  const fallback = await compareText(text, { ...options, gpu: true }, async () => ({
    counter: { count: async () => ({ count: cpu.count + 1 }), dispose() { disposed = true } },
  }))
  assert.equal(disposed, true)
  assert.equal(fallback.engine, 'cpu')
  assert.deepEqual(fallback.controls, cpu.controls)
  assert.match(fallback.reason, /no coincidió/)
})
