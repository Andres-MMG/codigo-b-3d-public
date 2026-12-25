import { useEffect, useMemo, useRef, useState } from 'react'
import { backupArchive, importArchive, listActivity, notifyHistoryChange, readScans, type JournalRecord } from '../lib/journal'
import { findPages, normalizeLabel, type ScanPage } from '../lib/discovery'
import { useStore } from '../store'
import { refreshEntry, refreshPage } from '../lib/autoDiscovery'
import { useReadings } from '../lib/useReadings'
import { CONSENT_EVENT, journalPersistenceEnabled } from '../lib/consent'

function formatSavedAt(value: string): string {
  return new Date(value).toLocaleString('es-CL', { dateStyle: 'short', timeStyle: 'medium' })
}

function isCompleted(entry: JournalRecord): entry is Extract<JournalRecord, { response: unknown }> {
  return entry.kind !== 'attempt'
}

function summary(entry: JournalRecord): string {
  if (entry.kind === 'attempt' && entry.status === 'pending') return 'En curso o interrumpida'
  if (!isCompleted(entry)) return entry.status === 'cancelled' ? 'Cancelada' : `Fallida${entry.message ? ` · ${entry.message}` : ''}`
  if (entry.response.meta.partial) return `${entry.response.results.length} resultados · parcial`
  return entry.response.results.length === 0 ? 'Sin resultados' : `${entry.response.results.length} resultados`
}

