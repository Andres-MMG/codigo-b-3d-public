import { useEffect, useMemo, useState } from 'react'
import { type SearchResponse, useStore } from '../store'
import { listEntries, readScans } from '../lib/journal'
import type { HistoryEntry } from '../lib/history'
import { relatedEntries, type ScanPage } from '../lib/discovery'

interface Props {
  response: SearchResponse
  page: number
  onPage: (index: number) => void
}

export default function RelatedSearches({ response, page, onPage }: Props) {
  const id = useStore(state => state.activeHistoryId)
  const restore = useStore(state => state.restoreHistory)
  const [entries, setEntries] = useState<HistoryEntry[]>([])
  const [pages, setPages] = useState<ScanPage[]>([])
  const [open, setOpen] = useState(false)
  const [limit, setLimit] = useState(15)
  const [error, setError] = useState(false)

  useEffect(() => {
    if (!open || !id) return
    let version = 0
    const refresh = async () => {
      const request = ++version
      try {
        const [history, saved] = await Promise.all([listEntries(), readScans()])
        if (version !== request) return
        setEntries(history)
        setPages(saved)
        setError(false)
      } catch {
        if (version === request) setError(true)
      }
    }
    void refresh()
    window.addEventListener('codigo-b-history', refresh)
    return () => { version++; window.removeEventListener('codigo-b-history', refresh) }
  }, [id, open])

  const links = useMemo(() => id ? relatedEntries({ id, response }, entries) : [], [id, response, entries])
  const sharedTerms = useMemo(() => {
    const words = new Set(pages.filter(s => s.run === id).flatMap(s => s.items.map(i => i.word)))
    const shared = new Map<string, Map<string, number>>()
    for (const scan of pages) {
      if (scan.run === id) continue
      const seen = shared.get(scan.run) ?? new Map<string, number>()
      for (const item of scan.items) if (words.has(item.word)) seen.set(item.word, scan.page)
      if (seen.size) shared.set(scan.run, seen)
    }
    return shared
  }, [pages, id])

  function go(entry: HistoryEntry, index: number) {
    restore({ ...entry, selectedResultIndex: index })
    document.getElementById('panel-search')?.scrollIntoView()
  }
  return <details className="connections no-print" open={open} onToggle={e => setOpen(e.currentTarget.open)}>
    <summary>Cruces con otras búsquedas <span>Posiciones y palabras compartidas</span></summary>
    {!id ? <p>La búsqueda actual no se guardó.</p> : error ? <p role="alert">No se pudo leer el historial.</p> : <>
      <p>Se compara la posición de cada letra en el mismo texto, no solo las coordenadas de la cuadrícula.
        Se muestra el primer ejemplo por matriz y búsqueda relacionada.</p>
      {!links.length && <p>Sin posiciones compartidas entre los resultados guardados.</p>}
      <div className="link-list">
        {links.slice().sort((a,b) => Number(b.page === page) - Number(a.page === page)).slice(0, limit).map(link =>
          <div key={link.entry.id + ':' + link.page} className="connection-link">
            <button type="button" className="btn-secondary" onClick={() => {onPage(link.page); document.getElementById('matrix-entry')?.scrollIntoView()}}>
              Esta búsqueda · pág. {link.page + 1}
            </button>
            <span>Posiciones: {link.shared.join(', ')}</span>
            <button type="button" className="btn-secondary" onClick={() => go(link.entry, link.otherPage)}>
              Abrir <bdi>{link.entry.form.pattern}</bdi> · pág. {link.otherPage + 1}
            </button>
          </div>)}
        {links.length > limit && <button className="btn-secondary" onClick={() => setLimit(n => n + 30)}>Ver más cruces</button>}
      </div>
      <h4>Palabras en común</h4>
      <p>Solo matrices ya analizadas. Una palabra compartida no implica que las letras se crucen.</p>
      {!sharedTerms.size && <p>Sin palabras compartidas en los análisis guardados.</p>}
      {entries.map(entry => {
        const found = sharedTerms.get(entry.id)
        if (!found) return null
        return <div key={entry.id} className="connection-link">
          <button type="button" className="btn-secondary" onClick={() => go(entry, [...found.values()][0])}>
            Abrir <bdi>{entry.form.pattern}</bdi>
          </button>
          <span>{found.size} términos · {[...found.keys()].slice(0, 6).join(' · ')}</span>
        </div>
      })}
    </>}
  </details>
}
