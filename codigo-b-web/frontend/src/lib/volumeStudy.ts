type Shape = { width: number; height: number; layers: number }
type Trace = { term: number; positions: number[] }
export type Selection = 'auto' | 'none' | 'all' | number

export function locate(position: number, { width, height }: Shape) {
  const row = Math.floor((position - 1) / width)
  return { x: (position - 1) % width, y: row % height, z: Math.floor(row / height) }
}

export function nearby(a: Trace, b: Trace, shape: Shape) {
  const common = a.positions.filter(position => b.positions.includes(position))
  if (common.length) return { common, distance: 0 }
  const other = b.positions.map(position => locate(position, shape))
  let squared = Infinity
  for (const position of a.positions) {
    const { x, y, z } = locate(position, shape)
    for (const point of other) {
      const d = (point.x - x) ** 2 + (point.y - y) ** 2 + (point.z - z) ** 2
      squared = Math.min(squared, d)
    }
  }
  return { common, distance: Math.sqrt(squared) }
}

export function summarize(paths: Trace[], shape: Shape, radius: number) {
  const pairs = []
  for (const [a, trace] of paths.entries()) {
    for (let b = a + 1; b < paths.length; b++) {
      if (trace.term === paths[b].term) continue
      const relation = nearby(trace, paths[b], shape)
      if (relation.distance <= radius) pairs.push({ a, b, ...relation })
    }
  }
  return pairs.sort((a, b) => a.distance - b.distance)
}

// Prefer a compact scene for tied intersections; keep every partner selectable.
export function chooseScene(paths: Trace[], shape: Shape, index: number, partner: Selection) {
  const main = paths[index]
  if (!main) return []
  if (partner === 'none') return [index]
  if (typeof partner === 'number') return [index, partner]
  const candidates = paths.flatMap((path, i) => {
    if (path.term === main.term) return []
    const { distance } = nearby(main, path, shape)
    const span = Math.abs(path.positions[0] - path.positions.at(-1)!)
    return [{ i, distance, span, term: path.term }]
  }).sort((a, b) => a.distance - b.distance || a.span - b.span)
  const seen = new Set<number>()
  const chosen = [index]
  for (const item of candidates) {
    if (seen.has(item.term) || (partner === 'all' && item.distance > 0)) continue
    seen.add(item.term)
    chosen.push(item.i)
    if (partner === 'auto') break
  }
  return chosen
}

function centered(values: number[], size: number, total: number) {
  const center = (Math.min(...values) + Math.max(...values)) / 2
  return Math.max(0, Math.min(total - size, Math.floor(center - (size - 1) / 2)))
}

const CROP_SIZE = 13

function cropForSheet(points: Array<ReturnType<typeof locate>>, shape: Shape) {
  const pending = [...points]
  const windows: Array<{ x: number; y: number }> = []
  while (pending.length) {
    const first = pending.shift()!
    const group = [first]
    let minX = first.x, maxX = first.x, minY = first.y, maxY = first.y
    for (let i = pending.length - 1; i >= 0; i--) {
      const { x, y } = pending[i]
      if (Math.max(maxX, x) - Math.min(minX, x) >= CROP_SIZE ||
          Math.max(maxY, y) - Math.min(minY, y) >= CROP_SIZE) continue
      minX = Math.min(minX, x)
      maxX = Math.max(maxX, x)
      minY = Math.min(minY, y)
      maxY = Math.max(maxY, y)
      group.push(...pending.splice(i, 1))
    }
    windows.push({
      x: centered(group.map(p => p.x), CROP_SIZE, shape.width),
      y: centered(group.map(p => p.y), CROP_SIZE, shape.height),
    })
  }
  return windows
}

export function layerWindows(paths: Trace[], shape: Shape, count: number) {
  const points = paths.flatMap(trace => trace.positions.map(p => locate(p, shape)))
  if (!points.length) return []
  const size = Math.max(0, Math.min(Math.floor(count), shape.layers))
  const bySheet = new Map<number, Array<ReturnType<typeof locate>>>()
  points.forEach(point => bySheet.set(point.z, [...(bySheet.get(point.z) ?? []), point]))
  const anchored = [...bySheet.entries()].flatMap(([z, sheet]) =>
    cropForSheet(sheet, shape).map(window => ({ ...window, z })))

  // Add contextual sheets only after every selected cell has a crop on its own Z plane.
  if (anchored.length >= size) return anchored.sort((a, b) => a.z - b.z || a.x - b.x || a.y - b.y)
  const x = centered(points.map(p => p.x), CROP_SIZE, shape.width)
  const y = centered(points.map(p => p.y), CROP_SIZE, shape.height)
  const levels = points.map(p => p.z)
  const span = Math.max(...levels) - Math.min(...levels)
  const start = span >= size ? Math.min(...levels) : centered(levels, size, shape.layers)
  const occupied = new Set(anchored.map(layer => layer.z))
  const contextual = Array.from({ length: size }, (_, i) => ({
    x, y, z: start + (span >= size && size > 1 ? Math.round(span * i / (size - 1)) : i),
  })).filter(layer => !occupied.has(layer.z)).slice(0, size - anchored.length)
  return [...anchored, ...contextual].sort((a, b) => a.z - b.z || a.x - b.x || a.y - b.y)
}
