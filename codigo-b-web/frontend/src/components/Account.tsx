import { useEffect, useRef, useState, type FormEvent } from 'react'
import { createPortal } from 'react-dom'
import { useStore, type SearchFormData } from '../store'
import { LibraryError, libraryRequest, type SavedQuery, type Session } from '../lib/account'
import { queryForAccount, sharedToken } from '../lib/accountQuery'
import { TERMS_VERSION } from '../lib/consent'
import { TermsButton } from './Consent'
import VisitDashboard from './VisitDashboard'
import './account.css'

const ACCOUNT_SESSION_EVENT = 'codigo-b-account-session'
type Repeat = (form: SearchFormData) => void
const linkFor = (token: string) => location.origin + location.pathname + '#compartir/' + token
const reason = (error: unknown) => error instanceof LibraryError ? error.message : 'No se pudo conectar. Inténtalo de nuevo.'

function Summary({ query }: { query: SearchFormData }) {
  const direction = { both: 'Ambas direcciones', forward: 'Adelante', backward: 'Atrás' }[query.direction]
  const mode = { standard: 'Estándar', atbash: 'Atbash', next: 'Siguiente', previous: 'Anterior' }[query.patternMode]
  return <div className="query-summary">
    <strong><bdi>{query.pattern}</bdi></strong>
    <small>{query.language === 'latin' ? 'Latino' : 'Hebreo'} · {mode} · {direction}</small>
    <small>Saltos {query.minSkip}–{query.maxSkip} · Máximo {query.maxResults} resultados</small>
  </div>
}

function Shared({ token, repeat }: { token: string; repeat: Repeat }) {
  const [query, setQuery] = useState<SearchFormData>()
  const [error, setError] = useState('')
  useEffect(() => {
    const controller = new AbortController()
    libraryRequest<{ query: SearchFormData }>('shared/' + token, undefined, controller.signal)
      .then(data => { if (!controller.signal.aborted) setQuery(data.query) })
      .catch(e => { if (!controller.signal.aborted) setError(reason(e)) })
    return () => controller.abort()
  }, [token])
  if (error) return <p role="alert">{error}</p>
  if (!query) return <p role="status">Abriendo enlace…</p>
  return <>
    <Summary query={query} />
    <p>Esta consulta fue compartida por otra persona. La búsqueda solo se ejecuta si eliges repetirla.</p>
    <button className="account-main" onClick={() => repeat(query)}>Repetir búsqueda</button>
  </>
}

