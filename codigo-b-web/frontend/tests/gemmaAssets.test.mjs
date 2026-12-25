import assert from 'node:assert/strict'
import test from 'node:test'
import { gemmaAssets } from '../src/lib/gemmaAssets.ts'

test('model discovery, progress checks and inference share the same immutable cache keys', () => {
  const { model, revision, remotePathTemplate } = gemmaAssets
  assert.match(revision, /^[a-f0-9]{40}$/)
  for (const file of ['config.json', 'tokenizer_config.json', 'tokenizer.json', 'generation_config.json',
    'onnx/model_q4.onnx', 'onnx/model_q4.onnx_data']) {
    const lookup = ref => remotePathTemplate.replace('{model}', model).replace('{revision}', ref) + file
    assert.equal(lookup('main'), lookup(revision))
    assert.equal(lookup('main'), 'onnx-community/gemma-3-270m-it-ONNX/resolve/' + revision + '/' + file)
  }
})
