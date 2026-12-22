import { lazy, useEffect, useRef, useState } from 'react'
import { editionFor } from './entry'
import opening from './media/apertura.mp4'
import subtitles from './media/apertura.vtt?url'
import pulse from './media/pulso.mp3'
import portal from './media/portal.webp'
import watchers from './media/vigilantes.webp'
import letter from './media/carta.webp'
import SceneLight from './SceneLight'
import { Icon } from './Icon'
import './cover.css'
import Dossier from './Dossier'

const Reader = lazy(() => import('./Reader'))

const scenes = [
  { name: 'El umbral', art: portal, line: '¿Y si los Vigilantes fuéramos nosotros?' },
  { name: 'El juramento', art: watchers, line: 'Doscientos Vigilantes. Un solo juramento.' },
  { name: 'La carta', art: letter, line: 'Una vocal cambió el destinatario de la carta.' },
]

function Brand() {
  return <a className="film-brand" href="#inicio" aria-label="Código B · Inicio">
    <svg width="46" height="52" viewBox="0 0 48 54" aria-hidden="true" fill="none" stroke="currentColor">
      <path d="M24 1 46 27 24 53 2 27Z M24 7 41 27 24 47 7 27Z" />
      <path d="M13 14h22v26H13Z" opacity=".55" transform="rotate(45 24 27)" />
      <path fill="currentColor" stroke="none" d="m17 19 2 2h8q4 0 4 4v7l2 1v2H16l1-4h10v-5q0-1-2-1h-6q-3 0-2-6Z" />
    </svg>
    Código B
  </a>
}

function Navigation() {
  const [menu, setMenu] = useState(false)
  const toggle = useRef<HTMLButtonElement>(null)
  return <header className="film-header" onKeyDown={e => {
    if (menu && e.key === 'Escape') { setMenu(false); toggle.current?.focus() }
  }} onBlur={e => { if (!e.currentTarget.contains(e.relatedTarget)) setMenu(false) }}>
    <Brand />
    <a className="film-enter" href="#app">Entrar a la app <Icon name="enter" /></a>
    <button className="film-toggle" aria-controls="film-nav" aria-expanded={menu}
      ref={toggle} aria-label={menu ? 'Cerrar menú' : 'Abrir menú'} onClick={() => setMenu(!menu)}>
      <Icon name={menu ? 'close' : 'menu'} />
    </button>
    <nav id="film-nav" aria-label="La letra 4.155" data-visible={menu} onClick={() => setMenu(false)}>
      <a href="#historia">La historia</a><a href="#investigacion">Investigación</a>
      <a href="#origen">El origen</a><a href="#archivo">Archivo</a>
    </nav>
  </header>
}

export type Clip = { url: string; title: string; captions?: string }
const intro: Clip = { title: 'La letra 4.155 · Apertura', url: opening, captions: subtitles }

function Screening({ clip, dismiss }: { clip: Clip; dismiss: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null)
  const [failed, setFailed] = useState(false)
  useEffect(() => {
    const player = dialog.current!
    player.showModal()
    return () => player.close()
  }, [])
  return <dialog className="film-screen" ref={dialog} aria-label={clip.title}
    onCancel={dismiss} onClick={e => { if (e.target === e.currentTarget) dismiss() }}>
    <section>
      <div>{clip.title}<button aria-label="Cerrar video" onClick={dismiss}><Icon name="close" /></button></div>
      {failed ? <p>No se pudo reproducir el video. <a href={clip.url} download>Descargar video</a></p>
        : <video controls autoPlay playsInline src={clip.url} onError={() => setFailed(true)}>
          {clip.captions && <track kind="subtitles" srcLang="es" label="Guion en español" src={clip.captions} default />}
        </video>}
    </section>
  </dialog>
}

export default function Cover() {
  const [edition, setEdition] = useState(() => editionFor(location.hash))
  useEffect(() => {
    const navigate = () => setEdition(editionFor(location.hash))
    window.addEventListener('hashchange', navigate)
    return () => window.removeEventListener('hashchange', navigate)
  }, [])
  return edition ? <Reader key={edition} edition={edition} /> : <Home />
}

function Home() {
  const [frame, setFrame] = useState(0)
  const [clip, setClip] = useState<Clip | null>(null)
  const [playing, setPlaying] = useState(false)
  const [light, setLight] = useState(() => !matchMedia('(prefers-reduced-motion: reduce)').matches)
  const [failed, setFailed] = useState(false)
  const music = useRef<HTMLAudioElement>(null)

  useEffect(() => {
    // The browser may have tried to scroll before the cover module was loaded.
    document.getElementById(location.hash.slice(1))?.scrollIntoView({ behavior: 'instant' })
  }, [])

  function show(movie: Clip) {
    music.current?.pause()
    setClip(movie)
  }

  function sound() {
    const audio = music.current!
    setFailed(false)
    if (audio.paused) void audio.play().catch(() => setFailed(true))
    else audio.pause()
  }

  return <main className="film">
    <section id="inicio" className="film-hero" aria-labelledby="film-title">
      <SceneLight key={frame} scene={frame} art={scenes[frame].art} play={light && !clip} />
      <Navigation />
      <div className="film-lead">
        <h1 id="film-title"><span>La letra</span> <strong>4.155</strong></h1>
        <div className="film-ornament" aria-hidden="true"><i /></div>
        <p>{scenes[frame].line}</p>
        <div className="film-actions">
          <button className="film-button" onClick={() => show(intro)}>
            <Icon name="play" /> Ver apertura <span>00:35</span>
          </button>
          <a className="film-link" href="#historia">La historia <Icon name="next" /></a>
        </div>
      </div>
      <div className="film-bottom">
        <audio ref={music} preload="none" src={pulse} loop onPlaying={() => setPlaying(true)} onPause={() => setPlaying(false)} />
        <div className="film-switches">
          <button className="film-sound" aria-pressed={playing} onClick={sound}>
            <span aria-hidden="true"><i /><i /><i /><i /><i /></span>
            {failed ? 'Reintentar sonido' : playing ? 'Silenciar' : 'Activar sonido'}
          </button>
          <button className="film-sound" aria-pressed={light} onClick={() => setLight(!light)}
            aria-label={light ? 'Pausar luz' : 'Animar luz'} title={light ? 'Pausar luz' : 'Animar luz'}>
            <svg width="20" height="20" stroke="currentColor" fill="none" viewBox="0 0 24 24" aria-hidden="true">
              <circle cx="12" cy="12" r="4" />
              <path d="M12 1v4m0 14v4M1 12h4m14 0h4M4 4l3 3m10 10 3 3M4 20l3-3M17 7l3-3" />
            </svg>
            <b>{light ? 'Pausar luz' : 'Animar luz'}</b>
          </button>
        </div>
        <a className="film-scroll" href="#historia" aria-label="Bajar a la historia"><Icon name="down" /></a>
        <div className="film-scenes" role="group" aria-label="Escenas de portada">
          <span aria-live="polite"><b>{scenes[frame].name}</b> 0{frame + 1} <i /> 03</span>
          <button aria-label="Escena anterior" onClick={() => setFrame((frame + scenes.length - 1) % scenes.length)}><Icon name="next" /></button>
          <button aria-label="Escena siguiente" onClick={() => setFrame((frame + 1) % scenes.length)}><Icon name="next" /></button>
        </div>
      </div>
    </section>
    <Dossier show={show} light={light && !clip} toggleLight={() => setLight(!light)} />
    {clip && <Screening clip={clip} dismiss={() => setClip(null)} />}
  </main>
}
