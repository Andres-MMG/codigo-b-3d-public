import { strictCoreSize, type MirrorMask } from './geometryControls.ts'
import { connect, strict, type Cloud, type Edge, type Settings } from './geometryLab.ts'
import { commonShapes, detectShapes, type Shape } from './geometryShapes.ts'

export const controlRuns = 999
export interface Progress { done: number; reached: number; squaresReached: number }
export interface Observation { masks: MirrorMask[]; observed: number; squares: number }
export type GeometryUpdate = Observation | Progress

// A strict unit square needs a unit mirror edge at exactly the same site on two
// consecutive sheets. All four edges then exist in the unlabelled unit grid too.
export function unitSquares(masks: MirrorMask[]) {
  let previous = new Set<string>(), count = 0
  for (const { cells, letters } of masks) {
    const current = new Set<string>()
    for (let i = 0; i < cells.length; i += 2) {
      const a = Math.min(cells[i], cells[i+1]), b = Math.max(cells[i], cells[i+1])
      if (b - a !== 41 && !(b - a === 1 && a % 41 < 40)) continue
      const key = a + ':' + b + ':' + letters[i]
      current.add(key)
      if (previous.has(key)) count++
    }
    previous = current
  }
  return count
}

export function sampleControls(sample: (run: number) => MirrorMask[], observed: number, squares: number,
  report: (p: Progress) => void) {
  let reached = 0, squaresReached = 0
  for (let done = 1; done <= controlRuns; done++) {
    const masks = sample(done)
    if (strictCoreSize(masks) >= observed) reached++
    if (unitSquares(masks) >= squares) squaresReached++
    if (done % 25 === 0 || done === controlRuns) report({ done, reached, squaresReached })
  }
}

export const presets: { name: string; options: Settings }[] = [
  { name: 'Estricta', options: strict },
  { name: 'Hojas vecinas', options: { ...strict, rule: 'near' } },
  { name: '26 vecinos', options: { ...strict, rule: 'neighbours' } },
  { name: 'Ejes libres', options: { ...strict, rule: 'axes', match: 'all', mirrors: false } },
  { name: 'Distancia 1', options: { ...strict, rule: 'radius', match: 'all', mirrors: false, radius: 1 } },
]

export function analyse(cloud: Cloud, options: Settings) {
  const graph = connect(cloud, options)
  const figures = detectShapes(cloud.points, graph.edges)
  return { ...graph, shapes: figures.shapes, incomplete: graph.truncated || figures.truncated }
}

// Test the edges directly, even if the much denser alternative graph hit its cycle budget.
export function surviving(reference: Shape[], edges: Edge[]) {
  const key = (i: number, j: number) => Math.min(i, j) + ':' + Math.max(i, j)
  const links = new Set(edges.map(([i,j]) => key(i,j)))
  const present = reference.filter(({ vertices }) => vertices.every((v, i) =>
    links.has(key(v, vertices[(i + 1) % vertices.length]))))
  return commonShapes(reference, present)
}

export function study(cloud: Cloud) {
  const graphs = presets.map(({ name, options }) => ({ name, options, ...analyse(cloud, options) }))
  return graphs.map(graph => ({ ...graph, shared: surviving(graphs[0].shapes, graph.edges) }))
}

