import { useEffect, useMemo, useRef, useState } from 'react'
import type { StackFinding, StackLayer, StackTerm } from '../lib/matrixStack'
import { mirrorCloud, nativeSheets, routeCloud, strict, type Cloud, type Settings } from '../lib/geometryLab'
import { analyse, controlRuns, study, surviving, type GeometryUpdate, type Observation, type Progress } from '../lib/geometryStudy'
import { GeometryScene } from './GeometryScene'
import './geometryLab.css'

type Input = { layers: StackLayer[]; primary: string; terms: StackTerm[]; marks: Map<StackFinding, number> }

function PlayPoints({ tones }: { tones: number[] }) {
  const active = useRef<AudioContext | null>(null)
  const [error, setError] = useState(false)
  function stop() {
    const context = active.current
    active.current = null
    if (context && context.state !== 'closed') void context.close().catch(() => undefined)
  }
  useEffect(() => stop, [])
  async function play() {
    stop()
    setError(false)
    let context: AudioContext | undefined
    try {
      context = new AudioContext()
      active.current = context
      await context.resume()
      if (active.current !== context) return
      const playing = context, start = playing.currentTime + .02
      tones.forEach((hz, i) => {
        const wave = playing.createOscillator(), gain = playing.createGain()
        const at = start + i * .21
        wave.frequency.value = hz
        gain.gain.setValueAtTime(.0001, at)
        gain.gain.exponentialRampToValueAtTime(.1, at + .02)
        gain.gain.exponentialRampToValueAtTime(.0001, at + .19)
        wave.connect(gain).connect(playing.destination)
        if (i === tones.length - 1) wave.onended = () => { if (active.current === playing) stop() }
        wave.start(at)
        wave.stop(at + .2)
      })
    } catch {
      if (!context || active.current === context) { stop(); setError(true) }
    }
  }
  return <><button type="button" onClick={play}>{tones.length > 1 ? '▷ Oír figura' : '▷ Oír punto'}</button>
    {error && <span role="alert">Audio no disponible.</span>}</>
}

