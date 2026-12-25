import { useEffect, useRef, useState } from 'react'
import { useStore, type SearchFormData } from '../store'
import { LibraryError } from '../lib/account'
import { contributeCommunity, displayCommunityTerm, listCommunity, optionalCommunityTerm, removeCommunity, setCommunityLike, setCommunityPin, type CommunityItem } from '../lib/community'
import './communityHistory.css'

const ACCOUNT_SESSION_EVENT = 'codigo-b-account-session'
const EMPTY_QUERY: SearchFormData = {
  pattern: '', language: 'latin', patternMode: 'standard', minSkip: 1, maxSkip: 10000, maxResults: 10000, direction: 'both', searchIn: 'pentateuch',
}

type Compose = { query: SearchFormData; term: string; parentId: string | null }
type Confirmation = { kind: 'remove' | 'pin'; item: CommunityItem }

function errorMessage(error: unknown): string {
  if (error instanceof LibraryError && error.status === 503) return 'El historial de la comunidad no está disponible ahora.'
  return error instanceof LibraryError ? error.message : 'No se pudo actualizar la comunidad. Inténtalo de nuevo.'
}

function draftFor(query: SearchFormData | null, parentId: string | null = null, term = ''): Compose {
  const selected = query ?? EMPTY_QUERY
  return { query: { ...selected }, term: optionalCommunityTerm(selected.pattern, term), parentId }
}

function when(value: number): string {
  return new Date(value * 1000).toLocaleDateString('es-CL', { day: 'numeric', month: 'short' })
}

