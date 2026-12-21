import { useEffect, useState } from 'react'
import Viewer from './VolumeViewer'
import { searchVolume, type Query, type Study } from '../lib/volumeApi'
import './volume.css'

const example: Query = {
  terms: ['BITCOIN', 'מרגלים', 'אברהם'], width: 59, height: 23, minimum: 1, maximum: 9000, vector: null, trials: 0,
}
const failure = (cause: unknown) => cause instanceof Error ? cause.message : 'No se pudo leer el volumen.'

export default function VolumeLab() {
  const [query, setQuery] = useState(example)
  const [answer, setAnswer] = useState<{ query: Query; study?: Study; error?: string }>()
  const [exact, setExact] = useState(false)
  const pending = answer?.query !== query
  useEffect(() => {
    const request = new AbortController()
    const timer = setTimeout(() => {
      searchVolume(query, request.signal).then(study => {
        if (!request.signal.aborted) setAnswer({ query, study })
      }).catch(error => {
        if (!request.signal.aborted) setAnswer({ query, error: failure(error) })
      })
    }, 0)
    return () => { clearTimeout(timer); request.abort() }
  }, [query])

  return <div className="v-lab">
    <form onSubmit={e => {
      e.preventDefault()
      const data = new FormData(e.currentTarget)
      const field = (name: string) => Number(data.get(name))
      setQuery({
        terms: String(data.get('terms')).split(/[,;]+/).map(term => term.trim()).filter(Boolean),
        width: field('width'), height: field('height'), minimum: exact ? 1 : field('minimum'),
        maximum: exact ? 9000 : field('maximum'), vector: exact ? ['dx', 'dy', 'dz'].map(field) : null,
        trials: field('trials'),
      })
    }}>
      <div className="v-query">
        <h2>ELS-3D</h2>
        <input aria-label="Términos separados por comas" name="terms" required maxLength={320} defaultValue={example.terms.join(', ')} />
        <button className="v-run" disabled={pending}>{pending ? 'Buscando…' : 'Buscar'}</button>
        <button type="reset" onClick={() => { setExact(false); setQuery({ ...example }) }}>Ejemplo</button>
      </div>
      <details>
        <summary>Geometría, dirección y control aleatorio</summary>
        <div className="v-options">
          <label>Columnas<input type="number" required min="2" max="160" name="width" defaultValue={59} /></label>
          <label>Filas<input type="number" required min="2" max="160" name="height" defaultValue={23} /></label>
          <label>Direcciones<select value={exact ? 'vector' : 'range'} onChange={e => setExact(e.target.value === 'vector')}>
            <option value="range">Ambos sentidos</option><option value="vector">Vector exacto</option>
          </select></label>
          {exact ? ['dx', 'dy', 'dz'].map((name, i) =>
            <label key={name}>{name}<input type="number" name={name} min="-76214" max="76214" required defaultValue={i === 2 ? -1 : 0} /></label>)
            : <><label>Salto mínimo<input type="number" name="minimum" min="1" max="10000" defaultValue="1" required /></label>
              <label>Salto máximo<input type="number" name="maximum" min="1" max="10000" defaultValue="9000" required /></label></>}
          <label>Mezclas<select name="trials"><option value="0">Sin control</option><option value="3">3 mezclas</option><option value="9">9 mezclas</option></select></label>
        </div>
        <p>De 1 a 4 términos separados por comas. Hebreo, transcripción latina o fechas AAAA-MM-DD (dígitos 0–9 → <bdi>אבגדהוזחטי</bdi>; código experimental, no conversión de calendario).</p>
        <p>Salto = dx + columnas × (dy + filas × dz). La búsqueda recorre todas las capas. La cámara no cambia los cruces.</p>
      </details>
    </form>
    {pending ? <div className="v-empty" role="status">Analizando {query.trials ? 'el texto y las mezclas' : 'el volumen'}…</div>
      : answer.error ? <p className="v-warning" role="alert">{answer.error}</p>
      : answer.study && <Viewer study={answer.study} />}
  </div>
}
