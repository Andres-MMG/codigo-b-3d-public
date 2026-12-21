import { useEffect, useMemo, useState, type CSSProperties } from 'react'
import VolumeCanvas from './VolumeCanvas'
import { readLayers, readWords, type Study } from '../lib/volumeApi'
import { DEFAULT_CAMERA, pathColor, type Camera, type VolumeLayer } from '../lib/volumeProjection'
import { chooseScene, layerWindows, nearby, summarize, type Selection } from '../lib/volumeStudy'
import { buildRows, focusId, focusPaths, sceneFor, sheetLabels, sheetTiles, visibleRows, type Sheet } from '../lib/volumeFocus'

const number = (value: number) => value.toLocaleString('es-CL')
const formatError = (cause: unknown) => cause instanceof Error ? cause.message : 'No se pudo leer el volumen.'
const ink = (term: number) => ({ '--word': pathColor(term) } as CSSProperties)
const tileKey = ({ x, y, z }: { x: number; y: number; z: number }) => [x, y, z].join(':')
const empty: Sheet[] = []

function cameraPreset(view: string): Camera {
  if (view === 'Perspectiva') return DEFAULT_CAMERA
  return { ...DEFAULT_CAMERA, yaw: view === 'Frente' ? 0 : -Math.PI / 2, pitch: 0, offset: 0 }
}

function useSheets(study: Study, index: number) {
  const [result, setResult] = useState<{ sheets: Sheet[]; error?: string }>()
  useEffect(() => {
    const request = new AbortController()
    const timer = setTimeout(() => {
      readWords(study, study.paths[index].positions, request.signal).then(sheets => {
        if (!request.signal.aborted) setResult({ sheets })
      }).catch(error => {
        if (!request.signal.aborted) setResult({ sheets: [], error: formatError(error) })
      })
    }, 150)
    return () => { clearTimeout(timer); request.abort() }
  }, [study, index])
  return result
}

type Tiles = { key: object; rows: VolumeLayer[]; error?: string }
function useTiles(study: Study, origins: ReturnType<typeof layerWindows>) {
  const [answer, setAnswer] = useState<Tiles>()
  useEffect(() => {
    if (!origins.length) return
    const request = new AbortController()
    const timer = setTimeout(() => {
      readLayers(study, origins, request.signal).then(rows => {
        if (!request.signal.aborted) setAnswer({ key: origins, rows })
      }).catch(error => {
        if (!request.signal.aborted) setAnswer({ key: origins, rows: [], error: formatError(error) })
      })
    }, 40)
    return () => { clearTimeout(timer); request.abort() }
  }, [study, origins])
  return answer?.key === origins ? answer : undefined
}

type ViewerProps = {
  study: Study; index: number; partner: Selection; camera: Camera; planes: number
  onCamera: (next: Camera) => void; onIndex: (next: number) => void
}

