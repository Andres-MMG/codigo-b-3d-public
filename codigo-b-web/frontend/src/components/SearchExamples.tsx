import { historicalExamples, videoExample, videoTerms, type PrimarySearch } from '../lib/searchExamples'
import './searchExamples.css'
import HebrewDate from './HebrewDate'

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
    <p>Elige un caso para buscar en ambos sentidos. El ejemplo del video usa el intervalo completo.</p>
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