function Network({ cloud, routes }: { cloud: Cloud; routes: boolean }) {
  const [options, setOptions] = useState<Settings>(routes ? { ...strict, mirrors:false, minimum:0 } : strict)
  const [fold, setFold] = useState(false)
  const [voxels, setVoxels] = useState(false)
  const [picked, pick] = useState<number>()
  const [shape, showShape] = useState(-1)
  const comparison = useMemo(() => study(cloud), [cloud])
  const graph = useMemo(() => comparison.find(item => item.options === options) ?? analyse(cloud, options),
    [comparison, cloud, options])
  const base = comparison[0]
  const { live, edges, shapes, neighbours } = graph
  const common = surviving(base.shapes, edges)
  const across = comparison.reduce((shared, row) => surviving(shared, row.edges), base.shapes)
  const focus = shapes[shape]?.vertices ?? []
  const index = picked !== undefined && live.includes(picked) ? picked : live[0]
  const point = cloud.points[index]
  const tones = (focus.length ? focus : point ? [index] : []).map(i => cloud.points[i].hz)
  function shapeName(kind: string, vertices: number[]) {
    if (kind !== 'Rectángulo') return kind
    const sides = vertices.slice(0, 2).map((v, i) => {
      const a = cloud.points[v], b = cloud.points[vertices[i+1]]
      return Math.hypot(a.x-b.x, a.y-b.y, a.z-b.z)
    })
    return (sides[0] === sides[1] ? 'Cuadrado ' : 'Rectángulo ') +
      sides.map(n => +n.toFixed(2)).join(' × ')
  }
  function configure(next: Settings) {
    setOptions(next)
    showShape(-1)
    pick(undefined)
  }
  function select(i: number) { showShape(-1); pick(i) }
  const change = (patch: Partial<Settings>) => configure({ ...options, ...patch })

  return <>
    <div className="geo-grid">
      <div>
        <div className="geo-count">
          <b>{live.length} de {cloud.points.length} puntos</b>
          <span>{edges.length} enlaces · {shapes.length} figuras{graph.incomplete && ' (parcial)'}</span>
          <span>{common.length} en común con la estricta</span>
        </div>
        <GeometryScene {...{ live, edges, neighbours, select, focus, fold, voxels }} points={cloud.points} selected={index}
          openPath={shapes[shape]?.kind === 'Espiral'} />
        <p>Arrastre para girar · Toque un punto para identificarlo · Use los controles de teclado de la red para girar, acercar y recorrer puntos · <span className="geo-pink">Rosa: 2 o más vecinos físicos</span>.</p>
        {point && <div className="geo-inspect" role="status">
          <button type="button" aria-label="Punto anterior" onClick={() => select(live[(live.indexOf(index)+live.length-1)%live.length])}>‹</button>
          <bdi>{point.letter}</bdi>
          <button type="button" aria-label="Punto siguiente" onClick={() => select(live[(live.indexOf(index)+1)%live.length])}>›</button>
          <div><strong>Hoja {point.z+1} · F{point.y} C{point.x} · {point.labels.join(' × ')}</strong>
            <p>Ordinal {point.ordinal} · Gematría {point.value} · Raíz {point.root} · {point.hz.toFixed(1)} Hz · Vecinos {neighbours[index]}/26</p>
          </div>
          <PlayPoints key={tones.join(':')} tones={tones} />
        </div>}
      </div>
      <div className="geo-tools">
        <label>Cómo unir puntos
          <select value={options.rule} onChange={e => change({ rule:e.target.value as Settings['rule'] })}>
            <option value="strict">Misma posición · hojas consecutivas</option>
            <option value="near">Ventana 3 × 3 · hojas consecutivas</option>
            <option value="neighbours">Buscaminas · 26 vecinos</option>
            <option value="axes">Más cercano en cada eje</option>
            <option value="radius">Constelación · distancia máxima</option>
          </select>
        </label>
        {options.rule === 'radius' && <label>Radio · {options.radius} celdas
          <input type="range" min="1" max="12" step=".5" value={options.radius}
            onChange={e => change({radius:Number(e.target.value)})} /></label>}
        <label>Vincular por
          <select value={options.match} onChange={e => change({match:e.target.value as Settings['match']})}>
            <option value="letter">Letra normalizada / gematría</option>
            <option value="root">Raíz digital del ordinal</option>
            <option value="pitch">Misma frecuencia sonora</option>
            <option value="all">Solo geometría</option>
          </select>
        </label>
        <label>Eliminar puntos sueltos
          <select value={options.minimum} onChange={e => change({ minimum:Number(e.target.value) })}>
            <option value={0}>Sin poda</option>
            <option value={1}>Al menos 1 enlace</option>
            <option value={2}>Al menos 2 enlaces · repetir</option>
            <option value={3}>Al menos 3 enlaces · repetir</option>
          </select>
        </label>
        {!routes && <label className="geo-check"><input type="checkbox" checked={options.mirrors}
          onChange={e => change({mirrors:e.target.checked})}/> Conservar enlaces de espejo</label>}
        <label>Explorar figuras
          <select value={shape} onChange={e => {
            const n = Number(e.target.value)
            showShape(n)
            pick(shapes[n]?.vertices[0])
          }}>
            <option value={-1}>Red completa · {shapes.length} figuras</option>
            {shapes.map(({kind, vertices}, i) => <option key={i} value={i}>
              {i+1}. {shapeName(kind,vertices)} · {vertices.length} puntos · H{[...new Set(vertices.map(v=>cloud.points[v].z+1))].join(', ')}
            </option>)}
          </select>
        </label>
        {focus.length > 0 && <p>{focus.map(i => {
          const p = cloud.points[i]
          return 'H' + (p.z+1) + ' ' + p.y + ':' + p.x
        }).join(' → ')}</p>}
        <div className="geo-buttons">
          <button type="button" aria-pressed={voxels} onClick={() => setVoxels(!voxels)}>Vóxeles</button>
          {!routes && <button type="button" aria-pressed={fold} onClick={() => setFold(!fold)}>Plegar espejos</button>}
          <button type="button" onClick={() => change({minimum:0})}>Sin poda</button>
        </div>
        <p>{fold ? 'El pliegue superpone pares solo en la vista. ' : ''}Fila y columna desde 0, en orientación original. El sonido asigna una nota a cada letra.</p>
      </div>
    </div>
    <div className="geo-compare">
      <h4>¿Qué figuras se mantienen?</h4>
      <p>Seleccione una regla para verla. Se comprueban los mismos lados y vértices de cada figura cerrada de la regla estricta.</p>
      <div className="geo-presets">
        {comparison.map(row => <button key={row.name} type="button" aria-pressed={row.options === options}
          onClick={() => configure(row.options)}>
          <strong>{row.name}</strong>
          <span>{row.live.length} puntos · {row.shared.length} de {base.shared.length} figuras</span>
        </button>)}
      </div>
      <p className="geo-finding">{base.shared.length
        ? 'Se mantienen en las cinco reglas: ' + across.length + ' de ' + base.shared.length + '.'
        : 'La regla estricta no produjo figuras cerradas para comparar.'}
        {across.map(({kind,vertices}, i) => <button type="button" key={i} onClick={() => {
          configure(strict); showShape(base.shapes.indexOf(across[i])); pick(vertices[0])
        }}>{shapeName(kind,vertices)} · H{[...new Set(vertices.map(v=>cloud.points[v].z+1))].join(', ')}</button>)}
      </p>
      <p>Las tres primeras reglas amplían la misma conexión. Ejes libres y Distancia 1 no exigen letras iguales ni pares de espejo, pero usan los mismos puntos. No son ensayos independientes.</p>
      {(graph.incomplete || base.incomplete) && <p role="status">Recuento parcial: límite de 1.800 puntos de palabras, 20.000 enlaces, 256 ciclos o 150.000 pasos.</p>}
      <p>Se buscan ciclos de 3 a 12 vértices. Círculos y espirales son aproximaciones; las espirales abiertas no cuentan como figuras cerradas.</p>
    </div>
  </>
}

