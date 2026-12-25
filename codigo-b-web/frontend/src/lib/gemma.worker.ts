import { env, LogitsProcessor, LogitsProcessorList, pipeline, type Tensor } from '@huggingface/transformers'
import { rankSpanish } from './spanishWords'
import { gemmaAssets } from './gemmaAssets'
import wasm from 'onnxruntime-web/ort-wasm-simd-threaded.wasm?url'
import mjs from 'onnxruntime-web/ort-wasm-simd-threaded.mjs?url'

async function start() {
  env.allowLocalModels = false
  env.useBrowserCache = true
  env.remotePathTemplate = gemmaAssets.remotePathTemplate
  Object.assign(env.backends.onnx.wasm!, {
    numThreads: 1, wasmPaths: { wasm: new URL(wasm, location.href).href, mjs: new URL(mjs, location.href).href },
  })
  let percent = 0
  const generate = await pipeline('text-generation', gemmaAssets.model, {
    revision: gemmaAssets.revision, device: 'wasm', dtype: 'q4',
    progress_callback: event => {
      if (event.status === 'progress' && event.file.endsWith('onnx_data') && event.progress >= percent + 1) {
        percent = Math.floor(event.progress)
        self.postMessage({ percent })
      }
    },
  })
  // The topic arrives only after asset loading. No fetches during inference.
  env.fetch = globalThis.fetch = () => Promise.reject(new Error('Offline inference'))
  self.onmessage = async ({ data }) => {
    try {
      const topic = data.replace(/(\p{L})(\d)/gu, '$1-$2')
      const prompt = `<bos><start_of_turn>user\nList keywords closely related to ${topic}.<end_of_turn>\n<start_of_turn>model\nRelated keywords:`
      const processors = new LogitsProcessorList()
      let words: string[] = []
      // Score the Spanish vocabulary in one generation step instead of translating free text.
      class SpanishKeywords extends LogitsProcessor {
        _call(_input: bigint[][], logits: Tensor) {
          words = rankSpanish(logits.data as Float32Array, token =>
            generate.tokenizer.encode(token, { add_special_tokens: false }), data)
          return logits
        }
      }
      processors.push(new SpanishKeywords())
      await generate(prompt, { max_new_tokens: 1, do_sample: false, logits_processor: processors })
      self.postMessage({ result: words.join(',') })
    } catch { self.postMessage({ error: true }) }
  }
  self.postMessage({ ready: true })
}

start().catch(() => self.postMessage({ error: true }))
