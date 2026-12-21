import { useContext } from 'react'
import { SheetContext } from '../lib/sheetContext'
import { useStore } from '../store'
import { stackColor } from '../lib/volumeProjection'

export default function SheetLegend({ inspect }: { inspect: (id: string) => void }) {
  const { entries, primary } = useContext(SheetContext)
  const toggle = useStore(state => state.togglePin)
  const notice = useStore(state => state.referenceNotice)
  const active = entries.filter(entry => entry.checked).length

  return <section className="sheet-key" aria-label="Palabras de esta hoja">
    <header><h3>Palabras de esta hoja</h3><span>{active} de {entries.length} {entries.length === 1 ? 'marca' : 'marcas'}</span></header>
    <div className="key-main">
      <bdi style={{ backgroundColor: stackColor(0) }}>{primary}</bdi>
      <span>Principal</span>
    </div>
    <div className="key-paths">
      {[...entries].reverse().map(pin => <label key={pin.id} data-checked={pin.checked} title={pin.cells.join(' → ')}
        onMouseEnter={() => inspect(pin.id)} onMouseLeave={() => inspect('')}
        onFocus={() => inspect(pin.id)} onBlur={() => inspect('')}>
        <input type="checkbox" checked={pin.checked} onChange={() => toggle(pin.id)} />
        <span>
          <bdi style={{ backgroundColor: pin.color }}>{pin.term}</bdi>
          {pin.pattern !== pin.term && <bdi lang="he">{pin.pattern}</bdi>}
          <small>{pin.origin === 'Diccionario' && pin.meaning?.endsWith(' · ' + pin.term)
            ? 'Diccionario · ' + pin.meaning.split(' · ')[0] : pin.meaning || pin.origin}</small>
        </span>
        <span className="key-coordinates">{pin.cells[0]} → {pin.cells.at(-1)}
          <small>{pin.crosses ? 'Cruza la principal' : 'Sin cruce'}</small>
        </span>
      </label>)}
    </div>
    {notice && <p role="status">{notice}</p>}
    <p className="no-print">{entries.length
      ? 'Pasa el cursor por una palabra para seguir su recorrido.'
      : 'Selecciona una palabra del diccionario para marcarla aquí.'}</p>
  </section>
}
