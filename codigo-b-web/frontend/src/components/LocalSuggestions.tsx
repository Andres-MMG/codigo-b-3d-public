import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { useStore } from '../store'
import { runLocal } from '../lib/gemma'

export default function LocalSuggestions() {
  const dialog = useRef<HTMLDialogElement>(null)
  const cancel = useRef<() => void>(undefined)
  const [topic, setTopic] = useState('')
  const [words, setWords] = useState<string[]>([])
  const [status, setStatus] = useState('')
  const [busy, setBusy] = useState(false)
  useEffect(() => () => cancel.current?.(), [])

  function stop() {
    cancel.current?.()
    cancel.current = undefined
    setBusy(false)
    setStatus('Generación cancelada.')
  }

  function generate() {
    if (!topic.trim() || cancel.current) return
    setWords([])
    try {
      const worker = new Worker(new URL('../lib/gemma.worker.ts', import.meta.url), { type: 'module' })
      setBusy(true)
      setStatus('Preparando Gemma… La primera descarga puede tardar varios minutos.')
      cancel.current = runLocal(worker, topic.trim(), (message, result) => {
        setStatus(message)
        if (result) {
          setWords(result)
          setBusy(false)
          cancel.current = undefined
        }
      })
    } catch {
      setStatus('Este navegador no pudo iniciar la IA local.')
    }
  }

  return <>
    <button className="btn-secondary" onClick={() => {
      setTopic(useStore.getState().submittedQuery?.pattern ?? '')
      dialog.current?.showModal()
    }}>Sugerir con IA</button>
    {createPortal(<dialog className="account-dialog" ref={dialog} aria-labelledby="gemma-title"
      onClose={() => { stop(); setTopic(''); setWords([]); setStatus('') }}>
      <div className="account-row"><h2 id="gemma-title">Sugerir palabras con IA</h2>
        <button onClick={() => dialog.current?.close()}>Cerrar</button></div>
      <p>Gemma 3 · 270M genera hasta 15 etiquetas en este dispositivo. Pueden aparecer en otros idiomas. El texto de este panel no se envía al servidor ni se guarda en el historial.</p>
      <small>Descarga opcional desde Hugging Face: 323 MB más el motor y el vocabulario. El navegador puede conservarlos en caché. <a className="underline" href="https://ai.google.dev/gemma/terms" target="_blank" rel="noreferrer">Condiciones de Gemma</a></small>
      <label>Tema o palabra
        <input autoComplete="off" spellCheck={false} value={topic} maxLength={80} disabled={busy}
          onChange={e => { setTopic(e.target.value); setWords([]); setStatus('') }} />
      </label>
      <div className="account-actions">{busy ? <button onClick={stop}>Cancelar</button> :
        <button className="account-main" disabled={!topic.trim()} onClick={generate}>Cargar y generar en mi navegador</button>}</div>
      <p role="status">{status}</p>
      <div className="account-actions">{words.map(word =>
        <button key={word} onClick={async () => {
          try { await navigator.clipboard.writeText(word); setStatus('Copiado: ' + word) }
          catch { setStatus('Copia manualmente: ' + word) }
        }}>{word}</button>)}</div>
      <small>Para comprobar una idea, pégala en la búsqueda normal. Esa búsqueda sí consulta el servidor.</small>
    </dialog>, document.body)}
  </>
}
