import { locate, nearby } from './volumeStudy.ts'
import type { VolumeLayer, VolumeScene } from './volumeProjection.ts'
import type { Study } from './volumeApi.ts'

type Grid = Pick<Study, 'width' | 'height' | 'layers'>
type Path = { term: number; letters: string; positions: number[] }
type Result = Grid & { paths: Path[]; terms: string[] }
type Tile = Omit<VolumeLayer, 'rows'>
export interface Sheet {
  z: number
  count: number
  limited: boolean
  items: { word: string; gloss: string | null; fragment: string | null; letters: string; positions: number[]; shared: number[] }[]
}
export interface Row {
  path: Path
  name: string
  gloss: string | null
  levels: number[]
  shared: number[]
  requested: boolean
  distance: number
}

export function sheetLabels(path: Path, grid: Grid) {
  const layers = new Map<number, string>()
  path.positions.forEach((position, i) => {
    const { z } = locate(position, grid)
    layers.set(z, (layers.get(z) ?? '') + path.letters[i])
  })
  return Array.from(layers, ([z, letters]) => ({ z, letters }))
}

export function buildRows(study: Result, index: number, sheets: Sheet[]): Row[] {
  const primary = study.paths[index]
  const result = new Map<string, Row>()
  const requested = study.paths.flatMap(path =>
    path.term === primary.term ? [] : [{ path, ...nearby(primary, path, study) }])
    .sort((a, b) => a.distance - b.distance ||
      Math.abs(a.path.positions.at(-1)! - a.path.positions[0]) - Math.abs(b.path.positions.at(-1)! - b.path.positions[0]))
  const represented = new Set<number>()
  for (const { path, distance, common } of requested) {
    if (represented.has(path.term)) continue
    represented.add(path.term)
    result.set(path.positions.join(), {
      path, name: study.terms[path.term], gloss: null, levels: sheetLabels(path, study).map(s => s.z),
      shared: common, requested: true, distance,
    })
  }

  let term = 4
  for (const sheet of sheets) {
    for (const item of sheet.items) {
      const key = item.positions.join()
      const existing = result.get(key)
      const gloss = item.fragment ? 'Fragmento de ' + item.fragment : item.gloss
      if (existing) {
        existing.gloss ??= gloss
        continue
      }
      const path = { term: term++, letters: item.letters, positions: item.positions }
      const { distance, common } = nearby(primary, path, study)
      result.set(key, {
        path, name: item.word, gloss, levels: [sheet.z], shared: common, requested: false, distance,
      })
    }
  }
  return [...result.values()].sort((a, b) =>
    Number(b.requested) - Number(a.requested) || Number(!a.shared.length) - Number(!b.shared.length) ||
    a.distance - b.distance || Number(!!b.gloss) - Number(!!a.gloss) || b.name.length - a.name.length)
}

export function focusId(preview?: number, pinned?: number) {
  return preview ?? pinned
}

export function sceneFor(grid: Grid, paths: Path[], layers: VolumeLayer[], focus?: number): VolumeScene {
  const positions = paths.flatMap(path => path.positions)
  return {
    layers, focus, shared: [...new Set(positions.filter((p, i) => positions.indexOf(p) !== i))],
    paths: paths.map(path => ({
      term: path.term, points: path.positions.map((position, k) => ({
        ...locate(position, grid), position, letter: path.letters[k],
      })),
    })),
  }
}

export function sheetTiles(grid: Grid, paths: Path[], existing: Tile[]) {
  const extra: Tile[] = []
  for (const path of paths) {
    for (const position of path.positions) {
      const { x, y, z } = locate(position, grid)
      const covers = (tile: Tile) => tile.z === z && x >= tile.x && y >= tile.y && x < tile.x + 13 && y < tile.y + 13
      if (existing.some(covers) || extra.some(covers)) continue
      extra.push({ x: Math.floor(x / 13) * 13, y: Math.floor(y / 13) * 13, z })
    }
  }
  return extra
}

export function visibleRows(rows: Row[], sheet: number | null) {
  return sheet === null ? rows : rows.filter(row => row.levels.includes(sheet))
}

export function focusPaths(primary: Path, defaults: Path[], rows: Row[], focus?: number) {
  if (focus === undefined || focus === primary.term) return defaults
  const target = rows.find(row => row.path.term === focus)?.path
  return target ? [primary, target] : defaults
}
