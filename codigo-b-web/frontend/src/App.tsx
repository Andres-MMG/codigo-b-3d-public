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
import { useRef, useState } from 'react'
import type { PrimarySearch } from './lib/searchExamples'

type Page = 'search' | 'volume' | 'lexicon' | 'help'

function App() {
  const [page, setPage] = useState<Page>(() => location.hash === '#els-3d' ? 'volume' : 'search')
  const [lab, setLab] = useState(false)
  const quickSearch = useRef<PrimarySearch>(null)
  const repeat = useRef<(form: SearchFormData, term?: string) => void>(null)
  const search: PrimarySearch = shortcut => quickSearch.current?.(shortcut)
  return (
    <main className={page === 'volume' ? 'archive v-mode' : 'archive'}>
      <div className="shell">
        <header className="masthead">
          <div><span aria-hidden="true" className="seal">ב</span><h1><a href="#inicio" aria-label="Código B · Volver a la portada">Código B</a></h1></div>
          <nav aria-label="Secciones de Código B">
            {([['search', 'Explorar'], ['volume', 'Vista 3D'], ['lexicon', 'Léxico'], ['help', 'Ayuda']] as const).map(([id, label]) => (
              <button key={id} type="button" aria-pressed={page === id} aria-controls={`panel-${id}`}
                className={page === id ? 'btn-primary' : 'btn-secondary'} onClick={() => {
                  if (id === 'volume') setLab(false)
                  setPage(id)
                  if (id === 'volume' || location.hash === '#els-3d')
                    history.replaceState(null, '', location.pathname + location.search + (id === 'volume' ? '#els-3d' : '#app'))
                }}>{label}</button>
            ))}
            <LocalSuggestions />
            <Account repeat={form => {
              setPage('search')
              history.replaceState(null, '', location.pathname + location.search + '#app')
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
        <div id="panel-volume" hidden={page !== 'volume'}>
          {page === 'volume' && (lab
            ? <div className="v-lab"><button className="stack-back" onClick={() => setLab(false)}>← Volver a las matrices originales</button>
                <p>Laboratorio independiente: esta búsqueda divide el texto en planos nuevos.</p><VolumeLab /></div>
            : <MatrixStack search={search} openLab={() => setLab(true)} />)}
        </div>
        <div id="panel-lexicon" hidden={page !== 'lexicon'}><ResourceViewer kind="lexicon" /></div>
        <div id="panel-help" hidden={page !== 'help'}><ResourceViewer kind="help" /></div>
        <footer>Estudio de secuencias equidistantes · Pentateuco · 304.858 letras · Reconstrucción en verificación</footer>
      </div>
    </main>
  )
}

export default App