export default function GeometryLab({ layers, primary, terms, marks }: Input) {
  const [observed, setObserved] = useState<Observation>()
  const [progress, setProgress] = useState<Progress>()
  const [attempt, retry] = useState(0)
  const [notice, setNotice] = useState('')
  const [routes, setRoutes] = useState(false)
  const [omit, setOmit] = useState(false)
  const cancel = useRef<() => void>(() => {})
  const cloud = useMemo(() => observed && mirrorCloud(observed.masks), [observed])
  const words = useMemo(() => routeCloud(layers, primary, terms, [...marks.keys()], omit), [layers, primary, terms, marks, omit])
  useEffect(() => {
    let worker: Worker | undefined, timer: number | undefined, stopped = false
    function stop(message?: string) {
      if (stopped) return
      stopped = true
      window.clearTimeout(timer)
      worker?.terminate()
      if (message) setNotice(message)
    }
    cancel.current = () => stop('Controles cancelados.')
    try {
      worker = new Worker(new URL('../lib/geometry.worker.ts', import.meta.url), { type:'module' })
      worker.onmessage = ({ data }: MessageEvent<GeometryUpdate>) => {
        if (stopped) return
        if ('masks' in data) setObserved(data)
        else {
          setProgress(data)
          if (data.done === controlRuns) stop()
        }
      }
      worker.onerror = () => stop('No se pudo completar el análisis local.')
      timer = window.setTimeout(() => stop('Tiempo de cálculo agotado.'), 120000)
      worker.postMessage(nativeSheets(layers))
    } catch { stop('No se pudo iniciar el cálculo en este navegador.') }
    return () => stop()
  }, [layers, attempt])

  return <section id="geometry-lab" className="geo-lab no-print" aria-label="Laboratorio de reconstrucción geométrica">
    <header>
      <div><h3>Reconstrucción geométrica</h3>
        <p><bdi>{primary}</bdi> · {layers.length} hojas en orden de búsqueda · Cálculo local</p></div>
      <div className="geo-buttons">
        <button type="button" aria-pressed={!routes} onClick={() => setRoutes(false)}>Espejos</button>
        <button type="button" aria-pressed={routes} onClick={() => setRoutes(true)}>Palabras</button>
        {routes && <label className="geo-check"><input type="checkbox" checked={omit}
          onChange={e => setOmit(e.target.checked)} /> Quitar centro</label>}
      </div>
    </header>
    <p>{routes ? 'Puntos de la búsqueda principal y las palabras marcadas: ' + [primary, ...terms.filter(t=>t.paths.length).map(t=>t.term), ...[...marks.keys()].map(m=>m.word)].join(' · ')
      : 'Se toman los mejores pares de cada hoja, sin la palabra principal. Las palabras marcadas no intervienen en los espejos.'}</p>
    {routes ? <Network key={'words'+omit} cloud={words} routes />
      : cloud ? <Network cloud={cloud} routes={false} /> : !notice && <p>Buscando reflejos…</p>}
    <div className="geo-controls">
      <h4>Control de la regla estricta · Espejos</h4>
      {notice ? <><p role="status">{notice}</p>
        <button type="button" onClick={() => { setProgress(undefined); setNotice(''); retry(n => n+1) }}>Recalcular controles</button></>
        : progress?.done === controlRuns && observed ? <div role="status">
          {observed.observed ? <p><strong>{progress.reached} de {progress.done}</strong> mezclas conservaron {observed.observed} puntos o más.</p>
            : <p>Sin puntos tras la poda. Con un umbral de cero las {progress.done} mezclas lo igualan o superan por definición.</p>}
          {observed.squares > 0 && <p><strong>{progress.squaresReached} de {progress.done}</strong> mezclas igualaron o superaron la cantidad de cuadrados unitarios entre hojas ({observed.squares}).</p>}
        </div> : <div className="geo-buttons">
          <progress aria-label="Controles completados" max={controlRuns} value={progress?.done ?? 0} />
          <span>{progress?.done ?? 0} / {controlRuns} mezclas</span>
          <button type="button" onClick={() => cancel.current()}>Cancelar controles</button>
        </div>}
      <p>Se mezclan las letras de cada hoja salvo la principal y se vuelven a elegir los espejos. Se unen los pares y las letras iguales en idéntica posición de hojas consecutivas. Se eliminan los puntos con menos de dos enlaces hasta que la red se estabiliza.</p>
      <p>Los rectángulos dependen de cómo conectamos los puntos. No constituyen todavía evidencia de una imagen oculta.</p>
    </div>
  </section>
}
