import { useEffect, useMemo, useRef, useState } from 'react'
import { useStore } from '../store'
import { discoverDates, groupDates } from '../lib/dateMatches'
import { normalizeLabel } from '../lib/discovery'
import type { StackLayer } from '../lib/matrixStack'
import type { WordPin } from '../lib/wordPins'
import './dateList.css'

export type DateSelection = { label: string; pins: WordPin[] }

type Props = {
  layers: StackLayer[]
  sheet: number | null
  selection?: DateSelection
  colors: Map<string, string>
  reset: () => void
}

function describe(pins: WordPin[]) {
  const sheets = [...new Set(pins.map(pin => pin.sheet + 1))].sort((a, b) => a - b)
  const scope = sheets.length > 3 ? sheets.length + ' hojas' :
    (sheets.length === 1 ? 'Hoja ' : 'Hojas ') + sheets.join(', ')
  const count = pins.length > 1 ? ' · ' + pins.length + ' recorridos' : ''
  return scope + count + (pins.some(pin => pin.crosses) ? ' · Cruza' : ' · Sin cruce')
}

function DateGroup({ title, items, empty, colors }: {
  title: string; items: ReturnType<typeof groupDates>; empty: string; colors: Props['colors']
}) {
  const [limit, setLimit] = useState(40)
  const saved = useStore(state => state.wordPins)
  const checked = new Set(saved.filter(pin => pin.checked).map(pin => pin.id))
  return <section>
    <h4>{title} <span>{items.length}</span></h4>
    {!items.length && <p>{empty}</p>}
    {items.slice(0, limit).map(({ pins, label }) => {
      const term = pins[0].term
      const active = pins.every(pin => checked.has(pin.id))
      const partial = !active && pins.some(pin => checked.has(pin.id))
      return <button type="button" className="date-hit" key={label} aria-pressed={partial ? 'mixed' : active}
        onClick={() => {
          if (!active) return useStore.getState().addPins(pins, true)
          const ids = new Set(pins.map(pin => pin.id))
          useStore.setState(state => ({
            wordPins: state.wordPins.map(pin => ids.has(pin.id) ? { ...pin, checked: false } : pin),
          }))
        }}>
        <span className="date-check" aria-hidden="true">
          {(active || partial) && <svg viewBox="0 0 16 16"><path d={partial ? 'M3 8h10' : 'm3 8 3 3 7-7'}
            fill="none" stroke="currentColor" strokeWidth="2" /></svg>}
        </span>
        <span><strong>{label}</strong><small>{describe(pins)}</small></span>
        <bdi lang="he" dir="rtl" style={{ color: active || partial ? colors.get(normalizeLabel(term)) : undefined }}>{term}</bdi>
      </button>
    })}
    {limit < items.length && <button type="button" onClick={() => setLimit(limit + 40)}>Ver más resultados</button>}
  </section>
}

export default function DateList({ layers, sheet, selection, reset, colors }: Props) {
  const [query, setQuery] = useState('')
  const list = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (window.matchMedia('(max-width: 740px)').matches)
      list.current?.closest('aside')?.scrollIntoView({ block: 'nearest' })
  }, [])
  const result = useMemo(() => {
    try {
      const hits = selection?.pins ?? discoverDates(layers, sheet)
      return { items: groupDates(hits) }
    } catch {
      return { error: 'No se pudo leer el calendario hebreo en este navegador.' }
    }
  }, [layers, sheet, selection])
  if (!result.items) return <p role="alert">{result.error}</p>
  const matches = result.items.filter(item => item.label.includes(query.trim()))
  const dates = matches.filter(item => item.pins[0].origin === 'Fecha')
  const years = matches.filter(item => item.pins[0].origin === 'Año')
  return <div ref={list} className="date-list">
    <h3>{sheet === null ? 'Fechas en todas las hojas' : 'Fechas en la hoja ' + (sheet + 1)}</h3>
    {selection ? <div className="date-scope"><strong>{selection.label}</strong>
      <button type="button" onClick={reset}>Volver a la lista automática</button>
    </div> : <p>1900–2100 · Letras contiguas en 8 direcciones.</p>}
    <p>Selecciona una fila para marcar sus recorridos. Son coincidencias de letras, no predicciones.</p>
    {result.items.length > 0 && <input type="search" aria-label="Filtrar fechas y años" placeholder="Filtrar por fecha o año" value={query}
      onChange={event => setQuery(event.target.value)} />}
    <div className="v-results" key={query}>
      <DateGroup title="Fechas completas" colors={colors} items={dates} empty="No se encontró día, mes y año juntos." />
      <DateGroup title="Solo años" colors={colors} items={years} empty="No hay años con estos criterios." />
      <p>Los años hebreos abarcan parte de dos años civiles. Por sí solos no indican un día concreto.</p>
      {!selection && <p>Para buscar un año con saltos, elige «Buscar día o intervalo».</p>}
    </div>
  </div>
}
