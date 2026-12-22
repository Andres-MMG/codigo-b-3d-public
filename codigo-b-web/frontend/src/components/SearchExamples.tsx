import { useState } from 'react'
import { historicalExamples, researchExamples, videoExample, videoTerms, type PrimarySearch } from '../lib/searchExamples'
import './searchExamples.css'
import HebrewDate from './HebrewDate'

const topics = [...new Set(researchExamples.map(example => example.category))]

function ResearchShelf({ search }: { search: PrimarySearch }) {
  const [topic, setTopic] = useState(topics[0])
  return <section className="research-shelf" aria-label="Cuaderno de investigación">
    <div className="research-topics" role="group" aria-label="Temas de investigación">
      {topics.map(name => <button key={name} type="button" aria-pressed={topic === name}
        onClick={() => setTopic(name)}>{name}</button>)}
    </div>
    <div className="research-grid">
      {researchExamples.filter(item => item.category === topic).map(item =>
        <button type="button" key={item.pattern + item.association.term} onClick={() => search(item)}>
          <span><strong><bdi>{item.pattern}</bdi> × <bdi>{item.association.term}</bdi></strong>
            <span>Hoja {item.sheet} →</span></span>
          <span>{item.note}</span>
          <small>Salto {item.maxSkip === 1 ? '1' : '1–' + item.maxSkip.toLocaleString('es-CL')}
            {' · '}Presencia: {item.presence}/{item.sheets} hojas
            {' · '}{item.crossings.length ? 'Cruce: ' + item.crossings.join(', ') : 'Sin cruce'}</small>
        </button>)}
    </div>
    <details>
      <summary>Cómo leer las {researchExamples.length} comparaciones</summary>
      <p>Al abrir una pareja se vuelve a buscar y se marcan las coincidencias. «Presencia» cuenta las hojas
        con ambas secuencias. «Cruce» indica en qué hojas comparten una celda. Los números del cuaderno son
        los de la prueba original, no resultados precargados.</p>
      <p>Las palabras latinas son transcripciones, no traducciones. MARTE y MARTA dan las mismas letras.
        De 60 patrones distintos al reordenar MARTE, 22 cruzaron ALIEN. Un cruce no demuestra una predicción.</p>
    </details>
  </section>
}

export default function SearchExamples({ search, volume = false }: { search: PrimarySearch; volume?: boolean }) {
  return <section className="search-examples" aria-label="Búsquedas de ejemplo">
    <div className="example-intro">
      <div>
        <span className="eyebrow">Explorar el Pentateuco</span>
        <h2>Búsquedas de ejemplo</h2>
      </div>
      <div className="example-quick">
        <HebrewDate />
        <button type="button" onClick={() => search('BITCOIN')}><strong>BITCOIN</strong> · Latino</button>
        <button type="button" onClick={() => search('בראשית')}><bdi lang="he" dir="rtl">בראשית</bdi> · Hebreo</button>
      </div>
    </div>
    <ResearchShelf search={search} />
    <h3>Casos históricos y video</h3>
    <div className="example-columns" aria-hidden="true">
      <span>Búsqueda</span><span>Salto</span><span>Palabra asociada</span>
    </div>
    <button className="example-row" type="button" onClick={() => search(videoExample)}>
      <span className="example-name"><strong>{videoExample.pattern}</strong><span>Video · Latino · 1–10.000</span></span>
      <span className="example-skip"><span>Salto </span>5058<br />5173</span>
      <span className="example-term"><strong>{videoTerms.length} referencias</strong><span>CRIMEN, 5780, EEUU y más</span></span>
      <span className="example-arrow" aria-hidden="true">→</span>
    </button>
    {historicalExamples.map(example => {
      const { title, pattern, skip, association } = example
      return <button className="example-row" type="button" key={pattern} onClick={() => search(example)}>
        <span className="example-name">
          <strong>{title}</strong>
          <bdi lang="he" dir="rtl">{pattern}</bdi>
        </span>
        <span className="example-skip"><span>Salto </span>{skip}</span>
        <span className="example-term">
          {association
            ? <>
                <span className="example-label">Palabra asociada: </span>
                <bdi lang="he" dir="rtl">{association.term}</bdi>
                <span>{association.meaning}</span>
              </>
            : <span>Comparación: presidente</span>}
        </span>
        <span className="example-arrow" aria-hidden="true">→</span>
      </button>
    })}
    <p>Las coincidencias del ejemplo se marcan en cada hoja. Para buscar otras, usa «{volume ? 'Añadir' : 'Buscar en matrices'}».</p>
    <p><a href={videoExample.url} rel="noopener noreferrer" target="_blank" className="underline">Ver el video (6:43)</a>
      {' · '}La coincidencia de letras no demuestra una predicción ni una relación entre los términos.</p>
  </section>
}
