import { originalRow, type StackFinding, type StackLayer, type StackTerm } from './matrixStack.ts'
import type { GeometrySheet, MirrorMask } from './geometryControls.ts'
import { normalizePatternLetter } from './sheetPatterns.ts'
import { makeWordScore } from './sheetMusic.ts'

const alphabet = 'אבגדהוזחטיכלמנסעפצקרשת'
const values = [1,2,3,4,5,6,7,8,9,10,20,30,40,50,60,70,80,90,100,200,300,400]
const routeLimit = 1800
export const edgeLimit = 20000
export type Edge = [number, number]

export function numberLetter(raw: string) {
  const letter = normalizePatternLetter(raw)
  const ordinal = alphabet.indexOf(letter) + 1
  const value = values[ordinal - 1] ?? 0
  const hz = makeWordScore(letter)[0]?.hz ?? 0
  return { ordinal, value, root: ordinal ? 1 + (ordinal - 1) % 9 : 0, hz }
}

function point(x: number, y: number, z: number, letter: string, label: string) {
  return { x, y, z, letter, ...numberLetter(letter), labels: [label], foldX: x, foldY: y }
}

export type LabPoint = ReturnType<typeof point>
export interface Cloud { points: LabPoint[]; pairs: Edge[]; truncated: boolean }

export function nativeSheets(layers: StackLayer[]): GeometrySheet[] {
  return layers.map(layer => ({
    rows: layer.flipped ? [...layer.rows].reverse() : layer.rows,
    primary: layer.highlightPrimaryCells.map(cell => {
      const [row, column] = cell.split(':')
      return originalRow(layer, Number(row)) + ':' + column
    }),
  }))
}

export function mirrorCloud(masks: MirrorMask[]): Cloud {
  const points: LabPoint[] = [], pairs: Edge[] = []
  masks.forEach(({ letters, cells, axis, left, top, width, height }, z) => {
    cells.forEach((cell, index) => {
      const p = point(cell % 41, Math.floor(cell / 41), z, letters[index], 'Espejo ' + axis)
      if (axis === 'vertical') p.foldX = Math.min(p.x, 2 * left + width - 1 - p.x)
      else p.foldY = Math.min(p.y, 2 * top + height - 1 - p.y)
      if (index % 2) pairs.push([points.length - 1, points.length])
      points.push(p)
    })
  })
  return { points, pairs, truncated: false }
}

// Stack overlays and manually marked findings are both in display coordinates.
export function routeCloud(layers: StackLayer[], primary: string, terms: StackTerm[], marks: StackFinding[], omitCentre: boolean): Cloud {
  const seen = new Map<string, LabPoint>()
  let truncated = false
  function put(z: number, row: number, x: number, label: string) {
    const layer = layers[z]
    const letter = layer?.rows[row]?.[x]
    if (!letter || !alphabet.includes(normalizePatternLetter(letter))) return
    const y = originalRow(layer, row)
    if (omitCentre && y === Math.floor(layer.rows.length / 2) && x === Math.floor(layer.rows[row].length / 2)) return
    const key = [z, y, x].join(':')
    const old = seen.get(key)
    if (old) {
      if (!old.labels.includes(label)) old.labels.push(label)
    } else if (seen.size < routeLimit) seen.set(key, point(x, y, z, letter, label))
    else truncated = true
  }
  function path(z: number, cells: string[], term: string) {
    for (const cell of cells) {
      const [y, x] = cell.split(':').map(Number)
      put(z, y, x, term)
    }
  }
  layers.forEach((layer, z) => path(z, layer.highlightPrimaryCells, primary))
  for (const term of terms) for (const entry of term.paths) path(entry.sheet, entry.cells, term.term)
  for (const mark of marks) for (const [z, y, x] of mark.cells) put(z, y, x, mark.word)
  return { points: [...seen.values()], pairs: [], truncated }
}

export interface Settings {
  rule: 'strict' | 'near' | 'neighbours' | 'radius' | 'axes'
  match: 'letter' | 'root' | 'pitch' | 'all'
  mirrors: boolean
  minimum: number
  radius: number
}
export const strict: Settings = { rule: 'strict', match: 'letter', mirrors: true, minimum: 2, radius: 2 }

// No inferred mirror or letter constraint: only the immediate successor on a Cartesian ray.
function axisLinks(points: LabPoint[], link: (a: number, b: number) => void) {
  for (const [u, v, w] of [['x','y','z'], ['y','z','x'], ['z','x','y']] as const) {
    const order = points.map((_, i) => i).sort((a,b) =>
      points[a][u] - points[b][u] || points[a][v] - points[b][v] || points[a][w] - points[b][w])
    for (let k = 1; k < order.length; k++) {
      const a = order[k - 1], b = order[k]
      if (points[a][u] === points[b][u] && points[a][v] === points[b][v]) link(a, b)
    }
  }
}

function peel(links: Set<number>[], minimum: number) {
  const queue: number[] = [], degree = links.map(link => link.size)
  degree.forEach((n, i) => { if (n < minimum) queue.push(i) })
  for (const i of queue) {
    for (const j of links[i]) if (--degree[j] === minimum - 1) queue.push(j)
  }
  return degree.flatMap((n, i) => n >= minimum ? [i] : [])
}

export function connect({ points, pairs, truncated }: Cloud, options: Settings) {
  const { rule, match, mirrors, radius, minimum } = options
  const neighbours = points.map(() => 0)
  const links = points.map(() => new Set<number>())
  let count = 0
  function link(i: number, j: number) {
    if (links[i].has(j)) return
    if (count >= edgeLimit) { truncated = true; return }
    links[i].add(j)
    links[j].add(i)
    count++
  }
  if (mirrors) for (const [i, j] of pairs) link(i, j)
  const key = match === 'root' ? 'root' : match === 'pitch' ? 'hz' : 'ordinal'
  function consider(i: number, j: number) {
    if (match === 'all' || points[i][key] === points[j][key]) link(i, j)
  }
  if (rule === 'axes') axisLinks(points, consider)
  // Only bounded point sets (not a scan over the text); counts always use physical neighbours.
  for (let i = 0; i < points.length; i++) {
    const a = points[i]
    for (let j = 0; j < i; j++) {
      const b = points[j]
      const dx = a.x - b.x, dy = a.y - b.y, dz = Math.abs(a.z - b.z)
      const near = dz <= 1 && Math.abs(dx) <= 1 && Math.abs(dy) <= 1
      if (near) { neighbours[i]++; neighbours[j]++ }
      if ((rule === 'strict' && dz === 1 && !dx && !dy) ||
          (rule === 'near' && dz === 1 && near) ||
          (rule === 'neighbours' && near) ||
          (rule === 'radius' && dx*dx + dy*dy + dz*dz <= radius*radius)) consider(j, i)
    }
  }
  const live = peel(links, minimum)
  const keep = new Set(live)
  const edges: Edge[] = []
  for (const i of live) for (const j of links[i]) if (j > i && keep.has(j)) edges.push([i, j])
  return { live, edges, neighbours, truncated }
}
