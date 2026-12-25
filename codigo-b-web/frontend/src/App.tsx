import SearchForm from './components/SearchForm'
import ResultsList from './components/ResultsList'
import StatisticsPanel from './components/StatisticsPanel'
import ResourceViewer from './components/ResourceViewer'
import SearchHistory from './components/SearchHistory'
import CommunityHistory from './components/CommunityHistory'
import Account from './components/Account'
import LocalSuggestions from './components/LocalSuggestions'
import Consent from './components/Consent'
import type { SearchFormData } from './store'
import VolumeLab from './components/VolumeLab'
import MatrixStack from './components/MatrixStack'
import { lazy, Suspense, useEffect, useRef, useState } from 'react'
import type { PrimarySearch } from './lib/searchExamples'
import { sectionFromHash, sectionHash, type Page } from './lib/firstUse'
import './components/firstUse.css'

const LibraryLab = lazy(() => import('./components/LibraryLab'))

function App() {
  const [page, setPage] = useState(() => sectionFromHash(location.hash))
  const [visited, setVisited] = useState(() => new Set([page]))
  const [lab, setLab] = useState(false)
  function activate(next: Page) {
    setPage(next)
    setLab(false)
    setVisited(previous => previous.has(next) ? previous : new Set(previous).add(next))
  }
  function navigate(next: Page) {
    // The cinematic entry owns the empty hash; the app home must stay on #app.
    const hash = next === 'search' ? '#app' : sectionHash[next]
    if (location.hash !== hash) history.pushState(null, '', location.pathname + location.search + hash)
    activate(next)
  }
  useEffect(() => {
    const sync = () => activate(sectionFromHash(location.hash))
    window.addEventListener('popstate', sync)
    window.addEventListener('hashchange', sync)
    return () => {
      window.removeEventListener('popstate', sync)
      window.removeEventListener('hashchange', sync)
    }
  }, [])
  useEffect(() => {
    const current = document.querySelector('.masthead [aria-pressed="true"]')
    document.title = (current?.textContent ?? 'Explorar') + ' · Código B Web'
  }, [page])
  const quickSearch = useRef<PrimarySearch>(null)
  const repeat = useRef<(form: SearchFormData, term?: string) => void>(null)
  const search: PrimarySearch = shortcut => quickSearch.current?.(shortcut)
  return (
    <main className={page === 'volume' ? 'archive v-mode' : 'archive'}>
      <div className="shell">
        <button className="skip-section" type="button" onClick={() => {
          const target = document.getElementById(page === 'search' ? 'pattern' : 'panel-' + page)
          target?.focus()
        }}>Saltar al contenido</button>
        <header className="masthead">
          <div><span aria-hidden="true" className="seal">ב</span><h1><a href="#inicio" aria-label="Código B · Volver a la portada">Código B</a></h1></div>
          <nav aria-label="Secciones de Código B">
            {([['search', 'Explorar'], ['library', 'Biblioteca'], ['volume', 'Vista 3D'], ['lexicon', 'Léxico'], ['help', 'Ayuda']] as const).map(([id, label]) => (
              <button key={id} type="button" aria-pressed={page === id} aria-controls={`panel-${id}`}
                className={page === id ? 'btn-primary' : 'btn-secondary'} onClick={() => navigate(id)}>{label}</button>
            ))}
            <LocalSuggestions onViewMatrix={() => {
              const canvas = document.getElementById('primary-3d-viewer')
              if (!canvas) navigate('search')
              requestAnimationFrame(() => {
                const target = canvas ?? document.querySelector<HTMLElement>('#panel-search [role="grid"]')
                  ?? document.querySelector<HTMLElement>('.sheet-main nav')
                target?.focus({ preventScroll: true })
                target?.scrollIntoView({ block: 'center' })
              })
            }} />
            <Account repeat={form => {
              activate('search')
              if (location.hash) history.replaceState(null, '', location.pathname + location.search + '#app')
              repeat.current?.(form)
            }} />
          </nav>
        </header>
        <Consent />
        <section id="panel-search" aria-label="Buscar" hidden={page !== 'search'}>
          <aside id="new-search"><SearchForm quickSearch={quickSearch} repeat={repeat} /><StatisticsPanel /></aside>
          <div className="workspace">
            <CommunityHistory repeat={(form, term) => repeat.current?.(form, term)} />
            <SearchHistory />
            <ResultsList search={search} />
          </div>
        </section>
        <div id="panel-library" tabIndex={-1} hidden={page !== 'library'}>
          {visited.has('library') && <Suspense fallback={<p role="status">Abriendo biblioteca…</p>}><LibraryLab active={page === 'library'} /></Suspense>}
        </div>
        <div id="panel-volume" tabIndex={-1} hidden={page !== 'volume'}>
          {page === 'volume' && (lab
            ? <div className="v-lab"><button className="stack-back" onClick={() => setLab(false)}>← Volver a las matrices originales</button>
                <p>Laboratorio independiente: esta búsqueda divide el texto en planos nuevos.</p><VolumeLab /></div>
            : <MatrixStack search={search} openLab={() => setLab(true)} />)}
        </div>
        <div id="panel-lexicon" tabIndex={-1} hidden={page !== 'lexicon'}>
          {visited.has('lexicon') && <ResourceViewer kind="lexicon" />}
        </div>
        <div id="panel-help" tabIndex={-1} hidden={page !== 'help'}>
          {visited.has('help') && <ResourceViewer kind="help" />}
        </div>
        <footer>Estudio de secuencias equidistantes · Pentateuco · 304.858 letras · Reconstrucción en verificación</footer>
      </div>
    </main>
  )
}

export default App