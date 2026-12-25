import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { useStore, type SearchResponse } from '../store'
import { runLocal } from '../lib/gemma'
import { readMatrix } from '../lib/api'
import { checkSheets, currentPicks, selectPaths, type Choice } from '../lib/suggestionBatch'
import './localSuggestions.css'

type ViewMatrix = { onViewMatrix: () => void }

export default function LocalSuggestions({ onViewMatrix }: ViewMatrix) {
  const version = useStore(state => state.responseVersion)
  const response = useStore(state => state.searchResponse)
  return <Session key={version} response={response} version={version} onViewMatrix={onViewMatrix} />
}

function Session({ response, version, onViewMatrix }: ViewMatrix & { response: SearchResponse | null; version: number }) {
  const dialog = useRef<HTMLDialogElement>(null)
  const cancel = useRef<() => void>(undefined)
  const [topic, setTopic] = useState(() => useStore.getState().submittedQuery?.pattern ?? '')
  const [choices, setChoices] = useState<Choice[]>([])
  const [picked, setPicked] = useState(new Set<string>())
  const prior = useRef(new Set<string>())
  const [unavailable, setUnavailable] = useState(0)
  const [status, setStatus] = useState('')
  const [busy, setBusy] = useState(false)
  const sheets = response?.results.length ?? 0
  useEffect(() => () => cancel.current?.(), [])

  function stop() {
    if (!cancel.current) return
    cancel.current()
    cancel.current = undefined
    setBusy(false)
    setStatus('Proceso cancelado.')
  }

  async function check(words: string[]) {
    const controller = new AbortController()
    const { signal } = controller
    cancel.current = () => controller.abort()
    const active = () => !signal.aborted && useStore.getState().responseVersion === version
    try {
      setStatus(`Comprobando en ${sheets} hojas…`)
      const result = await checkSheets(response?.results ?? [], words, signal, readMatrix, done => {
        if (active()) setStatus(`Comprobando hojas: ${done} de ${sheets}…`)
      })
      if (!active()) return
      const groups = words.map(word => ({ word, paths: result.pins.filter(pin => pin.term === word) }))
      groups.sort((a, b) => b.paths.length - a.paths.length)
      setChoices(groups)
      setPicked(currentPicks(groups, useStore.getState().wordPins, new Set()))
      setUnavailable(result.unavailable)
      prior.current = new Set(useStore.getState().wordPins.filter(pin => pin.checked && pin.origin !== 'IA').map(pin => pin.id))
      const found = groups.filter(group => group.paths.length).length
      setStatus(sheets
        ? `${found} de ${words.length} palabras encontradas · ${sheets - result.unavailable} de ${sheets} hojas verificadas`
        : 'Sin hojas abiertas. Haz una búsqueda principal para comprobar las sugerencias.')
    } catch {
      if (active()) setStatus('No se pudieron comprobar las hojas.')
    } finally {
      if (active()) {
        cancel.current = undefined
        setBusy(false)
      }
    }
  }

  function choose(items: Choice[], checked: boolean) {
    const next = new Set(picked)
    for (const { word } of items) {
      if (checked) next.add(word)
      else next.delete(word)
    }
    const paths = items.flatMap(item => item.paths)
    if (paths.length) useStore.setState(state => state.responseVersion === version
      ? { wordPins: selectPaths(state.wordPins, paths, checked, prior.current) }
      : state)
    setPicked(next)
  }

  function generate() {
    if (!topic.trim() || cancel.current) return
    setChoices([])
    setPicked(new Set())
    try {
      const worker = new Worker(new URL('../lib/gemma.worker.ts', import.meta.url), { type: 'module' })
      setBusy(true)
      setStatus('Preparando Gemma… La primera descarga puede tardar varios minutos.')
      cancel.current = runLocal(worker, topic.trim(), (message, result) => {
        setStatus(message)
        if (result?.length) return void check(result)
        if (result) {
          setBusy(false)
          cancel.current = undefined
        }
      })
    } catch {
      setBusy(false)
      setStatus('Este navegador no pudo iniciar la IA local.')
    }
  }

  return <>
    <button className="btn-secondary" onClick={() => {
      setPicked(currentPicks(choices, useStore.getState().wordPins, picked))
      dialog.current?.showModal()
    }}>Sugerir con IA</button>
    {createPortal(<dialog className="account-dialog local-suggestions" ref={dialog} aria-labelledby="gemma-title" onClose={stop}>
      <div className="account-row"><h2 id="gemma-title">Sugerir palabras con IA</h2>
        <button onClick={() => dialog.current?.close()}>Cerrar</button></div>
      <p>Gemma 3 · 270M propone hasta 20 palabras en español. Tu tema y las palabras se quedan en el navegador. Para leer hojas faltantes solo se solicitan sus coordenadas.</p>
      <small>Descarga opcional desde Hugging Face: 323 MB más el motor y el vocabulario. El navegador puede conservarlos en caché. <a className="underline" href="https://ai.google.dev/gemma/terms" target="_blank" rel="noreferrer">Condiciones de Gemma</a></small>
      <label>Tema o palabra
        <input autoComplete="off" spellCheck={false} value={topic} maxLength={80} disabled={busy}
          onChange={e => { setTopic(e.target.value); setChoices([]); setStatus('') }} />
      </label>
      <div className="account-actions">{busy ? <button onClick={stop}>Cancelar</button> :
        <button className="account-main" disabled={!topic.trim()} onClick={generate}>
          {sheets ? 'Generar y comprobar en todas las hojas' : 'Generar en mi navegador'}
        </button>}</div>
      <p role="status">{status}</p>
      {choices.length > 0 && (sheets ? <>
        {unavailable > 0 && <p role="alert">Quedan {unavailable} hojas sin verificar. Los resultados son parciales.</p>}
        <small>Marca las palabras que te interesen. Se resaltan al instante en 2D y 3D sin quitar las marcas previas.</small>
        <div className="account-actions">
          <button onClick={() => choose(choices, true)}>Marcar todas</button>
          <button onClick={() => choose(choices.filter(c => c.paths.length), true)}>Marcar encontradas</button>
          <button onClick={() => choose(choices.filter(c => picked.has(c.word)), false)}>Desmarcar</button>
        </div>
        <div className="suggestion-list">
          {choices.map(choice => {
            const { word, paths } = choice
            const pages = [...new Set(paths.map(path => path.sheet + 1))]
            return <label key={word}>
              <input type="checkbox" checked={picked.has(word)} onChange={e => choose([choice], e.target.checked)} />
              <span>{word}<small>{pages.length
                ? (pages.length > 4 ? `${pages.length} hojas` : (pages.length === 1 ? 'Hoja ' : 'Hojas ') + pages.join(', '))
                : unavailable ? 'Sin verificar en todas' : 'Sin coincidencia'}</small></span>
              {paths.length > 0 && <b aria-label={paths.length + ' recorridos'} title="Recorridos">{paths.length}</b>}
            </label>
          })}
        </div>
        <div className="account-actions">
          <button className="account-main" onClick={() => {
            dialog.current?.close()
            onViewMatrix()
          }}>Ver matriz · {picked.size} {picked.size === 1 ? 'seleccionada' : 'seleccionadas'}</button>
        </div>
      </> : <p>{choices.map(choice => choice.word).join(' · ')}</p>)}
    </dialog>, document.body)}
  </>
}
