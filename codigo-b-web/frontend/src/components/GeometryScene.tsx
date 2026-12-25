import { useEffect, useMemo, useRef, useState, type KeyboardEvent as ReactKeyboardEvent } from 'react'
import type { Edge, LabPoint } from '../lib/geometryLab'

type Pixel = { u: number; v: number; depth: number; index: number }
const initial = { yaw: -0.64, tilt: 0.42, zoom: 1 }
const width = 760, height = 424

function project(points: LabPoint[], live: number[], camera: typeof initial, fold: boolean) {
  if (!live.length) return []
  const xs = live.map(i => fold ? points[i].foldX : points[i].x)
  const ys = live.map(i => fold ? points[i].foldY : points[i].y)
  const zs = live.map(i => points[i].z)
  const centre = (v: number[]) => (Math.min(...v) + Math.max(...v)) / 2
  const cx = centre(xs), cy = centre(ys), cz = centre(zs)
  const extent = (v: number[]) => Math.max(...v) - Math.min(...v)
  const scale = 350 * camera.zoom / Math.max(3, Math.hypot(extent(xs), extent(ys), extent(zs)))
  const c = Math.cos(camera.yaw), s = Math.sin(camera.yaw), a = Math.cos(camera.tilt), b = Math.sin(camera.tilt)
  return live.map((index, k) => {
    const x = xs[k] - cx, y = ys[k] - cy, z = zs[k] - cz
    const along = z * c - x * s
    return { index, u: width / 2 + scale * (x * c + z * s), v: height / 2 + scale * (y * a - along * b),
      depth: along * a + y * b }
  }).sort((p, q) => p.depth - q.depth)
}

function voxel(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, colour: string) {
  // Three shaded faces, centred on the measured sample.
  ctx.fillStyle = colour
  const face = (corners: number[][], alpha: number) => {
    ctx.save()
    ctx.globalAlpha *= alpha
    ctx.beginPath()
    for (const [dx, dy] of corners) ctx.lineTo(x + dx * r, y + dy * r)
    ctx.closePath()
    ctx.fill()
    ctx.restore()
  }
  face([[0,-1], [1,-.5], [0,0], [-1,-.5]], 1)
  face([[-1,-.5], [0,0], [0,1], [-1,.5]], .78)
  face([[0,0], [1,-.5], [1,.5], [0,1]], .5)
}

type SceneProps = {
  points: LabPoint[]; live: number[]; edges: Edge[]; neighbours: number[]
  selected?: number; select: (index: number) => void; focus: number[]
  voxels: boolean; fold: boolean; openPath: boolean
}