export default function CommunityHistory({ repeat }: { repeat: (form: SearchFormData, term?: string) => void }) {
  const currentQuery = useStore(state => state.submittedQuery)
  const suggestedTerm = useStore(state => state.suggestedTerm)
  const [items, setItems] = useState<CommunityItem[]>([])
  const [more, setMore] = useState(false)
  const [owner, setOwner] = useState(false)
  const [alias, setAlias] = useState<string | null>(null)
  const [expanded, setExpanded] = useState(false)
  const [loading, setLoading] = useState(true)
  const [busy, setBusy] = useState('')
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const [compose, setCompose] = useState<Compose | null>(null)
  const [confirmed, setConfirmed] = useState(false)
  const [confirmation, setConfirmation] = useState<Confirmation | null>(null)
  const feedback = useRef<HTMLParagraphElement>(null)
  const restoreAfterAction = useRef(false)
  useEffect(() => {
    if (busy || !restoreAfterAction.current) return
    restoreAfterAction.current = false
    if (document.activeElement === document.body) feedback.current?.focus()
  }, [busy, message, error])
  const pattern = useRef<HTMLInputElement>(null)
  const draftTrigger = useRef<HTMLElement | null>(null)
  const actionTrigger = useRef<HTMLElement | null>(null)

  function startDraft(draft: Compose) {
    draftTrigger.current = document.activeElement as HTMLElement
    setCompose(draft)
    setConfirmed(false)
    pattern.current?.focus()
  }

  function cancelDraft() {
    setCompose(null)
    draftTrigger.current?.focus()
  }

  function ask(action: Confirmation) {
    actionTrigger.current = document.activeElement as HTMLElement
    setConfirmation(action)
  }

  function cancelAction() {
    setConfirmation(null)
    actionTrigger.current?.focus()
  }
  const sequence = useRef(0)
  const controller = useRef<AbortController | null>(null)

  async function refresh(offset = 0, append = false) {
    controller.current?.abort()
    const signal = new AbortController()
    controller.current = signal
    const current = ++sequence.current
    setLoading(true)
    setError('')
    try {
      const page = await listCommunity(offset, signal.signal)
      if (current !== sequence.current || signal.signal.aborted) return
      setAlias(page.alias)
      setOwner(page.owner)
      setItems(previous => append ? [...new Map([...previous, ...page.items].map(item => [item.id, item])).values()] : page.items)
      setMore(page.more)
    } catch (caught) {
      if (current === sequence.current && !signal.signal.aborted) setError(errorMessage(caught))
    } finally {
      if (current === sequence.current) setLoading(false)
    }
  }

  useEffect(() => {
    void refresh()
    const onSessionChange = () => {
      setConfirmation(null); setCompose(null); setConfirmed(false); setMessage('')
      setItems([]); setOwner(false); setAlias(null)
      void refresh()
    }
    window.addEventListener(ACCOUNT_SESSION_EVENT, onSessionChange)
    return () => {
      controller.current?.abort()
      window.removeEventListener(ACCOUNT_SESSION_EVENT, onSessionChange)
    }
  }, [])

  async function act(id: string, operation: () => Promise<unknown>, success: string) {
    if (busy) return
    restoreAfterAction.current = true
    setBusy(id); setError(''); setMessage('')
    try {
      await operation()
      setMessage(success)
      await refresh()
      return true
    } catch (caught) {
      setError(errorMessage(caught))
    } finally {
      setBusy('')
    }
  }

  function updateCompose<K extends keyof SearchFormData>(key: K, value: SearchFormData[K]) {
    setConfirmed(false)
    setCompose(current => current ? { ...current, query: { ...current.query, [key]: value } } : current)
  }

  function submitContribution() {
    if (!compose || !confirmed) return
    void act('contribute', () => contributeCommunity(compose.query, compose.term, compose.parentId, alias), 'Aporte publicado de forma anónima.')
      .then(ok => { if (ok) { setCompose(null); setConfirmed(false); setExpanded(true) } })
  }

  const visible = expanded ? items : currentQuery ? [] : items.slice(0, 3)
  const searching = useStore(state => state.isLoading)
  return <section className="community-history no-print" aria-label="Historial de la comunidad">
    <div className="community-heading">
      <div><span>Laboratorio abierto</span><h2>Historial de la comunidad</h2></div>
      <button type="button" className="btn-secondary" disabled={loading || !!busy} onClick={() => void refresh()}>Actualizar</button>
    </div>
    <p className="community-intro">Primero las ideas ancladas, luego las más votadas. Solo se publica lo que confirmas, sin mostrar tu alias.</p>
    {(error || message) && <p ref={feedback} tabIndex={-1} role={error ? 'alert' : 'status'}>{error || message}</p>}
    <div className="community-actions">
      {currentQuery && <button type="button" className="btn-secondary" disabled={!!busy} onClick={() => startDraft(draftFor(currentQuery, null, suggestedTerm))}>Aportar esta búsqueda</button>}
      <button type="button" className="btn-secondary" disabled={!!busy} onClick={() => startDraft(draftFor(null))}>Nueva idea</button>
      <button type="button" className="community-toggle" aria-expanded={expanded} onClick={() => setExpanded(value => !value)}>{expanded ? 'Cerrar lista' : `Ver ideas${items.length ? ` · ${items.length}` : ''}`}</button>
    </div>
    {compose && <form className="community-compose" onSubmit={event => { event.preventDefault(); submitContribution() }}
      onKeyDown={event => { if (!busy && event.key === 'Escape') { event.preventDefault(); cancelDraft() } }}>
      <h3>{compose.parentId ? 'Aportar una variante' : 'Revisar aporte'}</h3>
      <label>Patrón de búsqueda<input ref={pattern} autoFocus dir="auto" required minLength={3} maxLength={100} value={compose.query.pattern} onChange={event => updateCompose('pattern', event.target.value)} /></label>
      <label>Término asociado<input dir="auto" placeholder="Opcional" value={compose.term} maxLength={80} onChange={event => {
        setConfirmed(false)
        setCompose({ ...compose, term: event.target.value })
      }} /></label>
      <div className="community-fields">
        <label>Idioma<select value={compose.query.language} onChange={event => updateCompose('language', event.target.value as SearchFormData['language'])}><option value="hebrew">Hebreo</option><option value="latin">Latino</option></select></label>
        <label>Salto mínimo<input type="number" min="1" max="10000" value={compose.query.minSkip} onChange={event => updateCompose('minSkip', Number(event.target.value))} /></label>
        <label>Salto máximo<input type="number" min="1" max="10000" value={compose.query.maxSkip} onChange={event => updateCompose('maxSkip', Number(event.target.value))} /></label>
      </div>
      <p>Vista previa: <bdi>{displayCommunityTerm(compose.term, compose.query.pattern)}</bdi> · {compose.query.language === 'hebrew' ? 'Hebreo' : 'Latino'} · saltos {compose.query.minSkip}–{compose.query.maxSkip}.</p>
      {!alias && <p>Sin cuenta, el aporte se retira al vencer la cookie de invitado (hasta 90 días). Si la borras antes, pierdes la opción de retirarlo desde este navegador.</p>}
      <label className="community-check"><input type="checkbox" checked={confirmed} onChange={event => setConfirmed(event.target.checked)} /> Confirmo que es una idea pública y no contiene información personal.</label>
      <div className="community-actions"><button className="account-main" disabled={!confirmed || !!busy}>Confirmar aporte</button><button type="button" className="btn-secondary" disabled={!!busy} onClick={cancelDraft}>Cancelar</button></div>
    </form>}
    {confirmation && <div className="community-confirm" role="group" aria-label="Confirmar acción"
      onKeyDown={event => { if (event.key === 'Escape') { event.preventDefault(); cancelAction() } }}>
      <p id="action-warning">{confirmation.kind === 'remove' ? 'Retirar este aporte lo quita de la lista pública. Esta acción no se puede deshacer.' : `${confirmation.item.pinned ? 'Desanclar' : 'Anclar'} cambia el orden visible de la comunidad.`}</p>
      <div className="community-actions"><button className={confirmation.kind === 'remove' ? 'account-danger' : 'account-main'} disabled={!!busy} onClick={() => {
        const current = confirmation
        setConfirmation(null)
        void act(`${current.kind}-${current.item.id}`, () => current.kind === 'remove'
          ? removeCommunity(current.item.id, alias)
          : setCommunityPin(current.item.id, !current.item.pinned, alias), current.kind === 'remove' ? 'Aporte retirado.' : current.item.pinned ? 'Aporte desanclado.' : 'Aporte anclado.')
      }}>Confirmar</button><button key={confirmation.kind + confirmation.item.id} type="button" className="btn-secondary" autoFocus aria-describedby="action-warning" onClick={cancelAction}>Cancelar</button></div>
    </div>}
    {(expanded || !!visible.length) && <div className="community-list" aria-busy={loading}>
      {loading && !items.length ? <p role="status">Cargando ideas…</p> : !items.length ? <p>Aún no hay aportes. Puedes proponer la primera idea sin crear una cuenta.</p> : <>
        {visible.map((item, i) => <div key={item.id}>
          {(!i || visible[i - 1].pinned !== item.pinned) && <h3>{item.pinned ? 'Ancladas' : 'Más valoradas'}</h3>}
          <CommunityCard item={item} busy={busy || (searching ? 'searching' : '')} owner={owner}
            repeat={(query, term) => { setExpanded(false); setMessage(''); repeat(query, term) }}
            openVariant={() => startDraft(draftFor(item.query, item.id, item.term))}
            onLike={() => void act('like-' + item.id, () => setCommunityLike(item.id, !item.liked, alias),
              item.liked ? 'Me gusta retirado.' : 'Gracias por valorar este aporte.')}
            onRemove={() => ask({ kind: 'remove', item })}
            onPin={() => ask({ kind: 'pin', item })} />
        </div>)}
        {expanded && more && <button type="button" className="btn-secondary" disabled={loading || !!busy} onClick={() => void refresh(items.length, true)}>Ver más ideas</button>}
      </>}
    </div>}
  </section>
}

