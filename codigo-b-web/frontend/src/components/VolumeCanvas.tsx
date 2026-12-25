import { useCallback, useEffect, useId, useRef, useState } from 'react'
import type { FC, PointerEvent as ReactPointerEvent } from 'react'
import {
  centerScene,
  DEFAULT_CAMERA,
  fitProjection,
  layerDimensions,
  pathColor,
  projectPoint,
  stackColor,
  toCanvasPoint,
} from '../lib/volumeProjection'
import type { Camera, VolumeLayer, VolumePoint, VolumeScene } from '../lib/volumeProjection'
import type { Lighting } from '../lib/sheetBook'
import { cameraForKey, cameraStatus } from '../lib/volumeAccess'
import './volumeAccess.css'

interface VolumeCanvasProps {
  scene: VolumeScene
  camera: Camera
  onCamera: (next: Camera) => void
  /** Arrange result matrices as equally registered, parallel sheets. */
  stack?: boolean
  /** Zero-based sheet whose border should be called out without hiding the rest. */
  activeSheet?: number
  light?: Lighting
  /** Stable target for a shortcut that brings the primary viewer into view. */
  id?: string
  /** Home restores the parent-owned camera appropriate to the current view. */
  resetCamera?: Camera
}

interface CanvasSize {
  width: number
  height: number
  dpr: number
}

const clamp = (value: number, minimum: number, maximum: number): number => Math.min(Math.max(value, minimum), maximum)

const layerCorners = (layer: VolumeLayer): Array<{ x: number; y: number; z: number }> => {
  const dimensions = layerDimensions(layer)
  return [
    { x: layer.x, y: layer.y, z: layer.z },
    { x: layer.x + dimensions.columns, y: layer.y, z: layer.z },
    { x: layer.x + dimensions.columns, y: layer.y + dimensions.rows, z: layer.z },
    { x: layer.x, y: layer.y + dimensions.rows, z: layer.z },
  ]
}

const drawPolygon = (context: CanvasRenderingContext2D, points: Array<{ x: number; y: number }>): void => {
  if (!points.length) return
  context.beginPath()
  context.moveTo(points[0].x, points[0].y)
  points.slice(1).forEach((point) => context.lineTo(point.x, point.y))
  context.closePath()
}

const drawLayer = (
  context: CanvasRenderingContext2D,
  layer: VolumeLayer,
  camera: Camera,
  project: (point: { x: number; y: number; z: number }) => { x: number; y: number },
  active = false,
): void => {
  const dimensions = layerDimensions(layer)
  if (!dimensions.columns || !dimensions.rows) return
  const corners = layerCorners(layer).map(project)
  const layerAlpha = camera.opacity * 0.96
  const edgeAlpha = 0.25 + clamp(camera.opacity, 0.05, 1) * 0.45

  drawPolygon(context, corners)
  context.fillStyle = `rgba(3, 18, 35, ${layerAlpha})`
  context.fill()
  context.strokeStyle = active ? 'rgba(255, 229, 121, 0.96)' : `rgba(101, 237, 255, ${edgeAlpha})`
  context.lineWidth = active ? 1.8 : 1
  context.shadowColor = active ? 'rgba(255, 205, 72, 0.76)' : 'rgba(64, 228, 255, 0.3)'
  context.shadowBlur = active ? 14 : 8
  context.stroke()
  context.shadowBlur = 0

  context.strokeStyle = `rgba(97, 220, 240, ${0.12 + camera.opacity * 0.24})`
  context.lineWidth = 0.7
  for (let column = 1; column < dimensions.columns; column += 1) {
    const top = project({ x: layer.x + column, y: layer.y, z: layer.z })
    const bottom = project({ x: layer.x + column, y: layer.y + dimensions.rows, z: layer.z })
    context.beginPath()
    context.moveTo(top.x, top.y)
    context.lineTo(bottom.x, bottom.y)
    context.stroke()
  }
  for (let row = 1; row < dimensions.rows; row += 1) {
    const left = project({ x: layer.x, y: layer.y + row, z: layer.z })
    const right = project({ x: layer.x + dimensions.columns, y: layer.y + row, z: layer.z })
    context.beginPath()
    context.moveTo(left.x, left.y)
    context.lineTo(right.x, right.y)
    context.stroke()
  }

  const cellWidth = Math.abs(corners[1].x - corners[0].x) / dimensions.columns
  const cellHeight = Math.abs(corners[3].y - corners[0].y) / dimensions.rows
  if (cellWidth < 3 || cellHeight < 4) return
  const fontSize = clamp(Math.min(cellHeight * 0.68, cellWidth * 1.2), 5, 32)
  context.font = `500 ${fontSize}px "Noto Sans Hebrew", "Times New Roman", serif`
  context.textAlign = 'center'
  context.textBaseline = 'middle'
  context.fillStyle = `rgba(205, 241, 255, ${0.52 + camera.opacity * 0.38})`
  layer.rows.forEach((row, rowIndex) => {
    Array.from(row).forEach((letter, columnIndex) => {
      if (letter === ' ') return
      const center = project({ x: layer.x + columnIndex + 0.5, y: layer.y + rowIndex + 0.5, z: layer.z })
      context.fillText(letter, center.x, center.y)
    })
  })
}