export function GeometryScene({ points, live, edges, neighbours, selected, select, focus, voxels, fold, openPath }: SceneProps) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const [camera, setCamera] = useState(initial)
  const [announcement, setAnnouncement] = useState('Red lista para explorar con teclado.')
  const drag = useRef<{ x: number; y: number; camera: typeof initial } | null>(null)
  const view = useMemo(() => project(points, live, camera, fold), [points, live, camera, fold])

  useEffect(() => {
    const ctx = canvas.current?.getContext('2d')
    if (!ctx) return
    ctx.setTransform(2, 0, 0, 2, 0, 0)
    ctx.clearRect(0, 0, width, height)
    const marked = new Set(focus)
    const byId = new Map(view.map(p => [p.index, p]))
    function lines(bright: boolean) {
      if (!ctx) return
      ctx.beginPath()
      for (const [i, j] of edges) {
        const step = Math.abs(focus.indexOf(i) - focus.indexOf(j))
        const side = marked.has(i) && marked.has(j) && (step === 1 || (!openPath && step === focus.length - 1))
        if ((marked.size ? side : i === selected || j === selected) !== bright) continue
        const from = byId.get(i)!, to = byId.get(j)!
        ctx.moveTo(from.u, from.v)
        ctx.lineTo(to.u, to.v)
      }
      ctx.lineWidth = bright ? 2.6 : 1.3
      ctx.strokeStyle = bright ? '#ffd579' : marked.size ? '#568ca848' : '#51cbddb0'
      ctx.stroke()
    }
    lines(false)
    lines(true)
    for (const { index, u, v } of view) {
      const active = index === selected
      const r = live.length > 240 ? 4 : live.length > 50 ? 6 : 9
      const colour = active ? '#fff9ce' : marked.has(index) ? '#ffbe42' : neighbours[index] > 1 ? '#ff94c1' : '#56e8e8'
      ctx.globalAlpha = marked.size && !marked.has(index) && !active ? .33 : 1
      if (voxels) voxel(ctx, u, v, r * 1.35, colour)
      else {
        ctx.beginPath()
        ctx.fillStyle = colour
        ctx.arc(u, v, r, 0, 2 * Math.PI)
        ctx.fill()
      }
      if (active) {
        ctx.strokeStyle = '#ffbf47'
        ctx.lineWidth = 1.7
        ctx.beginPath()
        ctx.arc(u, v, r + 6, 0, 2 * Math.PI)
        ctx.stroke()
      }
      if (active || live.length <= 24) {
        ctx.font = 'bold 17px sans-serif'
        ctx.fillStyle = '#ffffff'
        ctx.fillText(points[index].letter, u + r + 6, v - 7)
      }
    }
    ctx.globalAlpha = 1
  }, [view, points, live, edges, focus, selected, neighbours, voxels, openPath])

  function closest(x: number, y: number, rect: DOMRect): Pixel | undefined {
    let nearest: Pixel | undefined, distance = 17
    for (const p of view) {
      const d = Math.hypot(p.u * rect.width / width + rect.left - x, p.v * rect.height / height + rect.top - y)
      if (d <= distance) { nearest = p; distance = d }
    }
    return nearest
  }

  function selectPoint(index: number) {
    select(index)
    const point = points[index]
    setAnnouncement(`Punto ${point.letter}, hoja ${point.z + 1}, fila ${point.y}, columna ${point.x}.`)
  }

  function movePoint(direction: number) {
    if (!live.length) return
    const current = selected === undefined ? 0 : Math.max(0, live.indexOf(selected))
    selectPoint(live[(current + direction + live.length) % live.length])
  }

  function keyboard(event: ReactKeyboardEvent<HTMLDivElement>) {
    let next: typeof initial | undefined
    if (event.key === 'ArrowLeft') next = { ...camera, yaw: camera.yaw - 0.12 }
    if (event.key === 'ArrowRight') next = { ...camera, yaw: camera.yaw + 0.12 }
    if (event.key === 'ArrowUp') next = { ...camera, tilt: camera.tilt - 0.12 }
    if (event.key === 'ArrowDown') next = { ...camera, tilt: camera.tilt + 0.12 }
    if (event.key === 'PageUp') next = { ...camera, zoom: Math.min(3, camera.zoom * 1.1) }
    if (event.key === 'PageDown') next = { ...camera, zoom: Math.max(.5, camera.zoom * .9) }
    if (event.key === 'Home') next = initial
    if (event.key === '[') { event.preventDefault(); movePoint(-1); return }
    if (event.key === ']') { event.preventDefault(); movePoint(1); return }
    if (!next) return
    event.preventDefault()
    setCamera(next)
    setAnnouncement(`Vista actualizada. Giro ${Math.round(next.yaw * 180 / Math.PI)} grados, inclinación ${Math.round(next.tilt * 180 / Math.PI)} grados, zoom ${Math.round(next.zoom * 100)} %.`)
  }

  return <div className="geo-scene">
    <canvas ref={canvas} width={2 * width} height={2 * height} role="img" tabIndex={-1}
      aria-label={'Red tridimensional de ' + live.length + ' puntos y ' + edges.length + ' enlaces'}
      onPointerDown={event => {
        event.currentTarget.setPointerCapture(event.pointerId)
        drag.current = { x:event.clientX, y:event.clientY, camera }
      }}
      onPointerMove={event => {
        const start = drag.current
        if (!start) return
        setCamera({ yaw: start.camera.yaw + (event.clientX - start.x) / 100,
          tilt: start.camera.tilt + (event.clientY - start.y) / 100, zoom: start.camera.zoom })
      }}
      onPointerCancel={() => { drag.current = null }}
      onPointerUp={event => {
        const start = drag.current
        drag.current = null
        if (!start || Math.hypot(event.clientX - start.x, event.clientY - start.y) > 4) return
        const pixel = closest(event.clientX, event.clientY, event.currentTarget.getBoundingClientRect())
        if (pixel) selectPoint(pixel.index)
      }}/>
    {!live.length && <p className="geo-empty">Sin puntos con esta regla. Pruebe «Sin poda» para ver la muestra inicial.</p>}
    <div className="geo-keyboard" tabIndex={0} role="group" aria-label="Controles de teclado de la red tridimensional"
      style={{ padding: '8px 10px', overflowWrap: 'anywhere' }}
      aria-describedby="geo-keyboard-help" onKeyDown={keyboard}>
      <span id="geo-keyboard-help">Teclado: flechas giran, Av Pág/Re Pág cambian zoom, [ y ] recorren puntos, Inicio centra.</span>
    </div>
    <p className="geo-announce" role="status">{announcement}</p>
    <div className="geo-camera">
      <button type="button" onClick={() => setCamera({ ...initial, yaw:0, tilt:0 })}>Frente</button>
      <button type="button" onClick={() => setCamera({ ...initial, yaw:Math.PI / 2, tilt:0 })}>Perfil</button>
      <button type="button" onClick={() => setCamera({ ...initial, yaw:0, tilt:Math.PI / 2 })}>Planta</button>
      <button type="button" onClick={() => setCamera(initial)}>Centrar</button>
      <button type="button" disabled={!live.length} onClick={() => movePoint(-1)}>Punto anterior</button>
      <button type="button" disabled={!live.length} onClick={() => movePoint(1)}>Punto siguiente</button>
      <input aria-label="Zoom de la red" type="range" step=".1" min=".5" max="3" value={camera.zoom}
        onChange={event => setCamera({ ...camera, zoom:Number(event.target.value) })} />
    </div>
  </div>
}