function CommunityCard({ item, busy, owner, repeat, openVariant, onLike, onRemove, onPin }: { item: CommunityItem; busy: string; owner: boolean; repeat: (form: SearchFormData, term?: string) => void; openVariant: () => void; onLike: () => void; onRemove: () => void; onPin: () => void }) {
  const disabled = !!busy
  return <article className="community-card">
    <div><strong><bdi>{displayCommunityTerm(item.term, item.query.pattern)}</bdi></strong><small>{item.parentId ? 'Variante' : 'Anónimo'} · {when(item.created)} · saltos {item.query.minSkip}–{item.query.maxSkip}</small></div>
    <div className="community-card-actions">
      <button type="button" className="btn-secondary" disabled={disabled} onClick={() => repeat(item.query, item.term || undefined)}>Abrir</button>
      <button type="button" className="btn-secondary" disabled={disabled} onClick={openVariant}>Aportar</button>
      <button type="button" className="btn-secondary" disabled={disabled} aria-pressed={item.liked} onClick={onLike}>{item.liked ? 'Te gusta' : 'Me gusta'} · {item.likes}</button>
      {(item.mine || owner) && <button type="button" className="account-danger" disabled={disabled} onClick={onRemove}>Retirar</button>}
      {owner && <button type="button" className="btn-secondary" disabled={disabled} onClick={onPin}>{item.pinned ? 'Desanclar' : 'Anclar'}</button>}
    </div>
  </article>
}
