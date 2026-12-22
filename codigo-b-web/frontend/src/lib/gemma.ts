export function suggestions(text: string, input: string) {
  const normalize = (word: string) => word.trim().toUpperCase().normalize('NFD')
    .replace(/N\u0303/g, 'Ñ').replace(/\p{M}/gu, '')
  const words = text.split(/[,;\n|#]+/).map(word => normalize(word.replace(/^\s*(?:\d+[.)]|[-•*])\s*/, '')))
  return [...new Set(words.filter(w => w !== normalize(input) && /^[A-ZÑ][A-ZÑ0-9]{2,24}$/.test(w)))].slice(0, 15)
}

export function runLocal(worker: Worker, topic: string, update: (status: string, words?: string[]) => void) {
  let active = true
  let started = false
  let timer = setTimeout(timeout, 240_000)
  function stop() {
    if (!active) return
    active = false
    clearTimeout(timer)
    worker.terminate()
  }
  function timeout() {
    stop()
    update('Tiempo agotado. Se detuvo la IA.', [])
  }
  function fail() {
    if (!active) return
    stop()
    update('No se pudo ejecutar Gemma. Comprueba la conexión y la memoria disponible.', [])
  }
  worker.onerror = worker.onmessageerror = fail
  worker.onmessage = ({ data }) => {
    if (!active) return
    if (data.error) return fail()
    if (data.percent && !started) update(`Cargando Gemma · ${data.percent}%`)
    if (data.ready && !started) {
      started = true
      clearTimeout(timer)
      timer = setTimeout(timeout, 120_000)
      update('Generando en este dispositivo…')
      worker.postMessage(topic)
    } else if (typeof data.result === 'string') {
      stop()
      const words = suggestions(data.result, topic)
      update(words.length ? 'Sugerencias sin verificar. Pulsa una para copiarla.' : 'No se obtuvieron palabras válidas.', words)
    }
  }
  return stop
}
