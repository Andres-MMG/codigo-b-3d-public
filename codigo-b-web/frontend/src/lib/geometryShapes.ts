export interface ShapePoint {
  x: number
  y: number
  z: number
}

export interface Shape {
  kind: string
  vertices: number[]
}

type Vector = ShapePoint

const MAX_CYCLES = 256
const MAX_CYCLE_VERTICES = 12
const EPSILON = 1e-9

export function detectShapes(points: ShapePoint[], edges: [number, number][]): { shapes: Shape[]; truncated: boolean } {
  const graph = createGraph(points.length, edges)
  const cycles = findCycles(graph)
  const closedShapes = cycles.cycles.filter(vertices => planeNormal(vertices.map(i => points[i])) !== null)
    .map((vertices) => ({ kind: classifyClosedShape(vertices, points), vertices }))
  const spirals = findSpiralChains(graph, points)

  return { shapes: [...closedShapes, ...spirals], truncated: cycles.truncated }
}

export function commonShapes(a: Shape[], b: Shape[]): Shape[] {
  const closedEdgesInB = new Set(b.map(closedEdgeKey).filter((key): key is string => key !== null))
  return a.filter((shape) => {
    const key = closedEdgeKey(shape)
    return key !== null && closedEdgesInB.has(key)
  })
}

function createGraph(pointCount: number, edges: [number, number][]): number[][] {
  const graph = Array.from({ length: pointCount }, () => [] as number[])
  const knownEdges = new Set<string>()

  for (const [left, right] of edges) {
    if (!isValidVertex(left, pointCount) || !isValidVertex(right, pointCount) || left === right) continue
    const key = edgeKey(left, right)
    if (knownEdges.has(key)) continue
    knownEdges.add(key)
    graph[left].push(right)
    graph[right].push(left)
  }

  for (const neighbors of graph) neighbors.sort((left, right) => left - right)
  return graph
}

function isValidVertex(index: number, pointCount: number): boolean {
  return Number.isInteger(index) && index >= 0 && index < pointCount
}

function findCycles(graph: number[][]): { cycles: number[][]; truncated: boolean } {
  const uniqueCycles = new Map<string, number[]>()
  let truncated = false
  let budget = 150_000

  for (let start = 0; start < graph.length && !truncated; start += 1) {
    visitCycle(start, start, [start], new Set([start]))
  }

  return { cycles: [...uniqueCycles.values()], truncated }

  function visitCycle(start: number, current: number, path: number[], visited: Set<number>): void {
    if (truncated) return

    for (const next of graph[current]) {
      if (--budget < 0) { truncated = true; return }
      if (next === start && path.length >= 3) {
        const normalized = normalizeCycle(path)
        const key = normalized.join(',')
        if (!uniqueCycles.has(key)) {
          if (uniqueCycles.size === MAX_CYCLES) {
            truncated = true
            return
          }
          uniqueCycles.set(key, normalized)
        }
        continue
      }

      if (next <= start || visited.has(next) || path.length === MAX_CYCLE_VERTICES) continue
      visited.add(next)
      path.push(next)
      visitCycle(start, next, path, visited)
      path.pop()
      visited.delete(next)
      if (truncated) return
    }
  }
}

function normalizeCycle(vertices: number[]): number[] {
  const smallest = Math.min(...vertices)
  const offset = vertices.indexOf(smallest)
  const forward = rotate(vertices, offset)
  const backward = [forward[0], ...forward.slice(1).reverse()]
  return compareVertexLists(forward, backward) <= 0 ? forward : backward
}

function rotate<T>(values: T[], offset: number): T[] {
  return [...values.slice(offset), ...values.slice(0, offset)]
}

function compareVertexLists(left: number[], right: number[]): number {
  for (let index = 0; index < left.length; index += 1) {
    if (left[index] !== right[index]) return left[index] - right[index]
  }
  return 0
}

function classifyClosedShape(vertices: number[], points: ShapePoint[]): string {
  const shapePoints = vertices.map((index) => points[index])
  if (vertices.length === 3) return 'Triángulo'
  if (vertices.length === 4 && isRectangle(shapePoints)) return 'Rectángulo'
  if (!areCoplanar(shapePoints)) return 'Ciclo 3D'
  if (vertices.length >= 6 && isNearCircle(shapePoints)) return 'Círculo'
  return 'Polígono'
}

function isRectangle(points: ShapePoint[]): boolean {
  const [first, second, third, fourth] = points
  const firstSide = subtract(second, first)
  const secondSide = subtract(third, second)
  const thirdSide = subtract(fourth, third)
  const fourthSide = subtract(first, fourth)

  return squaredLength(firstSide) > EPSILON
    && squaredLength(secondSide) > EPSILON
    && almostEqual(dot(firstSide, secondSide), 0)
    && equalVector(firstSide, negate(thirdSide))
    && equalVector(secondSide, negate(fourthSide))
}

