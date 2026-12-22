import type { MatrixData, MatrixResponse, SearchResult } from '../store'
import { localAssociations } from './localAssociations.ts'
import { originalRow, type StackLayer } from './matrixStack.ts'
import { mergePins, type WordPin } from './wordPins.ts'

type Grid = Pick<MatrixData, 'rows' | 'highlightPrimaryCells'>
type Loader = (result: SearchResult, signal: AbortSignal) => Promise<MatrixResponse>
const grids = new WeakMap<SearchResult, Grid>()

export function rememberMatrix(result: SearchResult, grid: Grid) {
  if (!result.matrix) grids.set(result, grid)
}

// The two renderers share native cell IDs. Undo only the stack's visual reflection.
export function rememberLayers(results: SearchResult[], layers: StackLayer[]) {
  layers.forEach((layer, sheet) => {
    rememberMatrix(results[sheet], layer.flipped ? {
      rows: [...layer.rows].reverse(),
      highlightPrimaryCells: layer.highlightPrimaryCells.map(cell => {
        const [row, col] = cell.split(':')
        return originalRow(layer, Number(row)) + ':' + col
      }),
    } : layer)
  })
}

export async function checkSheets(results: SearchResult[], words: string[], signal: AbortSignal,
  load: Loader, progress: (done: number) => void) {
  const pins: WordPin[] = []
  let unavailable = 0
  let reads = 0
  let offline = false
  for (const [sheet, result] of results.entries()) {
    signal.throwIfAborted()
    let matrix = result.matrix ?? grids.get(result)
    if (!matrix && !offline) {
      // Stay below the matrix rate limit for long lists. Never send terms to the loader.
      if (++reads > 48) await new Promise(resolve => setTimeout(resolve, 350))
      signal.throwIfAborted()
      try {
        const request = AbortSignal.any([signal, AbortSignal.timeout(15_000)])
        const value = await load(result, request)
        signal.throwIfAborted()
        matrix = value.matrix ?? undefined
        if (matrix && results.length <= 64) rememberMatrix(result, matrix)
      } catch {
        signal.throwIfAborted()
        offline = true
      }
    }
    if (matrix) pins.push(...localAssociations(matrix, sheet, words))
    else unavailable++
    progress(sheet + 1)
    if (sheet % 4 === 3) await new Promise(resolve => setTimeout(resolve, 0))
  }
  signal.throwIfAborted()
  return { pins, unavailable }
}

export function selectPaths(current: WordPin[], paths: WordPin[], checked: boolean, prior: Set<string>) {
  const ids = new Set(paths.map(pin => pin.id))
  const updated = current.map(pin => ids.has(pin.id) && (checked || !prior.has(pin.id)) ? {...pin, checked} : pin)
  if (!checked) return updated
  const existing = new Set(current.map(pin => pin.id))
  return mergePins(updated, paths.filter(pin => !existing.has(pin.id)))
}

export type Choice = { word: string; paths: WordPin[] }

export function currentPicks(choices: Choice[], current: WordPin[], selected: Set<string>) {
  const active = new Map(current.filter(pin => pin.checked).map(pin => [pin.id, pin.origin]))
  return new Set(choices.filter(({ word, paths }) =>
    paths.every(pin => active.has(pin.id)) && (selected.has(word) || paths.some(pin => active.get(pin.id) === 'IA'))
  ).map(choice => choice.word))
}