function Library({ repeat }: { repeat: Repeat }) {
  const form = useStore(s => s.submittedQuery)
  const [session, setSession] = useState<Session>()
  const [items, setItems] = useState<SavedQuery[]>([])
  const [signup, setSignup] = useState(false)
  const [confirm, setConfirm] = useState('')
  const panel = useRef<HTMLDivElement>(null)
  const returnTo = useRef('')
  const aliasInput = useRef<HTMLInputElement>(null)
  const identity = useRef<HTMLElement>(null)
  useEffect(() => {
    if (session?.alias) identity.current?.focus()
    else aliasInput.current?.focus()
  }, [session, signup])

  function cancelConfirmation() {
    returnTo.current = confirm
    setConfirm('')
  }
  useEffect(() => {
    if (confirm || !returnTo.current) return
    const buttons = panel.current?.querySelectorAll<HTMLButtonElement>('[data-confirm]')
    buttons?.forEach(button => {
      if (button.dataset.confirm === returnTo.current) button.focus()
    })
    returnTo.current = ''
  }, [confirm])
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const feedback = useRef<HTMLParagraphElement>(null)
  useEffect(() => {
    if (!busy && (message || error) && document.activeElement === document.body) feedback.current?.focus()
  }, [busy, message, error])

  useEffect(() => {
    const ctrl = new AbortController()
    const load = async () => {
      const current = await libraryRequest<Session>('account/session', undefined, ctrl.signal)
      const saved = current.alias ? await libraryRequest<SavedQuery[]>('account/searches', undefined, ctrl.signal, current.alias) : []
      if (!ctrl.signal.aborted) { setSession(current); setItems(saved) }
    }
    load().catch(e => { if (!ctrl.signal.aborted) setError(reason(e)) })
    return () => ctrl.abort()
  }, [])

  async function act(request: () => Promise<void>) {
    if (busy) return
    setBusy(true)
    setError('')
    setMessage('')
    try { await request(); setConfirm('') }
    catch (e) {
      if (e instanceof LibraryError && e.status === 401 && confirm !== 'account') {
        setItems([]); setSession({ alias: null })
      }
      setError(reason(e))
    } finally { setBusy(false) }
  }

  function authenticate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const data = new FormData(event.currentTarget)
    void act(async () => {
      const current = await libraryRequest<Session>(signup ? 'account/register' : 'account/login', {
        alias: data.get('alias'), password: data.get('password'),
        termsVersion: signup && data.has('accept') ? TERMS_VERSION : undefined,
      })
      setSession(current)
      setItems(await libraryRequest<SavedQuery[]>('account/searches', undefined, undefined, current.alias))
      window.dispatchEvent(new Event(ACCOUNT_SESSION_EVENT))
    })
  }

  function signOut(password?: FormDataEntryValue | null) {
    void act(async () => {
      await libraryRequest(password ? 'account/delete' : 'account/logout', password ? { password } : {}, undefined, session?.alias)
      setItems([]); setSession({ alias: null }); setSignup(false)
      window.dispatchEvent(new Event(ACCOUNT_SESSION_EVENT))
      setMessage(password ? 'Cuenta y enlaces eliminados.' : 'Sesión cerrada.')
    })
  }

  function change(item: SavedQuery, action: 'delete' | 'publish' | 'withdraw') {
    void act(async () => {
      const result = await libraryRequest<{share: string | null}>('account/searches/' + item.id + '/' + action,
        action === 'publish' ? { confirm: true } : {}, undefined, session?.alias)
      setItems(current => action === 'delete' ? current.filter(row => row.id !== item.id) :
        current.map(row => row.id === item.id ? { ...row, share: result.share } : row))
      setMessage(action === 'delete' ? 'Búsqueda eliminada.' : result.share ? 'Enlace publicado.' : 'Enlace retirado.')
    })
  }

  return <div ref={panel} onKeyDown={event => {
    if (event.key === 'Escape' && confirm) {
      event.preventDefault()
      if (!busy) cancelConfirmation()
    }
  }}>
    {(error || message) && <p ref={feedback} tabIndex={-1} role={error ? 'alert' : 'status'}>{error || message}</p>}
    {!session ? !error && <p role="status">Consultando la cuenta…</p> :
      session.enabled === false ? <p>El registro aún no está habilitado. Puedes seguir explorando sin cuenta.</p> :
      !session.alias ? <form onSubmit={authenticate} key={String(signup)}>
        <p>{form ? 'Inicia sesión para guardar la búsqueda actual.' : 'Guarda tus consultas en privado. Tú decides cuáles compartir.'}</p>
        <label>Alias<input ref={aliasInput} required name="alias" autoComplete="username" maxLength={30} pattern="[a-zA-Z][a-zA-Z0-9_\-]{2,29}" /></label>
        <small>De 3 a 30 caracteres. Empieza con una letra y usa letras sin acento, números, guion o guion bajo.</small>
        <label>Contraseña<input required name="password" type="password" minLength={15} maxLength={128}
          autoComplete={signup ? 'new-password' : 'current-password'} /></label>
        <small>De 15 a 128 caracteres. No pedimos correo: no hay recuperación de contraseña.</small>
        {signup && <>
          <TermsButton />
          <label className="accept-terms"><input required type="checkbox" name="accept" />Acepto los términos y la política de privacidad.</label>
        </>}
        <div className="account-actions">
          <button className="account-main" disabled={busy}>{signup ? 'Registrarme' : 'Iniciar sesión'}</button>
          <button type="button" disabled={busy} onClick={() => { setSignup(!signup); setError(''); setMessage('') }}>
            {signup ? 'Ya tengo cuenta' : 'Crear cuenta'}</button>
        </div>
      </form> : <>
        <div className="account-row"><strong tabIndex={-1} ref={identity}>@{session.alias}</strong><button disabled={busy} onClick={() => signOut()}>Cerrar sesión</button></div>
        {session.owner && <VisitDashboard alias={session.alias} />}
        {!session.owner && location.hash === '#activar-estadisticas' && <form onSubmit={e => {
          e.preventDefault()
          const code = new FormData(e.currentTarget).get('code')
          void act(async () => {
            setSession(await libraryRequest<Session>('account/activate', { code }, undefined, session.alias))
            window.dispatchEvent(new Event(ACCOUNT_SESSION_EVENT))
            history.replaceState(null, '', location.pathname)
            setMessage('Panel privado activado.')
          })
        }}>
          <label>Código de propietario<input type="password" name="code" autoComplete="off" minLength={43} maxLength={43} required /></label>
          <p>Vincularás el panel privado únicamente a @{session.alias}. El código vence en 10 minutos.</p>
          <button className="account-main" disabled={busy}>Activar panel privado</button>
        </form>}
        {form && <div className="save-current">
          <Summary query={form} />
          <p>Solo se guardan el término y la configuración. Las marcas y el historial no se suben.</p>
          <button className="account-main" disabled={busy} onClick={() => act(async () => {
            const saved = await libraryRequest<SavedQuery>('account/searches', queryForAccount(form), undefined, session.alias)
            setItems(current => [saved, ...current.filter(row => row.id !== saved.id)])
            setMessage(saved.share ? 'Ya estaba guardada y publicada.' : 'Guardada en privado.')
          })}>Guardar en mi cuenta</button>
        </div>}
        <h3>Mis búsquedas · {items.length}/50</h3>
        {!items.length && <p>{form ? 'Aún no has guardado ninguna búsqueda.' : 'Realiza una búsqueda y vuelve aquí para guardarla.'}</p>}
        {items.map(item => <article className="saved-query" key={item.id}>
          <div className="account-row"><Summary query={item.query} /><small>{item.share ? 'Con enlace' : 'Privada'}</small></div>
          {item.share && <div className="account-row">
            <input readOnly value={linkFor(item.share)} aria-label="Enlace público" onFocus={e => e.currentTarget.select()} />
            <button disabled={busy} onClick={() => !navigator.clipboard ? setError('Selecciona el enlace para copiarlo.') : navigator.clipboard.writeText(linkFor(item.share!))
              .then(() => setMessage('Enlace copiado.')).catch(() => setError('Selecciona el enlace para copiarlo.'))}>Copiar</button>
          </div>}
          {confirm === 'publish-' + item.id ? <>
            <p id="publish-warning">Cualquier persona con el enlace podrá ver y repetir el término y los parámetros de arriba, sin tu alias. No publiques datos personales. Retirar el enlace no elimina las copias.</p>
            <div className="account-actions">
              <button disabled={busy} className="account-main" onClick={() => change(item, 'publish')}>Confirmar publicación</button>
              <button autoFocus aria-describedby="publish-warning" disabled={busy} onClick={cancelConfirmation}>Cancelar</button>
            </div>
          </> : confirm === 'remove-' + item.id ? <div className="account-actions" key="confirm-removal">
            <p id="remove-warning">Se eliminarán esta búsqueda y su enlace, si lo tiene. No se puede deshacer.</p>
            <button className="account-danger" disabled={busy} onClick={() => change(item, 'delete')}>Eliminar búsqueda y enlace</button>
            <button autoFocus aria-describedby="remove-warning" disabled={busy} onClick={cancelConfirmation}>Cancelar</button>
          </div> : <div className="account-actions">
            <button disabled={busy} onClick={() => repeat(item.query)}>Repetir búsqueda</button>
            {item.share ? <button disabled={busy} onClick={() => change(item, 'withdraw')}>Retirar enlace</button> :
              <button data-confirm={'publish-' + item.id} disabled={busy} onClick={() => setConfirm('publish-' + item.id)}>Publicar</button>}
            <button data-confirm={'remove-' + item.id} disabled={busy} onClick={() => setConfirm('remove-' + item.id)}>Eliminar</button>
          </div>}
        </article>)}
        <small>El historial de este navegador es independiente de la cuenta. En equipos compartidos usa solo cookies necesarias.</small>
        {confirm !== 'account' ? <button data-confirm="account" disabled={busy} className="account-danger" onClick={() => setConfirm('account')}>Eliminar mi cuenta</button> :
          <form onSubmit={e => { e.preventDefault(); signOut(new FormData(e.currentTarget).get('password')) }}>
            <p id="delete-warning">Se eliminarán la cuenta, las consultas guardadas y sus enlaces. No se puede deshacer.</p>
            <label>Contraseña actual<input autoFocus aria-describedby="delete-warning" name="password" required type="password" autoComplete="current-password" /></label>
            <div className="account-actions"><button className="account-danger" disabled={busy}>Confirmar eliminación</button>
              <button type="button" disabled={busy} onClick={cancelConfirmation}>Cancelar</button></div>
          </form>}
      </>}
  </div>
}