const drawPathCell = (
  context: CanvasRenderingContext2D,
  point: VolumePoint,
  project: (point: { x: number; y: number; z: number }) => { x: number; y: number },
  color: string,
  strength: number,
  shared: boolean,
  stack: boolean,
): void => {
  const corners = [
    project(point),
    project({ ...point, x: point.x + 1 }),
    project({ ...point, x: point.x + 1, y: point.y + 1 }),
    project({ ...point, y: point.y + 1 }),
  ]
  drawPolygon(context, corners)
  context.globalAlpha = strength
  context.fillStyle = shared ? '#ecffff' : '#09192b'
  context.fill()
  context.strokeStyle = shared ? '#e8fbff' : color
  context.lineWidth = shared ? 2.2 : 1.4 + strength * 0.8
  context.shadowColor = shared ? '#f4ffff' : color
  context.shadowBlur = shared ? 18 : 7 + strength * 18
  context.stroke()
  const center = project({ ...point, x: point.x + 0.5, y: point.y + 0.5 })
  const size = clamp(Math.abs(corners[0].y - corners[3].y) * 0.8, stack ? 9 : 13, 36)
  context.textAlign = 'center'
  context.textBaseline = 'middle'
  context.font = `bold ${size}px Georgia, serif`
  context.fillStyle = shared ? '#021935' : color
  context.fillText(point.letter, center.x, center.y)
  context.shadowBlur = 0
  context.globalAlpha = 1
}

const drawSharedIndicator = (
  context: CanvasRenderingContext2D,
  point: VolumePoint,
  project: (point: { x: number; y: number; z: number }) => { x: number; y: number },
): void => {
  const center = project({ ...point, x: point.x + 0.5, y: point.y + 0.5 })
  const edge = project({ ...point, x: point.x + 1, y: point.y + 0.5 })
  const radius = clamp(Math.abs(edge.x - center.x) * 0.3, 3, 9)
  context.beginPath()
  context.arc(center.x, center.y, radius, 0, Math.PI * 2)
  context.strokeStyle = '#f5ffff'
  context.lineWidth = 1.8
  context.shadowColor = '#b9f7ff'
  context.shadowBlur = 12
  context.stroke()
  context.shadowBlur = 0
}

const isStraightPath = (points: VolumePoint[]): boolean => {
  if (points.length < 2) return false
  const [first, second] = points
  const vector = { x: second.x - first.x, y: second.y - first.y, z: second.z - first.z }
  return points.slice(2).every((point, index) => {
    const previous = points[index + 1]
    return point.x - previous.x === vector.x && point.y - previous.y === vector.y && point.z - previous.z === vector.z
  })
}

// Highlight only the cells in the selected layer, not the line between consecutive rows.
function drawLighting(
  context: CanvasRenderingContext2D,
  layer: VolumeLayer,
  project: (point: { x: number; y: number; z: number }) => { x: number; y: number },
  light: Lighting,
  paths: VolumeScene['paths'],
) {
  const marked = new Set(paths.flatMap(path => path.points.filter(p => p.z === light.sheet).map(p => p.y + ':' + p.x)))
  context.save()
  for (const key of new Set([...light.verse, ...light.pattern])) {
    const [row, column] = key.split(':').map(Number)
    const at = (dx: number, dy: number) => project({ x: layer.x + column + dx, y: layer.y + row + dy, z: layer.z })
    const corners = [at(0, 0), at(1, 0), at(1, 1), at(0, 1)]
    drawPolygon(context, corners)
    const pattern = light.pattern.has(key)
    const color = pattern ? '#ff94cb' : '#70eeff'
    if (!marked.has(key)) {
      context.fillStyle = pattern ? '#711e4b' : '#07546e'
      context.fill()
      const center = at(0.5, 0.5)
      const size = clamp(Math.abs(corners[0].y - corners[3].y) * 0.8, 9, 36)
      context.textBaseline = 'middle'
      context.textAlign = 'center'
      context.font = 'bold ' + size + 'px Georgia, serif'
      context.fillStyle = '#ffffff'
      context.fillText(layer.rows[row][column], center.x, center.y)
    }
    context.strokeStyle = color
    context.lineWidth = 1.4
    context.stroke()
    if (light.verse.has(key) && (pattern || marked.has(key))) {
      const left = at(0.12, 0.88)
      const right = at(0.88, 0.88)
      context.beginPath()
      context.moveTo(left.x, left.y)
      context.lineTo(right.x, right.y)
      context.lineWidth = 2.5
      context.strokeStyle = '#70eeff'
      context.stroke()
    }
  }
  context.restore()
}

