import { env, pipeline } from '@huggingface/transformers'
import wasm from 'onnxruntime-web/ort-wasm-simd-threaded.wasm?url'
import mjs from 'onnxruntime-web/ort-wasm-simd-threaded.mjs?url'

async function start() {
  env.allowLocalModels = false
  env.useBrowserCache = true
  Object.assign(env.backends.onnx.wasm!, {
    numThreads: 1, wasmPaths: { wasm: new URL(wasm, location.href).href, mjs: new URL(mjs, location.href).href },
  })
  let percent = 0
  const generate = await pipeline('text-generation', 'onnx-community/gemma-3-270m-it-ONNX', {
    revision: '2dbbfdb1b59bd034eb959428c6a7da9dd7ea27f0', device: 'wasm', dtype: 'q4',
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
      const prompt = `<bos><start_of_turn>user\nGenerate 8 relevant hashtags for ${topic} in Spanish.<end_of_turn>\n<start_of_turn>model\n#${data.replace(/\s/g, '')} #`
      const [answer] = await generate(prompt, {
        return_full_text: false, max_new_tokens: 24, do_sample: false, repetition_penalty: 1.15, no_repeat_ngram_size: 3,
      })
      self.postMessage({ result: answer.generated_text.replace(/[\p{L}\p{N}_]+$/u, '') })
    } catch { self.postMessage({ error: true }) }
  }
  self.postMessage({ ready: true })
}

start().catch(() => self.postMessage({ error: true }))
