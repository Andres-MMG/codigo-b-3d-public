import { useState } from 'react'
import type { Clip } from './Cover'
import { Icon } from './Icon'
import SceneLight from './SceneLight'
import letter from './media/carta.webp'
import watchers from './media/vigilantes.webp'
import evidence from './media/Pruebas/Consultas.json'
import positions from './media/Pruebas/Posiciones.tsv?url'
import { editions } from './entry'
import shamar from './media/shamar.mp4'
import './dossier.css'

const { episodio_anterior: trace, busquedas: queries } = evidence
const [guard] = queries
const number = (n: number) => n.toLocaleString('es-CL')
const inquiry = ['Guardar · secuencia de tres letras', 'Cobre y hierro', 'La desaparición de Enoc',
  'La pregunta de Caín', 'Deuteronomio 33:9 · forma escrita', 'Mismo fragmento · variante de lectura',
  'Los hijos de Dios', 'Guardián · grafía alternativa']
const texts = [
  ['Génesis 2:15', 'El ser humano recibe la tarea de cultivar y cuidar el jardín.', '2.15'],
  ['Génesis 3:24', 'Los querubines guardan el camino al árbol de la vida.', '3.24'],
  ['Génesis 4:9', 'Caín pregunta si acaso es el guardián de su hermano.', '4.9'],
]
const sources = [
  ['4Q201 · Manuscrito de Enoc', 'https://www.deadseascrolls.org.il/explore-the-archive/manuscript/4Q201-1?locale=en_US'],
  ['4Q201 · Texto de los fragmentos', 'https://intertextual.bible/read/4q201'],
  ...['6 · El juramento', '8 · La metalurgia', '13 · La petición de perdón', '14 · La respuesta'].map(chapter =>
    ['1 Enoc ' + chapter, 'https://en.wikisource.org/wiki/The_Book_of_Enoch_(Charles)/Chapter_' + chapter.split(' ')[0].padStart(2, '0')]),
  ['Deuteronomio 33:9 · Variantes', 'https://kcbn.org/en-literal/Deut/33/9'],
  ['Deuteronomio 33 · Texto hebreo', 'https://mechon-mamre.org/p/pt/pt0533.htm#9'],
]

function Crossing() {
  const [name, setName] = useState<'MARTE' | 'MARTA'>('MARTE')
  const crossing = trace.ALIEN.find(n => trace[name].includes(n))!
  const shared = crossing - trace.inicio
  return <section className="film-cross" id="investigacion">
    <div className="film-width film-spread">
      <div>
        <h2>Una vocal<br />de diferencia</h2>
        <p>En la primera hoja de ALIEN, la línea de MARTE atraviesa la álef de <bdi lang="he">אדם</bdi>, «ser humano». Cambia la última vocal y sigue el recorrido.</p>
        <div className="film-choice" role="group" aria-label="Comparar el cruce con ALIEN">
          {(['MARTE', 'MARTA'] as const).map(word => <button key={word} onClick={() => setName(word)}
            aria-pressed={word === name}>{word.slice(0, 4)}<b>{word.slice(4)}</b></button>)}
        </div>
        <p aria-live="polite">{name === 'MARTE' ? 'Las dos líneas comparten una sola letra.' :
          'MARTA sigue exactamente la misma línea. El sistema transcribe ambas vocales de la misma forma en esta búsqueda.'}</p>
      </div>
      <figure>
        <blockquote dir="rtl" lang="he">{trace.lectura.slice(0, shared)}<mark>{trace.lectura[shared]}</mark>{trace.lectura.slice(shared + 1)}</blockquote>
        <figcaption><a href="https://www.sefaria.org/Genesis.3.24?lang=bi" rel="noreferrer" target="_blank">{trace.referencia} <Icon name="enter" /></a> · letra {number(crossing)}</figcaption>
        {(['ALIEN', name] as const).map(word =>
          <div className="film-path" key={word}><b>{word}</b>
            {trace[word].map(p => <span key={p} className={p === crossing ? 'shared' : ''}>{number(p)}</span>)}
          </div>)}
        <small>Posiciones desde 1 · Celda {trace.celda} desde 0 · ALIEN en latino, saltos 1 a 25, ambos sentidos. Estas letras no son una traducción del pasaje.</small>
      </figure>
    </div>
  </section>
}

