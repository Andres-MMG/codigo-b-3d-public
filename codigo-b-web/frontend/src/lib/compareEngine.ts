import { createGpuCounter } from './compareGpu.ts'
import type { GpuCounter, GpuCounterStart } from './compareGpu.ts'

export interface CompareQuery {
  term: string
  minSkip: number
  maxSkip: number
  trials: number
  seed: number
  gpu: boolean
}

export interface ElsHit {
  position: number
  step: number
}

export interface CompareResult {
  count: number
  opportunities: number
  hits: ElsHit[]
  controls: number[]
  engine: 'cpu' | 'webgpu'
  cpuMs?: number
  gpuMs?: number
  reason?: string
}

interface ScanResult {
  count: number
  opportunities: number
  hits: ElsHit[]
}

type GpuCounterFactory = () => Promise<GpuCounterStart>

const SAMPLE_LIMIT = 12

function validate(query: CompareQuery): void {
  if (query.term.length < 3 || query.term.length > 25) throw new RangeError('term must contain 3 to 25 letters')
  if (!Number.isInteger(query.minSkip) || !Number.isInteger(query.maxSkip) || query.minSkip < 1 || query.maxSkip > 10_000 || query.minSkip > query.maxSkip) {
    throw new RangeError('skip range must be between 1 and 10000')
  }
  if (!Number.isInteger(query.trials) || query.trials < 0 || query.trials > 99) throw new RangeError('trials must be between 0 and 99')
}

/** Counts every valid forward and backward ELS start; orientation remains distinct for palindromes. */
function scanEls(text: string, term: string, minSkip: number, maxSkip: number, sampleLimit: number): ScanResult {
  let count = 0
  let opportunities = 0
  const hits: ElsHit[] = []
  const textLength = text.length
  for (let skip = minSkip; skip <= maxSkip; skip += 1) {
    const span = (term.length - 1) * skip
    const starts = textLength - span
    if (starts <= 0) continue
    opportunities += starts * 2
    for (let orientation = 0; orientation < 2; orientation += 1) {
      const step = orientation === 0 ? skip : -skip
      const firstStart = orientation === 0 ? 0 : span
      for (let offset = 0; offset < starts; offset += 1) {
        const start = firstStart + offset
        let matches = true
        for (let letter = 0; letter < term.length; letter += 1) {
          if (text[start + letter * step] !== term[letter]) {
            matches = false
            break
          }
        }
        if (!matches) continue
        count += 1
        if (hits.length < sampleLimit) hits.push({ position: start + 1, step })
      }
    }
  }
  return { count, opportunities, hits }
}

function seededRandom(seed: number): () => number {
  let state = seed >>> 0
  return () => {
    state += 0x6d2b79f5
    let value = state
    value = Math.imul(value ^ (value >>> 15), value | 1)
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61)
    return ((value ^ (value >>> 14)) >>> 0) / 4_294_967_296
  }
}

/** Uses Fisher-Yates so every control preserves the text's exact letter inventory. */
function shuffledText(text: string, random: () => number): string {
  const letters = text.split('')
  for (let index = letters.length - 1; index > 0; index -= 1) {
    const other = Math.floor(random() * (index + 1))
    const current = letters[index]
    letters[index] = letters[other]
    letters[other] = current
  }
  return letters.join('')
}

export async function compareText(
  text: string, query: CompareQuery,
  gpuCounterFactory: GpuCounterFactory = createGpuCounter,
  now: () => number = () => performance.now(),
): Promise<CompareResult> {
  validate(query)
  const cpuStarted = now()
  const observed = scanEls(text, query.term, query.minSkip, query.maxSkip, SAMPLE_LIMIT)
  const cpuMs = now() - cpuStarted
  let engine: CompareResult['engine'] = 'cpu'
  let reason: string | undefined
  let gpuMs: number | undefined
  let counter: GpuCounter | undefined

  try {
    if (query.gpu && query.trials > 0) {
      const gpuStarted = now()
      const created = await gpuCounterFactory()
      counter = created.counter
      if (created.reason || !counter) reason = created.reason ?? 'La GPU no está disponible; se usó CPU.'
      else {
        const gpuProbe = await counter.count(text, query.term, query.minSkip, query.maxSkip)
        gpuMs = now() - gpuStarted
        if (gpuProbe.reason) reason = gpuProbe.reason
        else if (gpuProbe.count !== observed.count) reason = 'La GPU no coincidió con CPU; se usó CPU.'
        else if (gpuMs >= cpuMs) reason = 'La GPU no superó a CPU; se usó CPU.'
        else engine = 'webgpu'
      }
    }

    const random = seededRandom(query.seed)
    const controls: number[] = []
    for (let trial = 0; trial < query.trials; trial += 1) {
      const controlText = shuffledText(text, random)
      if (engine === 'webgpu' && counter) {
        const gpuControl = await counter.count(controlText, query.term, query.minSkip, query.maxSkip)
        if (gpuControl.count !== undefined && !gpuControl.reason) {
          controls.push(gpuControl.count)
          continue
        }
        engine = 'cpu'
        reason = gpuControl.reason ?? 'La GPU entregó un resultado inválido; se usó CPU.'
      }
      controls.push(scanEls(controlText, query.term, query.minSkip, query.maxSkip, 0).count)
    }
    return { ...observed, controls, engine, cpuMs, gpuMs, reason }
  } finally {
    counter?.dispose()
  }
}