const VolumeCanvas: FC<VolumeCanvasProps> = ({ scene, camera, onCamera, stack = false, activeSheet, light, id, resetCamera = DEFAULT_CAMERA }) => {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const dragRef = useRef<{ pointerId: number; x: number; y: number } | null>(null)
  const accessId = useId()
  const helpId = `${accessId}-help`
  const statusId = `${accessId}-status`
  const [announcement, setAnnouncement] = useState(() => cameraStatus(camera))

  const paint = useCallback((size: CanvasSize) => {
    const canvas = canvasRef.current
    if (!canvas || size.width <= 0 || size.height <= 0) return
    const context = canvas.getContext('2d')
    if (!context) return
    // Stack framing belongs to the submitted matrices, not paths discovered later.
    // z stays literal: selected single sheets can retain their original depth.
    const framing = stack ? { ...scene, paths: [] } : scene
    const centered = centerScene(framing, camera)
    const shift = stack && scene.layers.length && centered.scene.layers.length
      ? {
          x: centered.scene.layers[0].x - scene.layers[0].x,
          y: centered.scene.layers[0].y - scene.layers[0].y,
          z: centered.scene.layers[0].z - scene.layers[0].z,
        }
      : { x: 0, y: 0, z: 0 }
    const local = stack
      ? { ...centered.scene, paths: scene.paths.map(path => ({ ...path, points: path.points.map(point => ({
        ...point, x: point.x + shift.x, y: point.y + shift.y, z: point.z + shift.z,
      })) })) }
      : centered.scene
    const focal = centered.focal
    const fit = fitProjection(stack ? centered.scene : local, camera, size.width, size.height, focal)
    const project = (point: { x: number; y: number; z: number }) => toCanvasPoint(projectPoint(point, camera, focal), fit)

    context.setTransform(size.dpr, 0, 0, size.dpr, 0, 0)
    context.clearRect(0, 0, size.width, size.height)
    const backdrop = context.createRadialGradient(size.width * 0.38, size.height * 0.66, 0, size.width * 0.5, size.height * 0.5, Math.max(size.width, size.height))
    backdrop.addColorStop(0, '#0d2b4a')
    backdrop.addColorStop(0.48, '#071b30')
    backdrop.addColorStop(1, '#020b19')
    context.fillStyle = backdrop
    context.fillRect(0, 0, size.width, size.height)

    const layered = local.layers.map((layer, index) => ({ layer, index })).sort((left, right) => {
      const leftCenter = projectPoint({ x: left.layer.x, y: left.layer.y, z: left.layer.z }, camera).depth
      const rightCenter = projectPoint({ x: right.layer.x, y: right.layer.y, z: right.layer.z }, camera).depth
      return rightCenter - leftCenter
    })
    layered.forEach(({ layer, index }) => drawLayer(context, layer, camera, project, stack && scene.layers[index].z === activeSheet))

    const sharedPositions = new Set(scene.shared)
    const paths = stack
      ? [...local.paths].sort((left, right) => Number(left.term === 0) - Number(right.term === 0))
      : local.paths
    paths.forEach((path, index) => {
      const focused = scene.focus === path.term
      const strength = scene.focus === undefined || focused || (stack && path.term === 0) ? 1 : !stack && index === 0 ? 0.72 : 0.2
      const color = stack ? stackColor(path.term) : pathColor(path.term)
      const points = path.points.map(p => project({ x: p.x + 0.5, y: p.y + 0.5, z: p.z }))
      if (stack ? isStraightPath(path.points) : points.length > 1) {
        context.beginPath()
        context.moveTo(points[0].x, points[0].y)
        points.slice(1).forEach((point) => context.lineTo(point.x, point.y))
        context.strokeStyle = color
        context.globalAlpha = strength
        context.lineWidth = focused ? 3.6 : 1.6 + strength
        context.shadowColor = color
        context.shadowBlur = focused ? 28 : 8 + strength * 10
        context.stroke()
        context.shadowBlur = 0
        context.globalAlpha = 1
      }
      path.points.forEach(point => {
        const shared = sharedPositions.has(point.position)
        drawPathCell(context, point, project, color, strength, !stack && shared, stack)
        if (stack && shared) drawSharedIndicator(context, point, project)
      })
    })
    if (light && (light.verse.size || light.pattern.size)) {
      const index = scene.layers.findIndex(layer => layer.z === light.sheet)
      if (index >= 0) drawLighting(context, local.layers[index], project, light, scene.paths)
    }
  }, [activeSheet, camera, scene, stack, light])

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return undefined
    const resize = (): void => {
      const width = canvas.clientWidth
      const height = canvas.clientHeight
      if (!width || !height) return
      const dpr = Math.min(window.devicePixelRatio || 1, 2)
      canvas.width = Math.round(width * dpr)
      canvas.height = Math.round(height * dpr)
      paint({ width, height, dpr })
    }
    let previousWidth = 0
    let previousHeight = 0
    const observer = new ResizeObserver(() => {
      if (canvas.clientWidth !== previousWidth || canvas.clientHeight !== previousHeight) {
        previousWidth = canvas.clientWidth
        previousHeight = canvas.clientHeight
        resize()
      }
    })
    resize()
    previousWidth = canvas.clientWidth
    previousHeight = canvas.clientHeight
    observer.observe(canvas)
    return () => observer.disconnect()
  }, [paint])

  const beginDrag = (event: ReactPointerEvent<HTMLCanvasElement>): void => {
    event.currentTarget.setPointerCapture(event.pointerId)
    dragRef.current = { pointerId: event.pointerId, x: event.clientX, y: event.clientY }
  }

  const moveDrag = (event: ReactPointerEvent<HTMLCanvasElement>): void => {
    const drag = dragRef.current
    if (!drag || drag.pointerId !== event.pointerId) return
    const deltaX = event.clientX - drag.x
    const deltaY = event.clientY - drag.y
    dragRef.current = { ...drag, x: event.clientX, y: event.clientY }
    onCamera({ ...camera, yaw: camera.yaw + deltaX * 0.008, pitch: clamp(camera.pitch + deltaY * 0.008, -1.35, 1.35) })
  }

  const endDrag = (event: ReactPointerEvent<HTMLCanvasElement>): void => {
    if (dragRef.current?.pointerId === event.pointerId) dragRef.current = null
  }

  useEffect(() => {
    const canvas = canvasRef.current
    const zoom = (event: WheelEvent) => {
      event.preventDefault()
      const multiplier = event.deltaY > 0 ? 0.9 : 1.1
      onCamera({ ...camera, zoom: clamp(camera.zoom * multiplier, 0.35, 3) })
    }
    canvas?.addEventListener('wheel', zoom, { passive: false })
    return () => canvas?.removeEventListener('wheel', zoom)
  }, [camera, onCamera])

  return <>
    <canvas
      ref={canvasRef}
      id={id}
      data-lit-sheet={light && light.sheet + 1}
      data-verse-cells={light?.verse.size}
      data-pattern-cells={light?.pattern.size}
      role="img"
      aria-describedby={`${helpId} ${statusId}`}
      aria-label="Secuencias hebreas 3D"
      tabIndex={0}
      onPointerDown={beginDrag}
      onPointerMove={moveDrag}
      onPointerUp={endDrag}
      onPointerCancel={endDrag}
      onKeyDown={event => {
        const next = cameraForKey(camera, event.key, resetCamera)
        if (!next) return
        event.preventDefault()
        event.stopPropagation()
        onCamera(next)
        setAnnouncement(cameraStatus(next))
      }}
      style={{ display: 'block', width: '100%', height: '100%', touchAction: 'none', cursor: 'grab' }}
    />
    <p id={helpId} className="volume-access-help">Flechas giran la vista. Más y menos cambian el zoom. Inicio restablece la cámara.</p>
    <output id={statusId} className="volume-access-status" aria-live="polite">{announcement}</output>
  </>
}

export default VolumeCanvas