export default function Account({ repeat }: { repeat: Repeat }) {
  const dialog = useRef<HTMLDialogElement>(null)
  const [open, setOpen] = useState(false)
  const [token, setToken] = useState<string | null>(null)
  const loading = useStore(s => s.isLoading)
  useEffect(() => {
    function matchLink() {
      const token = sharedToken(location.hash)
      if (token) { setToken(token); setOpen(true) }
      if (location.hash === '#activar-estadisticas') setOpen(true)
    }
    matchLink()
    window.addEventListener('hashchange', matchLink)
    return () => window.removeEventListener('hashchange', matchLink)
  }, [])
  useEffect(() => { if (open) dialog.current?.showModal() }, [open])
  function run(form: SearchFormData) {
    dialog.current?.close()
    repeat(queryForAccount(form))
  }
  return <>
    <button type="button" className="btn-secondary" disabled={loading} onClick={() => setOpen(true)}>Mi cuenta</button>
    {createPortal(<dialog ref={dialog} className="account-dialog" aria-labelledby="account-title" onClose={event => {
      if (event.target !== event.currentTarget) return
      if (token) history.replaceState(null, '', location.pathname + location.search)
      setOpen(false); setToken(null)
    }}>
      <div className="account-row"><h2 id="account-title">{token ? 'Búsqueda compartida' : 'Mi cuenta'}</h2>
        <button type="button" onClick={() => dialog.current?.close()}>Cerrar</button></div>
      {open && (token ? <Shared key={token} token={token} repeat={run} /> : <Library repeat={run} />)}
    </dialog>, document.body)}
  </>
}
