import { useEffect, useState } from 'react'
import { editions, type Edition } from './entry'
import { Icon } from './Icon'
import { checks, notebook } from './Evidence'
import original from './media/Guion-original.json'
import script from './media/Guion-v2.md?raw'
import portal from './media/portal.webp'
import ridge from './media/vigilantes.webp'
import letter from './media/carta.webp'
import { screenplay } from './screenplay'
import './reader.css'

const frames = import.meta.glob<string>('./media/Fotogramas/*.png', { eager: true, import: 'default' })
const shots = screenplay(script)
const works = {
  dossier: {
    title: 'La letra 4.155', art: portal,
    lead: '¿Y si los que volvieron éramos nosotros?',
    scenes: original.scenes, appendix: notebook, next: 'vigilantes',
  },
  vigilantes: {
    title: 'Los Vigilantes', art: ridge,
    lead: '¿Y si los Vigilantes fuéramos nosotros?',
    scenes: shots, appendix: checks, next: 'locucion',
  },
  locucion: {
    title: 'La última carta', art: letter,
    lead: 'La letra 4.155 · El relato de los Vigilantes',
    scenes: shots, appendix: [], next: 'dossier',
  },
} as const
const number = (index: number) => String(index + 1).padStart(2, '0')
const id = (index: number) => 'reading-' + index

function Index({ titles }: { titles: string[] }) {
  const [current, setCurrent] = useState(0)
  useEffect(() => {
    const chapters = Array.from(document.querySelectorAll<HTMLElement>('.edition-chapter'))
    function update() {
      const top = window.innerHeight * .3
      const last = window.scrollY + window.innerHeight >= document.documentElement.scrollHeight - 2
      const next = last ? chapters.length : chapters.findIndex(c => c.getBoundingClientRect().top > top)
      setCurrent(next < 0 ? chapters.length - 1 : Math.max(0, next - 1))
    }
    update()
    window.addEventListener('scroll', update, { passive: true })
    window.addEventListener('resize', update)
    return () => {
      window.removeEventListener('scroll', update)
      window.removeEventListener('resize', update)
    }
  }, [])

  function jump(index: number) {
    const chapter = document.getElementById(id(index))!
    chapter.focus({ preventScroll: true })
    chapter.scrollIntoView({ behavior: 'instant' })
  }

  return <nav className="edition-index" aria-label="Índice de lectura">
    <div>
      <a href="#archivo"><Icon name="next" /> Archivo</a>
      <span>{number(current)} / {titles.length}</span>
    </div>
    <select value={current} aria-label="Ir a la sección" onChange={e => jump(Number(e.target.value))}>
      {titles.map((title, i) => <option key={title} value={i}>{number(i)} · {title}</option>)}
    </select>
    <ol>
      {titles.map((title, i) => <li key={title}>
        <button aria-current={current === i ? 'location' : undefined} onClick={() => jump(i)}>
          <span>{number(i)}</span>{title}
        </button>
      </li>)}
    </ol>
  </nav>
}

function Frame({ scene }: { scene: typeof original.scenes[number] }) {
  const src = frames['./media/' + scene.frame]
  const [clip, edit, sound] = scene.notes
  return <>
    <figure>
      <a href={src} target="_blank" rel="noreferrer">
        <img src={src} width="1920" height="1080" loading="lazy" alt={'Matriz de la escena «' + scene.title + '»'} />
        <span>Ampliar fotograma <Icon name="enter" /></span>
      </a>
    </figure>
    <details>
      <summary>Montaje y dirección</summary>
      <small>{clip}</small><p>{edit}</p><p>{sound}</p>
    </details>
  </>
}

export default function Reader({ edition }: { edition: Edition }) {
  const { title, art, lead, scenes, appendix, next } = works[edition]
  const titles = [...scenes, ...appendix].map((item, i) => i === 0 && item.title === title ? 'Prólogo' : item.title)
  const narration = edition === 'locucion'
  useEffect(() => {
    const previous = document.title
    const heading = editions[edition] + ' · Código B'
    document.title = heading
    window.scrollTo({ top: 0, behavior: 'instant' })
    document.getElementById('edition-title')?.focus({ preventScroll: true })
    return () => {
      // The app may already own the tab title when the reader leaves the screen.
      if (document.title === heading) document.title = previous
    }
  }, [edition])

  return <main className="film edition">
    <header className="edition-mast">
      <img src={art} alt="" />
      <div className="film-width">
        <div className="edition-bar">
          <a href="#archivo"><Icon name="next" /> Volver al archivo</a>
          <a className="film-link" href="#app">Entrar a la app <Icon name="enter" /></a>
        </div>
        <small>{editions[edition]}</small>
        <h1 id="edition-title" tabIndex={-1}>{title}</h1>
        <p>{lead}</p>
      </div>
    </header>
    <div className="film-width edition-layout">
      <Index titles={titles} />
      <article aria-labelledby="edition-title">
        {edition === 'vigilantes' && <p className="edition-intro">
          Versión 2 · Guion de rodaje · 10:55 estimados. Las indicaciones en cursiva no se leen.
          El sobre, Marta y la misión del futuro son recursos de ficción. La primera escena conserva
          la locución prevista para la apertura original.
        </p>}
        {scenes.map((scene, i) => <section className="edition-chapter" key={scene.title} id={id(i)} tabIndex={-1}>
          <small>{narration ? 'Parte ' + number(i) : scene.time}{'meta' in scene && ' · ' + scene.meta}</small>
          <h2>{titles[i]}</h2>
          <div className="edition-voice">
            {scene.lines.map(({ style, text }, n) => narration && style === 'cue' ? null :
              <p className={'edition-' + style} key={n}>{text}</p>)}
          </div>
          {'frame' in scene && <Frame scene={scene} />}
        </section>)}
        {appendix.map(({ title, content }, i) => <section className="edition-chapter edition-notes"
          tabIndex={-1} key={title} id={id(i + scenes.length)}>
          <small>Archivo de investigación · {number(i)}</small>
          <h2>{title}</h2>
          {content}
        </section>)}
      </article>
    </div>
    <footer className="film-width film-footer">
      <a href="#archivo">Volver al archivo</a>
      <a href={'#archivo/' + next}>
        {editions[next]}
        <Icon name="next" />
      </a>
    </footer>
  </main>
}