export default function SearchHistory() {
  const { readings, failed } = useReadings()
  const [records, setEntries] = useState<JournalRecord[]>([])
  const entries = useMemo(() => records.map(r => isCompleted(r) ? refreshEntry(r, readings) : r), [records, readings])
  const [notice, setNotice] = useState<string | null>(null)
  const [filter, setFilter] = useState('')
  const [expanded, setExpanded] = useState(false)
  const [rawScans, setScans] = useState<ScanPage[]>([])
  const scans = useMemo(() => rawScans.map(s => refreshPage(s, readings)), [rawScans, readings])
  const [status, setStatus] = useState('all')
  const [limit, setLimit] = useState(25)
  const fileInput = useRef<HTMLInputElement>(null)
  const restoreHistory = useStore(state => state.restoreHistory)

  useEffect(() => {
    let version = 0
    const refresh = () => {
      const current = ++version
      void Promise.all([listActivity(), expanded ? readScans() : Promise.resolve([])]).then(([items, pages]) => {
        if (current === version) { setEntries(items); setScans(pages) }
      }).catch(() => {
        if (current === version) setNotice('No se pudo abrir el archivo local de búsquedas.')
      })
    }
    refresh()
    window.addEventListener('codigo-b-history', refresh)
    window.addEventListener(CONSENT_EVENT, refresh)
    return () => {
      version++
      window.removeEventListener('codigo-b-history', refresh)
      window.removeEventListener(CONSENT_EVENT, refresh)
    }
  }, [expanded])

  const matches = useMemo(() => {
    const byRun = new Map<string, ScanPage[]>()
    for (const scan of findPages(scans, filter)) {
      const pages = byRun.get(scan.run) ?? []
      pages.push(scan)
      byRun.set(scan.run, pages)
    }
    return byRun
  }, [scans, filter])
  const visible = useMemo(() => {
    const query = normalizeLabel(filter)
    return entries.filter(entry => {
      const outcome = !isCompleted(entry) ? 'attempt' : entry.response.meta.partial ? 'partial'
        : entry.response.results.length ? 'found' : 'empty'
      if (status !== 'all' && status !== outcome) return false
      return !query || normalizeLabel(entry.form.pattern + ' ' + summary(entry)).includes(query) ||
        matches.has(entry.id) || (isCompleted(entry) && entry.associations.some(a =>
          normalizeLabel(a.term + ' ' + (a.gloss ?? '')).includes(query)))
    })
  }, [entries, filter, matches, status])

  const backup = async () => {
    try {
      const blob = new Blob([await backupArchive()], { type: 'application/json' })
      const url = URL.createObjectURL(blob)
      const anchor = document.createElement('a')
      anchor.href = url
      anchor.download = `codigo-b-historial-${new Date().toISOString().slice(0, 10)}.json`
      anchor.click()
      setTimeout(() => URL.revokeObjectURL(url), 1000)
    } catch { setNotice('No se pudo crear el respaldo completo.') }
  }
  const restoreBackup = async (file: File | undefined) => {
    if (!file) return
    try {
      const count = await importArchive(await file.text())
      setNotice(`Se restauraron ${count} registros sin borrar el archivo existente.`)
      notifyHistoryChange()
    } catch (error) {
      setNotice(error instanceof Error ? error.message : 'No se pudo restaurar el respaldo.')
    } finally {
      if (fileInput.current) fileInput.current.value = ''
    }
  }

  return <section className="search-history no-print" aria-label="Historial local de búsquedas">
    <div><button type="button" className="history-toggle" aria-expanded={expanded} onClick={() => setExpanded(!expanded)}>
      Historial local · {entries.length} {expanded ? '−' : '+'}
    </button><span>Archivo local</span></div>
    {!expanded && entries[0] && <p>Última: <bdi>{entries[0].form.pattern}</bdi> · {summary(entries[0])}</p>}
    {notice && <p role="status">{notice}</p>}
    {expanded && <>
    {failed && <p role="alert">Diccionario no disponible. Se muestran las lecturas guardadas.</p>}
    <p>{journalPersistenceEnabled()
      ? 'El historial se guarda en este navegador. Respáldalo antes de cambiar de navegador o borrar sus datos.'
      : 'Historial temporal: al recargar se perderán estos registros. Puedes descargar un respaldo o guardar consultas en Mi cuenta.'}</p>
    <div className="history-toolbar">
      <label><span className="sr-only">Filtrar historial</span><input type="search" value={filter} onChange={event => setFilter(event.target.value)} placeholder="Consulta, palabra o traducción" /></label>
      <select aria-label="Estado de las búsquedas" value={status} onChange={event => setStatus(event.target.value)}>
        <option value="all">Todos los estados</option><option value="found">Con resultados</option>
        <option value="empty">Sin resultados</option><option value="partial">Parciales</option><option value="attempt">Sin completar</option>
      </select>
      <button type="button" className="btn-secondary" onClick={backup} disabled={!entries.length}>Respaldar</button>
      <button type="button" className="btn-secondary" onClick={() => fileInput.current?.click()}>Restaurar</button>
      <input ref={fileInput} hidden type="file" accept="application/json,.json" onChange={event => void restoreBackup(event.target.files?.[0])} />
    </div>
    <p>{visible.length} {visible.length === 1 ? 'registro' : 'registros'} · Al restaurar se añaden registros sin borrar los actuales. Repetir un respaldo puede duplicarlos.</p>
    <ul>
      {visible.slice(0, limit).map(entry => <li key={entry.id}>
        <div><strong><bdi>{entry.form.pattern}</bdi></strong>
          <span>{summary(entry)} · {formatSavedAt(entry.savedAt)}</span>
          {isCompleted(entry) && <span>Saltos {entry.form.minSkip}–{entry.form.maxSkip}
            {entry.response.results.length > 0 && ' · pág. ' + (entry.selectedResultIndex + 1)}</span>}
        </div>
        {isCompleted(entry) && <div className="history-actions">
          <button type="button" className="btn-secondary" onClick={() => { restoreHistory(entry); setExpanded(false) }}>Abrir</button>
          {matches.has(entry.id) && <button type="button" className="btn-secondary"
            onClick={() => {
              const scan = matches.get(entry.id)![0]
              restoreHistory({ ...entry, selectedResultIndex: scan.page, openDiscovery: { mode: scan.mode, minimum: scan.minimum, filter } })
              setExpanded(false)
            }}>Ver hallazgos · {matches.get(entry.id)?.length} análisis</button>}
          {entry.associations.length > 0 && <details><summary>Términos guardados · {entry.associations.length}</summary>
          {entry.associations.map(association => <button key={association.id} type="button" className="btn-secondary"
            onClick={() => { restoreHistory(entry, association); setExpanded(false) }}>Abrir <bdi>{association.term}</bdi>
            {association.gloss && ' · ' + association.gloss}
            {association.kind ? ' · pág. ' + (association.selectedResultIndex + 1) : ' · ' + association.data.indices.length + ' matrices'}
            {association.kind && !association.data.items[0]?.[1].paths.length && ' · sin resultados'}</button>)}
          </details>}
        </div>}
      </li>)}
    </ul>
    {visible.length > limit && <button type="button" className="btn-secondary" onClick={() => setLimit(limit + 25)}>Ver más registros</button>}
    </>}
  </section>
}