function isNearCircle(points: ShapePoint[]): boolean {
  if (!areCoplanar(points)) return false
  const center = centroid(points)
  const radii = points.map((point) => Math.sqrt(squaredLength(subtract(point, center))))
  const averageRadius = radii.reduce((sum, radius) => sum + radius, 0) / radii.length
  if (averageRadius <= EPSILON || radii.some((radius) => Math.abs(radius - averageRadius) > averageRadius * 0.075)) return false

  const normal = planeNormal(points)
  if (normal === null) return false
  let direction = 0
  for (let index = 0; index < points.length; index += 1) {
    const currentRadius = subtract(points[index], center)
    const nextRadius = subtract(points[(index + 1) % points.length], center)
    const turn = dot(cross(currentRadius, nextRadius), normal)
    if (Math.abs(turn) <= EPSILON || dot(currentRadius, nextRadius) <= 0) return false
    const sign = Math.sign(turn)
    if (direction !== 0 && direction !== sign) return false
    direction = sign
  }
  return true
}

function findSpiralChains(graph: number[][], points: ShapePoint[]): Shape[] {
  const spirals: Shape[] = []
  const visitedEdges = new Set<string>()

  for (let start = 0; start < graph.length; start += 1) {
    if (graph[start].length !== 1) continue
    const vertices = followChain(start, graph, visitedEdges)
    if (vertices.length >= 5 && vertices.length <= MAX_CYCLE_VERTICES && isSpiral(vertices.map((index) => points[index]))) {
      spirals.push({ kind: 'Espiral', vertices: normalizeChain(vertices) })
    }
  }

  return spirals.sort((left, right) => compareVertexLists(left.vertices, right.vertices))
}

function followChain(start: number, graph: number[][], visitedEdges: Set<string>): number[] {
  const vertices = [start]
  let previous = -1
  let current = start

  while (true) {
    if (current !== start && graph[current].length !== 2) return graph[current].length === 1 ? vertices : []
    const next = graph[current].find((neighbor) => neighbor !== previous)
    if (next === undefined || visitedEdges.has(edgeKey(current, next))) break
    visitedEdges.add(edgeKey(current, next))
    vertices.push(next)
    previous = current
    current = next
  }

  return vertices
}

function normalizeChain(vertices: number[]): number[] {
  const reversed = [...vertices].reverse()
  return compareVertexLists(vertices, reversed) <= 0 ? vertices : reversed
}

function isSpiral(points: ShapePoint[]): boolean {
  if (!areCoplanar(points)) return false
  const center = centroid(points)
  const radii = points.map((point) => Math.sqrt(squaredLength(subtract(point, center))))
  const increasing = radii.every((radius, index) => index === 0 || radius > radii[index - 1] + EPSILON)
  const decreasing = radii.every((radius, index) => index === 0 || radius < radii[index - 1] - EPSILON)
  if (!increasing && !decreasing) return false

  const normal = planeNormal(points)
  if (normal === null) return false
  let direction = 0
  for (let index = 0; index < points.length - 2; index += 1) {
    const first = subtract(points[index + 1], points[index])
    const second = subtract(points[index + 2], points[index + 1])
    const turn = dot(cross(first, second), normal)
    if (Math.abs(turn) <= EPSILON) return false
    const sign = Math.sign(turn)
    if (direction !== 0 && direction !== sign) return false
    direction = sign
  }
  return true
}

function closedEdgeKey(shape: Shape): string | null {
  if (shape.kind === 'Espiral' || shape.vertices.length < 3 || new Set(shape.vertices).size !== shape.vertices.length) return null
  const edges = shape.vertices.map((vertex, index) => edgeKey(vertex, shape.vertices[(index + 1) % shape.vertices.length]))
  return [...new Set(edges)].length === edges.length ? edges.sort().join('|') : null
}

function edgeKey(left: number, right: number): string {
  return left < right ? `${left}:${right}` : `${right}:${left}`
}

function subtract(left: ShapePoint, right: ShapePoint): Vector {
  return { x: left.x - right.x, y: left.y - right.y, z: left.z - right.z }
}

function negate(vector: Vector): Vector {
  return { x: -vector.x, y: -vector.y, z: -vector.z }
}

function dot(left: Vector, right: Vector): number {
  return left.x * right.x + left.y * right.y + left.z * right.z
}

function cross(left: Vector, right: Vector): Vector {
  return {
    x: left.y * right.z - left.z * right.y,
    y: left.z * right.x - left.x * right.z,
    z: left.x * right.y - left.y * right.x,
  }
}

function squaredLength(vector: Vector): number {
  return dot(vector, vector)
}

function equalVector(left: Vector, right: Vector): boolean {
  return almostEqual(left.x, right.x) && almostEqual(left.y, right.y) && almostEqual(left.z, right.z)
}

function almostEqual(left: number, right: number): boolean {
  return Math.abs(left - right) <= EPSILON
}

function centroid(points: ShapePoint[]): ShapePoint {
  const total = points.reduce((sum, point) => ({ x: sum.x + point.x, y: sum.y + point.y, z: sum.z + point.z }), { x: 0, y: 0, z: 0 })
  return { x: total.x / points.length, y: total.y / points.length, z: total.z / points.length }
}

function areCoplanar(points: ShapePoint[]): boolean {
  const normal = planeNormal(points)
  return normal !== null && points.every((point) => almostEqual(dot(subtract(point, points[0]), normal), 0))
}

function planeNormal(points: ShapePoint[]): Vector | null {
  for (let first = 1; first < points.length - 1; first += 1) {
    for (let second = first + 1; second < points.length; second += 1) {
      const normal = cross(subtract(points[first], points[0]), subtract(points[second], points[0]))
      if (squaredLength(normal) > EPSILON) return normal
    }
  }
  return null
}