function Results() {
  const [variants, setVariants] = useState(false)
  const finals = evidence.coincidencias_con_mem_final
  return <>
    <details>
      <summary>Las ocho consultas hebreas</summary>
      <p>{evidence.modo}. Las cifras corresponden a secuencias completas en esta copia del texto, no a la frecuencia de cada concepto.</p>
      <table><thead><tr><th>Búsqueda</th><th>Secuencia</th><th>Total</th></tr></thead>
        <tbody>{queries.map((q, i) => <tr key={q.entrada}>
          <td>{inquiry[i]}</td><td lang="he" dir="rtl">{q.entrada}</td><td>{q.coincidencias}</td>
        </tr>)}</tbody>
      </table>
      <p>El fragmento escrito con <bdi lang="he">בנו</bdi> empieza en 303.209. Al añadir la yod de <bdi lang="he">בניו</bdi> ya no aparece esa cadena exacta. La identificación del pasaje es un cotejo externo.</p>
    </details>
    <details>
      <summary>Explorar las {guard.coincidencias} posiciones</summary>
      <p>{guard.literal_sin_normalizar} coincidencias literales y {finals.length} adicionales al tratar la mem final ם como מ. La cuarta, en 15.391, cruza dos palabras. No todas significan «guardar».</p>
      <label><input type="checkbox" checked={variants} onChange={e => setVariants(e.target.checked)} /> Solo las siete con mem final</label>
      <ol className="film-positions" aria-label="Posiciones de las coincidencias">
        {(variants ? finals : guard.posiciones).map(n => <li key={n}>{finals.includes(n) ?
          <mark title="Mem final">{number(n)} *</mark> : number(n)}</li>)}
      </ol>
    </details>
  </>
}

const stills = Object.values(import.meta.glob<string>('./media/Pruebas/*.png', { eager: true, import: 'default' }))
const labels = ['El jardín', 'El camino', 'El hermano', 'Control de normalización', 'La descendencia', 'Leví',
  'El hierro', 'Enoc', 'Caín', 'Lo escrito', 'Lo leído', 'Hijos de Dios', 'La vocal', 'Hijos de Dios · referencia']

function Captures() {
  const [index, setIndex] = useState(0)
  const [open, setOpen] = useState(false)
  return <details onToggle={e => setOpen(e.currentTarget.open)}>
    <summary>{stills.length} capturas del buscador</summary>
    {open && <figure className="film-captures">
      <figcaption>
        <select aria-label="Elegir captura" value={index} onChange={e => setIndex(Number(e.target.value))}>
          {labels.map((label, i) => <option key={label} value={i}>{i + 1} · {label}</option>)}
        </select>
        <a href={stills[index]} target="_blank" rel="noreferrer">Ampliar <Icon name="enter" /></a>
      </figcaption>
      <img src={stills[index]} alt={'Captura del buscador: ' + labels[index]} loading="lazy" />
    </figure>}
  </details>
}

function Origin() {
  return <section id="origen" className="film-spread film-width film-origin">
    <div>
      <h2>Cómo nació<br />Código B 3D</h2>
      <p>En marzo de 2020, <strong>Nacho Rojo</strong>, de Verdad Oculta, publicó un video en el que buscaba COVID19 con un programa de Windows llamado Código B. En el texto hebreo del Pentateuco aparecieron dos matrices. Al verlas me pregunté: ¿podría encontrar las mismas letras por mi cuenta?</p>
      <p>Seis años después volví al programa original. Quería repetir la búsqueda en el navegador y ver las hojas juntas. Así nació la vista 3D. Al separar las hojas pude distinguir dos cosas que en una captura se confunden: estar cerca y compartir una letra.</p>
      <p>Luego probé ALIEN y MARTE. En la letra 4.155 se cruzaron. Cambié MARTE por MARTA y la diagonal siguió ahí. Esa vocal me dio el nombre de la protagonista.</p>
    </div>
    <div>
      <h3>Los videos de Nacho Rojo</h3>
      <a className="film-file" href="https://www.youtube.com/watch?v=hmOXbWIXh0M" target="_blank" rel="noreferrer">
        <span>Impactante descubrimiento en el código secreto de la Biblia<small>Verdad Oculta · 26 de marzo de 2020</small></span><Icon name="enter" />
      </a>
      <a className="film-file" href="https://www.youtube.com/watch?v=KldqSNRjyhM" target="_blank" rel="noreferrer">
        <span>El «Código B» no te lo vas a creer<small>Verdad Oculta · 27 de marzo de 2020</small></span><Icon name="enter" />
      </a>
      <aside>
        <small>Próximamente en YouTube</small>
        <h3>El Código B, seis años después</h3>
        <p>En mi video repito las búsquedas de Nacho y pruebo las mismas tres palabras con BITCOIN y PANDEMIA. ¿Cuántos cruces quedan cuando cambia la palabra principal?</p>
      </aside>
    </div>
  </section>
}

type Props = { show: (clip: Clip) => void; light: boolean; toggleLight: () => void }

