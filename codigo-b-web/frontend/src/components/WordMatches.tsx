import { useEffect, useState } from 'react'
import { useStore, type SearchResponse } from '../store'
import { locateWord } from '../lib/useReferenceWords'
import { visiblePins, type WordPin } from '../lib/wordPins'
import { normalizeLabel } from '../lib/discovery'
import { isVideoExample, videoGroups, videoTerms } from '../lib/searchExamples'
import './wordMatches.css'

interface Props {
  response: SearchResponse
  sheet: number | null
  filter: string
  colors?: Map<string, string>
}

function ExampleReport({ pins, total }: { pins: WordPin[]; total: number }) {
  const verified = useStore(state => state.verifiedSheets)
  const locations = new Map(videoTerms.map(term => [term, new Set<number>()]))
  for (const pin of pins) locations.get(pin.term)?.add(pin.sheet + 1)
  const found = videoTerms.filter(term => locations.get(term)!.size)
  const complete = verified.length === total
  return <details className="example-report">
    <summary>{found.length} de {videoTerms.length} referencias encontradas
      <small>{complete ? 'Ver todas las hojas y ausencias' : `Hojas comprobadas: ${verified.length} de ${total}`}</small>
    </summary>
    {videoGroups.map(group => <div key={group.label}>
      <strong>{group.label}</strong>
      {group.terms.map(term => {
        const sheets = [...locations.get(term)!]
        return <div key={term}>
          <bdi>{term}</bdi><span>{sheets.length ? sheets.map(n => 'Hoja ' + n).join(' · ') :
            complete ? 'Sin coincidencia' : 'Sin verificar'}</span>
        </div>
      })}
    </div>)}
  </details>
}

// The parent list is keyed by sheet and query, so a preview never follows a
// filter change. Only checked paths become part of the current search.
export default function WordMatches({ response, sheet, filter, colors }: Props) {
  const pins = useStore(state => state.wordPins)
  const notice = useStore(state => state.referenceNotice)
  const add = useStore(state => state.addPins)
  const toggle = useStore(state => state.togglePin)
  const [result, setResult] = useState<{ pins: WordPin[]; message?: string }>()
  const term = filter.trim().toUpperCase()
  const large = sheet === null && response.results.length > 64
  const video = isVideoExample(response.results[0].pattern)
  const searchable = /^[A-ZÑ0-9א-ת]{3,25}$/u.test(term) && !(video && videoTerms.includes(term))
  const saved = visiblePins(pins, filter, sheet)
  const known = new Set(saved.map(pin => pin.id))
  const extra = result?.pins.filter(pin => !known.has(pin.id)) ?? []

  useEffect(() => {
    if (!searchable || large) return
    const controller = new AbortController()
    const { signal } = controller
    const timer = window.setTimeout(async () => {
      try {
        const hits = await locateWord(response, sheet, { term, origin: 'Tu búsqueda' }, signal)
        if (!signal.aborted) setResult({
          pins: hits.pins,
          message: hits.unavailable ? 'Hay hojas no disponibles.' : undefined,
        })
      } catch {
        if (!signal.aborted) setResult({ pins: [], message: 'No se pudo buscar el término en las letras.' })
      }
    }, 400)
    return () => { window.clearTimeout(timer); controller.abort() }
  }, [response, sheet, term, searchable, large])

  const rows = [...saved, ...extra]
  const status = !searchable ? '' : large ? 'Selecciona una hoja o usa «Buscar en matrices».' :
    !result ? 'Buscando en las letras…' : result.message || (!rows.length ? 'Sin coincidencias directas en estas hojas.' : '')
  const report = video && !filter
  if (!rows.length && !status && !notice && !report && !video) return null
  return <div className="word-matches" role="group" aria-label="Palabras destacadas">
    {report && <ExampleReport pins={pins} total={response.results.length} />}
    {video && videoTerms.includes(term) && !saved.length && <small>Sin recorridos marcados para {term} en esta selección.</small>}
    {rows.length > 0 && <header>
      <strong>Destacadas · {rows.length}</strong>
      {!colors && extra.length > 0 && <button type="button" onClick={() => add(extra)}>Marcar {extra.length === 1 ? 'coincidencia' : 'todas'}</button>}
      {!filter && saved.some(pin => pin.checked) && <button type="button" onClick={() =>
        useStore.setState(state => ({ wordPins: state.wordPins.map(pin => known.has(pin.id) ? { ...pin, checked: false } : pin) }))
      }>Desmarcar visibles</button>}
      <small>Incluye coincidencias sin cruce y sin traducción.</small>
    </header>}
    {rows.map(pin => {
      const pinned = known.has(pin.id)
      const [a, b] = pin.cells.slice(0, 2).map(cell => cell.split(':').map(Number))
      const adjacent = Math.max(Math.abs(a[0] - b[0]), Math.abs(a[1] - b[1])) === 1
      return <label key={pin.id} title={pin.cells.join(' → ')} data-origin={pin.origin}>
        <input type="checkbox" checked={pinned && pin.checked}
          onChange={() => pinned ? toggle(pin.id) : add([pin])} />
        <span><strong style={{ color: colors?.get(normalizeLabel(pin.term)) }}><bdi>{pin.term}</bdi></strong> {pin.meaning ?? (pin.term !== pin.pattern && <bdi>{pin.pattern}</bdi>)}
          <small>{pin.origin} · {adjacent ? 'Contigua' : 'Con salto'} · {pin.crosses ? 'Cruza' : 'Sin cruce'}</small>
        </span>
        <span>Hoja {pin.sheet + 1}<small>{pin.cells[0]} → {pin.cells.at(-1)}</small></span>
      </label>
    })}
    {(notice || status) && <small role="status">{notice} {status}</small>}
  </div>
}
