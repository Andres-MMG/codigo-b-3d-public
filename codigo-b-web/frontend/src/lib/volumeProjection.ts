export interface Camera {
  yaw: number
  pitch: number
  zoom: number
  spacing: number
  opacity: number
  offset: number
  orthographic?: boolean
}

export interface VolumeLayer {
  x: number
  y: number
  z: number
  rows: string[]
}

export interface VolumePoint {
  x: number
  y: number
  z: number
  position: number
  letter: string
}

export interface VolumePath {
  term: number
  points: VolumePoint[]
}

export interface VolumeScene {
  layers: VolumeLayer[]
  paths: VolumePath[]
  shared: number[]
  focus?: number
}

export interface ProjectedPoint {
  x: number
  y: number
  depth: number
  scale: number
}

export interface ProjectionFit {
  scale: number
  translateX: number
  translateY: number
  bounds: { minX: number; maxX: number; minY: number; maxY: number; width: number; height: number }
}

export const DEFAULT_CAMERA: Camera = {
  yaw: -0.98,
  pitch: 0.31,
  zoom: 1,
  spacing: 3.6,
  opacity: 0.65,
  offset: 0,
}

// Stack views keep the original perspective while giving the eleven full matrices
// enough depth to read as separate sheets.
export const STACK_CAMERA: Camera = {
  yaw: DEFAULT_CAMERA.yaw,
  pitch: DEFAULT_CAMERA.pitch,
  zoom: 1,
  spacing: 5.2,
  opacity: 0.72,
  offset: 0,
}

export const PATH_COLORS = ['#ffbd45', '#5ee8dd', '#ff8abd', '#c9a7ff']

const toHex = (value: number): string => Math.round(value).toString(16).padStart(2, '0')

// Golden-angle hues keep later result rows distinct without changing the established first four colors.
export const pathColor = (term: number): string => {
  if (Number.isInteger(term) && term >= 0 && term < PATH_COLORS.length) return PATH_COLORS[term]
  const hue = ((Math.max(0, Math.floor(term)) * 137.508) % 360) / 60
  const chroma = 0.74 * (1 - Math.abs(2 * 0.64 - 1))
  const second = chroma * (1 - Math.abs(hue % 2 - 1))
  const [red, green, blue] = [
    [chroma, second, 0], [second, chroma, 0], [0, chroma, second],
    [0, second, chroma], [second, 0, chroma], [chroma, 0, second],
  ][Math.floor(hue) % 6]
  const match = 0.64 - chroma / 2
  return `#${toHex((red + match) * 255)}${toHex((green + match) * 255)}${toHex((blue + match) * 255)}`
}

const STACK_COLORS = ['#ffbd45', '#ff8abd', '#5ee8dd', '#74df8d']

export const stackColor = (term: number): string =>
  Number.isInteger(term) && term >= 0 && term < STACK_COLORS.length
    ? STACK_COLORS[term]
    : pathColor(term)

const FOCAL_LENGTH = 44
const MIN_DIMENSION = 0.0001

export const projectPoint = (
  point: Pick<VolumePoint, 'x' | 'y' | 'z'>,
  camera: Camera,
  focal = FOCAL_LENGTH,
): ProjectedPoint => {
  const layerDepth = point.z * camera.spacing
  const shearedX = point.x + point.z * camera.offset
  const yawCosine = Math.cos(camera.yaw)
  const yawSine = Math.sin(camera.yaw)
  const pitchCosine = Math.cos(camera.pitch)
  const pitchSine = Math.sin(camera.pitch)
  const horizontal = shearedX * yawCosine - layerDepth * yawSine
  const depthAfterYaw = shearedX * yawSine + layerDepth * yawCosine
  const vertical = point.y * pitchCosine - depthAfterYaw * pitchSine
  const depth = point.y * pitchSine + depthAfterYaw * pitchCosine
  const scale = camera.orthographic ? 1 : focal / Math.max(focal + depth, 1)

  return { x: horizontal * scale, y: vertical * scale, depth, scale }
}

export const layerDimensions = (layer: VolumeLayer): { columns: number; rows: number } => ({
  columns: layer.rows.reduce((widest, row) => Math.max(widest, Array.from(row).length), 0),
  rows: layer.rows.length,
})

const sceneCorners = (scene: VolumeScene): Array<Pick<VolumePoint, 'x' | 'y' | 'z'>> => [
  ...scene.layers.flatMap((layer) => {
    const dimensions = layerDimensions(layer)
    return [
      { x: layer.x, y: layer.y, z: layer.z },
      { x: layer.x + dimensions.columns, y: layer.y, z: layer.z },
      { x: layer.x + dimensions.columns, y: layer.y + dimensions.rows, z: layer.z },
      { x: layer.x, y: layer.y + dimensions.rows, z: layer.z },
    ]
  }),
  ...scene.paths.flatMap((path) => path.points.flatMap((point) => [
    point,
    { x: point.x + 1, y: point.y + 1, z: point.z },
  ])),
]

// Rotate around the selected volume, not the first letter of Genesis.
export function centerScene(scene: VolumeScene, camera: Camera) {
  const corners = sceneCorners(scene)
  const middle = (axis: 'x' | 'y' | 'z') => {
    const values = corners.map(point => point[axis])
    return (Math.min(...values) + Math.max(...values)) / 2
  }
  const x = middle('x'), y = middle('y'), z = middle('z')
  const shift = <T extends { x: number; y: number; z: number }>(p: T) =>
    ({ ...p, x: p.x - x, y: p.y - y, z: p.z - z })
  const radius = Math.max(...corners.map(shift).map(p =>
    Math.hypot(p.x + p.z * camera.offset, p.y, p.z * camera.spacing)))
  const local = {
    ...scene, layers: scene.layers.map(shift),
    paths: scene.paths.map(path => ({ ...path, points: path.points.map(shift) })),
  }
  return { scene: local, focal: Math.max(FOCAL_LENGTH, radius * 2.1) }
}

export const fitProjection = (
  scene: VolumeScene,
  camera: Camera,
  width: number,
  height: number,
  focal = FOCAL_LENGTH,
): ProjectionFit => {
  const points = sceneCorners(scene).map((corner) => projectPoint(corner, camera, focal))
  if (!points.length || width <= 0 || height <= 0) {
    return {
      scale: 1,
      translateX: width / 2,
      translateY: height / 2,
      bounds: { minX: 0, maxX: 0, minY: 0, maxY: 0, width: 0, height: 0 },
    }
  }

  const minX = Math.min(...points.map((point) => point.x))
  const maxX = Math.max(...points.map((point) => point.x))
  const minY = Math.min(...points.map((point) => point.y))
  const maxY = Math.max(...points.map((point) => point.y))
  const bounds = { minX, maxX, minY, maxY, width: maxX - minX, height: maxY - minY }
  const availableWidth = width * 0.9
  const availableHeight = height * 0.9
  const scale = Math.min(availableWidth / Math.max(bounds.width, MIN_DIMENSION), availableHeight / Math.max(bounds.height, MIN_DIMENSION)) * camera.zoom

  return {
    scale,
    translateX: width / 2 - ((minX + maxX) / 2) * scale,
    translateY: height / 2 - ((minY + maxY) / 2) * scale,
    bounds,
  }
}

export const toCanvasPoint = (point: ProjectedPoint, fit: ProjectionFit): { x: number; y: number } => ({
  x: point.x * fit.scale + fit.translateX,
  y: point.y * fit.scale + fit.translateY,
})
