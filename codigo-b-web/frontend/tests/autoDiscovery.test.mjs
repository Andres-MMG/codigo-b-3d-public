import test from 'node:test'
import assert from 'node:assert/strict'
import { filterFindings, findPages, validScan } from '../src/lib/discovery.ts'
import { refreshPage, refreshEntry, automaticPages, completePage } from '../src/lib/autoDiscovery.ts'
import { readScans, saveScan } from '../src/lib/journal.ts'

const lexicon = { glosses: { אבתמ: 'sus padres', להיכ: 'tu Dios' }, fragments: { להיכ: 'אלהיך' } }
const hit = { word: 'אבתם', gloss: null, cells: ['1:1','1:2','1:3','1:4'], crossings: ['1:3'] }
const old = { run:'abc', mode:'adjacent', minimum:4, page:0, vocabulary:8, items:[hit] }
const usa = { word:'וואא', label:'EEUU', language:'sigla', cells:hit.cells, crossings:hit.crossings }
const additions = { terms:400, suggestions:[usa] }

test('enriching a saved scan in another tab cannot overwrite its original paths', async () => {
  await saveScan(old)
  await saveScan({...old, ...additions, items:[]})
  const [page] = await readScans(old.run)
  assert.deepEqual(page.items,old.items)
  assert.deepEqual(page.suggestions,[usa])
})

test('stored paths and selected words acquire readings without altering the originals', () => {
  const page = refreshPage(old, lexicon)
  assert.equal(page.items[0].gloss, 'sus padres')
  assert.equal(page.items[0].cells, hit.cells)
  assert.equal(hit.gloss, null)
  assert.equal(findPages([page], 'padres')[0], page)
  const record = { associations: [
    {term:'להיך', kind:'discovery', language:'hebrew', gloss:null}, {term:'CASA', language:'latin'},
  ] }
  const copy = refreshEntry(record, lexicon)
  assert.match(copy.associations[0].gloss, /fragmento.*אלהיך.*tu Dios/i)
  assert.equal(copy.associations[1], record.associations[1])
  assert.equal(record.associations[0].gloss, null)
  assert.equal(refreshPage(old, null), old)
})

test('adjacent studies start with the visible page and avoid unbounded background requests', () => {
  assert.deepEqual(automaticPages(2,4,'adjacent'),[2,0,1,3])
  assert.deepEqual(automaticPages(87,10000,'adjacent'),[87])
  assert.deepEqual(automaticPages(3,11,'stride'),[3])
})

test('a saved scan needs only new suggestions, then no requests on reopening', async () => {
  const calls = []
  const query = async path => { calls.push(path); return additions }
  const page = await completePage(old, query)
  assert.deepEqual(calls,['suggestions'])
  assert.equal(page.items,old.items)
  assert.equal(await completePage(page,query),page)
  assert.deepEqual(calls,['suggestions'])
  assert.equal(validScan(page,1),true)
  assert.equal(validScan({...page,suggestions:[{...usa,label:123}]},1),false)
  assert.equal(filterFindings([page], 'EEUU', true, false,'sigla')[0].item.label,'EEUU')
  assert.equal(filterFindings([page], 'EEUU', false, false,'hebrew').length,0)
  assert.equal(findPages([page],'eeuu')[0],page)
  assert.equal(filterFindings([page],'',false,false).length,1)
})

test('new scans retain both indexes and preserve display paths on a failed suggestion request', async () => {
  const query = async path => path === 'discover' ? old : additions
  const scan = await completePage(undefined, query)
  assert.deepEqual(scan,{...old,...additions})
  await assert.rejects(completePage(old,async () => { throw new Error('offline') }),/offline/)
  assert.deepEqual(old.items,[hit])
})