export default function Dossier({ show, light, toggleLight }: Props) {
  const motion = <button className="film-motion" aria-pressed={light} onClick={toggleLight}>
    <span aria-hidden="true">{light ? 'Ⅱ' : '▶'}</span>{light ? 'Pausar movimiento' : 'Animar imágenes'}
  </button>
  return <>
    <section id="historia" className="film-story film-width film-spread">
      <figure className="film-letter">
        <SceneLight scene={2} art={letter} play={light} alt="Ilustración de un sobre dirigido a Marta" />
        {motion}
      </figure>
      <div>
        <h2>Un mensaje<br />para el pasado</h2>
        <p>En un futuro sin agua potable, Marta puede enviar un único archivo a sus antepasados. Elige los planos de una bomba de agua. Para construirla, tendrán que aprender a fundir hierro.</p>
        <blockquote>«¿Y si lo primero que fabrican es una espada?»</blockquote>
        <p>Su hermano hace la pregunta justo antes de que ella pulse el botón.</p>
        <details>
          <summary>Leer la última carta · desenlace</summary>
          <p>Marta, la bomba funciona. Ya tenemos agua.</p><p>Con el hierro que sobró hicieron una espada.</p>
          <p>Por favor, envíanos una instrucción más. ¿Cómo le devuelvo la vida a mi hermano?</p>
        </details>
        <small>La historia de Marta y el viaje en el tiempo son ficción. La investigación que inspiró el guion se puede comprobar a continuación.</small>
      </div>
    </section>
    <Crossing />
    <section className="film-findings film-width">
      <h2>¿Quién guarda a quién?</h2>
      <p>En el mismo versículo, <strong>{guard.posiciones[1] - trace.interseccion} letras después</strong> del cruce, aparece <bdi lang="he">שמר</bdi>. Estas tres consonantes, asociadas a «guardar», dibujan un hilo entre los primeros capítulos del Génesis.</p>
      <ol className="film-verses">
        {texts.map(([text, line, ref], i) => <li key={text}>
          <span>{number(guard.posiciones[i])}</span>
          <div><a href={'https://www.sefaria.org/Genesis.' + ref + '?lang=bi'} target="_blank" rel="noreferrer">{text} <Icon name="enter" /></a>
          <p>{line}</p></div>
        </li>)}
      </ol>
      <button className="film-link" onClick={() => show({ url: shamar, title: 'La búsqueda de שמר · Registro de pantalla' })}>
        <Icon name="play" /> Ver la búsqueda · 00:47
      </button>
      <Results />
      <Captures />
      <small>Corpus de {number(evidence.letras)} letras. Las referencias bíblicas sirven para leer el contexto. Las coincidencias no demuestran predicciones ni mensajes intencionales.</small>
    </section>
    <section className="film-watchers" data-motion={light}>
      <SceneLight scene={1} art={watchers} play={light} alt="Interpretación artística de los Vigilantes sobre la montaña" />
      {motion}
      <div className="film-width"><div>
        <h2>El juramento de<br />los Vigilantes</h2>
        <p>En el relato de 1 Enoc, doscientos Vigilantes hacen un juramento. Al enseñar a fabricar armas, dejan un conocimiento que ya no pueden retirar. Piden a Enoc que escriba por ellos.</p>
        <p>De esa petición nace la carta de Marta. El Libro de los Vigilantes es una fuente literaria externa al Pentateuco que analiza Código B.</p>
        <details><summary>Manuscritos y fuentes</summary>
          {sources.map(([title, url]) => <a key={url} href={url} target="_blank" rel="noreferrer">{title} <Icon name="enter" /></a>)}
        </details>
      </div></div>
    </section>
    <Origin />
    <section className="film-width film-spread film-files" id="archivo">
      <div>
        <h2>Archivo<br />de investigación</h2>
        <p>El dossier original sigue la pista de ALIEN y MARTE. El segundo guion incorpora a Marta, los Vigilantes y la prueba de las tres consonantes.</p>
        <div className="film-files-actions"><a href="#app" className="film-button">Entrar a la app <Icon name="next" /></a>
          <a href="#els-3d" className="film-link">Vista 3D <Icon name="enter" /></a></div>
      </div>
      <div>
        {[
          ['dossier', editions.dossier, '11 escenas, cuaderno de pruebas y fuentes'],
          ['vigilantes', editions.vigilantes, 'Segunda versión con notas de rodaje'],
          ['locucion', editions.locucion, 'El relato sin indicaciones de montaje'],
        ].map(([id, title, info]) => <a className="film-file" key={id} href={'#archivo/' + id}>
          <span>{title}<small>{info}</small></span><Icon name="next" />
        </a>)}
        <a className="film-file" href={positions} download="Posiciones.tsv">
          <span>Registro de 207 posiciones<small>Descargar tabla · TSV</small></span><Icon name="download" />
        </a>
        <button className="film-file" onClick={() => show({ url: shamar, title: 'La búsqueda de שמר · Registro de pantalla' })}>
          <span>Ver la prueba de búsqueda<small>Grabación de pantalla · 00:47</small></span><Icon name="play" />
        </button>
      </div>
    </section>
    <footer className="film-width film-footer">
      <span>Código B · MyL AI</span>
      <a href="#inicio">Volver al inicio <Icon name="next" /></a>
    </footer>
  </>
}
