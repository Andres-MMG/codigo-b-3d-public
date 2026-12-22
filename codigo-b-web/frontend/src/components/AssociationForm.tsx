import { useEffect, useRef, useState, type FormEvent } from 'react'
import { queryStudy, scanAssociations, type Associations } from '../lib/study'
import { useStore, type SearchResponse } from '../store'
import type { SavedAssociation } from '../lib/history'
import HebrewDate from './HebrewDate'

type Props = {
  response: SearchResponse
  restored: SavedAssociation | null
  matches: Associations | null
  onChange: (value: Associations | null) => void
  onCompleted: (value: Associations, term: string, language: 'latin' | 'hebrew') => void
}

export default function AssociationForm({ response, restored, matches, onChange, onCompleted }: Props) {
  const suggestedTerm = useStore(state => state.suggestedTerm)
  const [term, setTerm] = useState(restored?.term ?? suggestedTerm)
  const [language, setLanguage] = useState(restored?.language ?? (suggestedTerm
    ? (/[א-ת]/u.test(suggestedTerm) ? 'hebrew' : 'latin') : response.meta.input.language))
  const [progress, setProgress] = useState<number | null>(null)
  const [error, setError] = useState('')
  const [cancelled, setCancelled] = useState(false)
  const active = useRef<AbortController | null>(null)
  const total = response.results.length
  const pending = progress !== null
  useEffect(() => () => active.current?.abort(), [])

  function reset() {
    active.current?.abort()
    setProgress(null)
    setError('')
    setCancelled(false)
    onChange(null)
  }

  async function submit(event: FormEvent) {
    event.preventDefault()
    reset()
    const request = new AbortController()
    active.current = request
    setProgress(0)
    try {
      const data = await scanAssociations(response.results, windows =>
        queryStudy('associations', { pattern: term, language, windows }, request.signal),
      request.signal, setProgress)
      if (!request.signal.aborted) {
        onChange(data)
        onCompleted(data, term, language)
      }
    } catch (e) {
      if (!request.signal.aborted) setError(e instanceof Error ? e.message : 'No se pudo buscar el término.')
    } finally {
      if (!request.signal.aborted) setProgress(null)
    }
  }

  return <section aria-label="Búsqueda secundaria" className="study-tools">
    <form onSubmit={submit} className="no-print">
      <input aria-label="Término asociado" placeholder="Término asociado" dir="auto"
        value={term} required maxLength={100} onChange={e => { reset(); setTerm(e.target.value) }} />
      <select aria-label="Idioma del término asociado" value={language}
        onChange={e => { reset(); setLanguage(e.target.value as typeof language) }}>
        <option value="hebrew">Hebreo</option><option value="latin">Latino</option>
      </select>
      <button className="btn-primary" disabled={pending}>Buscar en matrices</button>
      <HebrewDate disabled={pending} onUse={year => { reset(); setLanguage('hebrew'); setTerm(year) }} />
      {pending && <button type="button" className="btn-secondary"
        onClick={() => { reset(); setCancelled(true) }}>Cancelar secundaria</button>}
      {matches && <button type="button" className="btn-secondary"
        onClick={() => { reset(); setTerm('') }}>Quitar filtro</button>}
    </form>
    {error && <p role="alert" className="text-red-800">{error}</p>}
    <p role="status" className="text-sm text-slate-700">
      {pending && `Revisando matrices: ${progress} de ${total}…`}
      {cancelled && 'Búsqueda secundaria cancelada.'}
      {matches && <>Asociadas a <bdi>{term}</bdi>: {matches.indices.length} de {total} matrices devueltas.
        {matches.unavailable > 0 && ` Sin verificar: ${matches.unavailable}.`}
        {!matches.indices.length && ' Se mantienen los resultados principales.'}</>}
      {!matches && !pending && !cancelled && 'Salto variable · Primera coincidencia por matriz devuelta.'}
    </p>
  </section>
}