function WordViewer({ study, index, partner, camera, planes, onCamera, onIndex }: ViewerProps) {
  const [sheet, setSheet] = useState<number | null>(null)
  const [pinned, setPinned] = useState<number>()
  const [hover, setHover] = useState<number>()
  const [keyboard, setKeyboard] = useState<number>()
  const { paths, terms } = study
  const primary = paths[index]
  const contribution = sheetLabels(primary, study)
  const result = useSheets(study, index)
  const sheets = result?.sheets ?? empty
  const rows = useMemo(() => buildRows(study, index, sheets), [study, index, sheets])
  const [translated, setTranslated] = useState(false)
  const shown = visibleRows(rows, sheet).filter(row => !translated || row.requested || row.gloss?.trim())
  const focus = focusId(hover ?? keyboard, pinned)
  const active = rows.find(row => row.path.term === focus)
  const initial = useMemo(() => chooseScene(paths, study, index, partner).map(i => paths[i]),
    [paths, study, index, partner])
  const origins = useMemo(() => layerWindows(initial, study, planes), [initial, study, planes])
  const base = useTiles(study, origins)
  // Fetch the ranked words' missing tiles once, never on pointer movement.
  const extra = useMemo(() => sheetTiles(study, rows.map(row => row.path), origins), [rows, origins, study])
  const reserve = useTiles(study, extra)
  const selected = focusPaths(primary, initial, rows, focus)
  const wanted = sheetTiles(study, selected, origins)
  const keys = new Set(wanted.map(tileKey))
  const more = reserve?.rows.filter(tile => keys.has(tileKey(tile))) ?? []
  const ready = wanted.length === more.length
  const display = ready ? selected : initial
  const scene = base && !base.error ? sceneFor(study, display,
    ready ? [...base.rows, ...more] : base.rows, ready ? focus : undefined) : null
  const distance = display.length === 2 ? nearby(primary, display[1], study).distance : null
  const related = display[1]
  const caption = ready && active ? active.name : related ? terms[related.term] : null
  const hint = scene?.shared.length ? 'Cruce · ' + scene.shared.map(p => '#' + number(p)).join(' · ')
    : distance !== null ? 'Sin cruce · ' + distance.toFixed(2) + ' celdas' : 'Trayectoria principal'
  const events = (term: number) => ({
    onPointerEnter: (e: React.PointerEvent) => { if (e.pointerType !== 'touch') setHover(term) },
    onPointerLeave: () => setHover(undefined),
    onFocus: (e: React.FocusEvent) => { if (e.currentTarget.matches(':focus-visible')) setKeyboard(term) },
    onBlur: () => setKeyboard(undefined),
    onClick: () => setPinned(old => old === term ? undefined : term),
  })

  return <div className="v-board" onKeyDown={e => {
    if (e.key === 'Escape') { setPinned(undefined); setHover(undefined); setKeyboard(undefined) }
  }}>
    <div className="v-stage">
      {scene ? <VolumeCanvas scene={scene} camera={camera} onCamera={onCamera} />
        : <div className="v-empty" role="status">{base?.error || 'Cargando capas…'}</div>}
      <div className="v-overlay">
        <span>{study.width} × {study.height} · {number(study.layers)} hojas</span>
        <span>Δ {primary.step} · ({primary.vector.join(', ')})</span>
      </div>
      <div className="v-overlay v-bottom">
        <span aria-live="polite">{!ready ? reserve?.error ?? 'Cargando detalle…' :
          <><bdi>{terms[primary.term]}</bdi>{caption && <> × <bdi style={{ color: pathColor(related.term) }}>{caption}</bdi></>} · {hint}</>}</span>
        <span>Arrastre para girar · Rueda para acercar</span>
      </div>
    </div>
    <aside className="v-words" aria-label="Palabras del volumen">
      <header style={ink(primary.term)}>
        <label>Trayectoria principal
          <select aria-label="Trayectoria principal" value={index} onChange={e => onIndex(+e.target.value)}>
            {paths.map((p, i) => <option key={i} value={i}>{terms[p.term]} · #{number(p.positions[0])} · Δ {p.step}</option>)}
          </select>
        </label>
        <button className="v-primary" {...events(primary.term)} aria-pressed={pinned === primary.term}>
          <bdi>{terms[primary.term]}</bdi><bdi dir="rtl">{primary.letters}</bdi>
        </button>
        <p>{contribution.length === 1 ? 'Palabra completa en una hoja' : primary.letters.length + ' letras en ' + contribution.length + ' hojas'} · en orden de lectura</p>
        <div className="v-letters" aria-label="Aporte de cada hoja">
          {contribution.map(({ z, letters }) => <button key={z} aria-pressed={sheet === z}
            title={'Hoja ' + (z + 1) + ' · ' + letters}
            onClick={() => { setSheet(sheet === z ? null : z); setPinned(undefined); setHover(undefined); setKeyboard(undefined) }}>
            <bdi>{letters}</bdi><small>{z + 1}</small>
          </button>)}
        </div>
      </header>
      <div className="v-list-title">
        <strong>{sheet === null ? 'Más relevantes' : 'Hoja ' + (sheet + 1)}</strong>
        {sheet !== null ? <button onClick={() => { setSheet(null); setPinned(undefined) }}>Todas las hojas</button>
          : <small>{shown.length} recorridos</small>}
      </div>
      <label><input type="checkbox" checked={translated} onChange={e => setTranslated(e.target.checked)} /> Ocultar sin traducción</label>
      <div className="v-results" key={String(sheet) + translated}>
        {shown.map(({ path, name, gloss, shared, levels, requested, distance }) =>
          <button key={path.term} className="v-word" style={ink(path.term)}
            data-focus={focus === path.term} aria-pressed={pinned === path.term} {...events(path.term)}>
            <i aria-hidden="true" />
            <span><bdi>{name}</bdi>
              <small>{gloss || (requested ? 'Término buscado' : 'Sin traducción')}</small>
            </span>
            <span><small>{levels.length === 1 ? 'Hoja ' + (levels[0] + 1) : levels.length + ' hojas'}</small>
              {shared.length ? 'Cruce' : distance.toFixed(1) + ' celdas'}
            </span>
          </button>)}
        {!result && <p role="status">Buscando palabras en cada hoja…</p>}
        {result?.error && <p role="alert">{result.error}</p>}
        {result && !result.error && !shown.length && <p>No hay otras palabras en esta selección.</p>}
      </div>
      <p className="v-guide">{pinned !== undefined ? 'Palabra fijada · Toque de nuevo para soltar' : 'Pase el cursor para iluminar · Toque para fijar'}</p>
    </aside>
  </div>
}

export default function Viewer({ study }: { study: Study }) {
  const [camera, setCamera] = useState(DEFAULT_CAMERA)
  const [planes, setPlanes] = useState(9)
  const [radius, setRadius] = useState(1)
  const [index, setIndex] = useState(0)
  const [partner, setPartner] = useState<Selection>('auto')
  const { paths, terms } = study
  const pairs = useMemo(() => summarize(paths, study, radius), [study, paths, radius])
  const primary = paths[index]
  const label = (i: number) => `${terms[paths[i].term]} · #${number(paths[i].positions[0])} · Δ ${paths[i].step}`
  const sliders = [
    ['spacing', 'Separación', 0.4, 7], ['opacity', 'Opacidad', 0.05, 1],
    ['zoom', 'Zoom', 0.35, 3], ['offset', 'Desplazamiento', -3, 3],
  ] as const

  return <>
    {study.partial && <p className="v-warning">Búsqueda parcial: límite de cálculo o de 1.500 trayectorias por término. Los conteos son mínimos.</p>}
    {!primary ? <div className="v-empty">No se encontraron rectas con estos parámetros. Pruebe otras dimensiones o saltos.</div> :
      <WordViewer key={index} study={study} index={index} partner={partner} camera={camera} planes={planes}
        onCamera={setCamera} onIndex={next => { setIndex(next); setPartner('auto') }} />}
    <details className="v-tools">
      <summary>Vista, comparaciones y datos · {number(study.crossings)} {study.crossings === 1 ? 'cruce' : 'cruces'} entre términos buscados</summary>
      <div className="v-legend">
        {terms.map((term, i) => <div key={term} style={{ color: pathColor(i) }}>
          <i /> <bdi>{term}</bdi> <span dir="rtl">{study.patterns[i]}</span> <strong>{number(study.counts[i])}</strong>
        </div>)}
      </div>
      {primary && <>
      <div className="v-bar">
        <div className="v-presets">{['Frente', 'Lateral', 'Perspectiva'].map(name =>
          <button key={name} onClick={() => setCamera(cameraPreset(name))} aria-pressed={camera.yaw === cameraPreset(name).yaw && camera.pitch === cameraPreset(name).pitch}>{name}</button>)}</div>
        {sliders.map(([id, title, min, max]) => <label key={id}>{title}
          <input type="range" min={min} max={max} step="0.05" value={camera[id]} onChange={e => setCamera({ ...camera, [id]: +e.target.value })} />
        </label>)}
        <label>Capas visibles · {planes}<input type="range" min="3" max="17" step="1" value={planes} onChange={e => setPlanes(+e.target.value)} /></label>
      </div>
      <div className="v-details">
        <div>
          <label>Comparar con
            <select value={partner} onChange={e => setPartner(Number.isNaN(+e.target.value) ? e.target.value as Selection : +e.target.value)}>
              <option value="auto">Cruce o trayectoria más cercana</option>
              <option value="all">Un cruce por cada término</option>
              <option value="none">Solo la principal</option>
              {paths.map((p, i) => p.term !== primary.term && <option key={i} value={i}>{label(i)}</option>)}
            </select>
          </label>
          {chooseScene(paths, study, index, partner).map(i => paths[i]).map(path => <p key={path.term}><bdi style={{ color: pathColor(path.term) }}>{terms[path.term]}</bdi> · Δ {path.step} · {path.positions.map(number).join(' → ')}</p>)}
        </div>
        <div>
          <label>Distancia máxima · {radius} celdas
            <input type="range" min="0" max="10" value={radius} onChange={e => setRadius(+e.target.value)} />
          </label>
          <p>{number(pairs.length)} {pairs.length === 1 ? 'par' : 'pares'} en la selección disponible · 0 = misma letra y posición</p>
          <div className="v-pairs">
            {pairs.slice(0, 80).map(({ a, b, common, distance }) =>
              <button key={a + ':' + b} onClick={() => { setIndex(a); setPartner(b) }}>
                <bdi>{terms[paths[a].term]}</bdi> × <bdi>{terms[paths[b].term]}</bdi>
                <strong>{common.length ? '#'+common.map(number).join(', ') : distance.toFixed(2) + ' celdas'}</strong>
              </button>)}
          </div>
          {pairs.length > 80 && <p>Se muestran los 80 pares más cercanos.</p>}
        </div>
      </div>
    </>}
    <div className="v-notes">
      <p>{study.width} × {study.height} × {number(study.layers)} · {number(study.length)} letras · {number(study.empty)} espacios vacíos al final. Ventanas de 13 × 13; si faltan planos intermedios, los puntos conservan su posición.</p>
      <p>{study.vector ? 'Vector exacto: ' + study.vector.join(', ') : `Saltos ${study.minimum}–${study.maximum}, ambos sentidos`}. {study.limited && 'Vista limitada a 120 trayectorias. El total de cruces se calcula antes de limitar la vista.'}</p>
      {study.control ? <p><strong>Control aleatorio</strong> · {study.crossings} cruces frente a {study.control.crossings.join(', ')} en {study.trials} mezclas de las mismas letras (semilla {study.control.seed}). Cola empírica corregida: {study.control.tail.toFixed(2)}. Muestra exploratoria; no demuestra significación.</p>
        : study.trials > 0 ? <p className="v-warning">Control no comparable: la búsqueda o una mezcla alcanzó un límite.</p> : null}
      <p>Se muestran hasta 12 palabras de diccionario por hoja de la principal, con un máximo de 4.000 apariciones examinadas por hoja. No se suman al control aleatorio.</p>
    </div>
    </details>
  </>
}
