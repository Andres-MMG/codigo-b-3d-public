const BUFFER_USAGE = {
  MAP_READ: 1,
  COPY_SRC: 4,
  COPY_DST: 8,
  STORAGE: 128,
  UNIFORM: 64,
} as const

interface GpuBuffer {
  destroy(): void
  getMappedRange(): ArrayBuffer
  mapAsync(mode: number): Promise<void>
  unmap(): void
}

interface GpuQueue {
  submit(commands: unknown[]): void
  writeBuffer(buffer: GpuBuffer, offset: number, data: ArrayBufferView): void
}

interface GpuComputePass {
  dispatchWorkgroups(x: number, y?: number, z?: number): void
  end(): void
  setBindGroup(index: number, group: unknown): void
  setPipeline(pipeline: unknown): void
}

interface GpuCommandEncoder {
  beginComputePass(): GpuComputePass
  copyBufferToBuffer(source: GpuBuffer, sourceOffset: number, destination: GpuBuffer, destinationOffset: number, size: number): void
  finish(): unknown
}

interface GpuError {
  message: string
}

interface GpuDevice {
  createBindGroup(descriptor: { layout: unknown; entries: { binding: number; resource: { buffer: GpuBuffer } }[] }): unknown
  createBuffer(descriptor: { size: number; usage: number }): GpuBuffer
  createCommandEncoder(): GpuCommandEncoder
  createComputePipeline(descriptor: { layout: 'auto'; compute: { module: unknown; entryPoint: string } }): { getBindGroupLayout(index: number): unknown }
  createShaderModule(descriptor: { code: string }): unknown
  destroy(): void
  lost: Promise<{ message: string }>
  popErrorScope(): Promise<GpuError | null>
  pushErrorScope(filter: 'validation'): void
  queue: GpuQueue
}

interface GpuAdapter {
  requestDevice(): Promise<GpuDevice>
}

interface WebGpu {
  requestAdapter(): Promise<GpuAdapter | null>
}

export interface GpuCountResult {
  count?: number
  reason?: string
}

export interface GpuCounter {
  count(text: string, term: string, minSkip: number, maxSkip: number): Promise<GpuCountResult>
  dispose(): void
}

export interface GpuCounterStart {
  counter?: GpuCounter
  reason?: string
}

const shader = /* wgsl */ `
struct Params {
  textLength: u32,
  termLength: u32,
  minSkip: u32,
  stepCount: u32,
  partitions: u32,
}

@group(0) @binding(0) var<storage, read> text: array<u32>;
@group(0) @binding(1) var<storage, read> term: array<u32>;
@group(0) @binding(2) var<uniform> params: Params;
@group(0) @binding(3) var<storage, read_write> counts: array<u32>;
var<workgroup> tally: atomic<u32>;

@compute @workgroup_size(64)
fn count_paths(
  @builtin(workgroup_id) group: vec3<u32>,
  @builtin(local_invocation_index) local: u32,
) {
  let step = params.minSkip + group.x;
  let span = (params.termLength - 1u) * step;
  let output = (group.z * 2u + group.y) * params.stepCount + group.x;
  if (local == 0u) {
    atomicStore(&tally, 0u);
  }
  workgroupBarrier();
  if (span < params.textLength) {
    let starts = params.textLength - span;
    var index = group.z * 64u + local;
    loop {
      if (index >= starts) { break; }
      let start = select(index, span + index, group.y == 1u);
      var matches = true;
      var letter = 0u;
      loop {
        if (letter >= params.termLength) { break; }
        let offset = letter * step;
        let location = select(start + offset, start - offset, group.y == 1u);
        if (text[location] != term[letter]) {
          matches = false;
          break;
        }
        letter = letter + 1u;
      }
      if (matches) {
        atomicAdd(&tally, 1u);
      }
      index = index + 64u * params.partitions;
    }
  }
  workgroupBarrier();
  if (local == 0u) {
    counts[output] = atomicLoad(&tally);
  }
}
`

function toCodePoints(value: string): Uint32Array {
  const points = new Uint32Array(value.length)
  for (let index = 0; index < value.length; index += 1) points[index] = value.charCodeAt(index)
  return points
}

function gpuApi(): WebGpu | undefined {
  return (globalThis.navigator as (Navigator & { gpu?: WebGpu }) | undefined)?.gpu
}

function partitionsFor(textLength: number, termLength: number, minSkip: number): number {
  const starts = Math.max(1, textLength - (termLength - 1) * minSkip)
  return Math.min(64, Math.max(1, Math.ceil(starts / 4096)))
}

/** Creates one reusable WebGPU device and compute pipeline for a comparison run. */
export async function createGpuCounter(): Promise<GpuCounterStart> {
  const gpu = gpuApi()
  if (!gpu) return { reason: 'La GPU no está disponible; se usó CPU.' }
  const adapter = await gpu.requestAdapter().catch(() => null)
  if (!adapter) return { reason: 'La GPU no está disponible; se usó CPU.' }

  let device: GpuDevice
  try {
    device = await adapter.requestDevice()
  } catch {
    return { reason: 'La GPU no pudo iniciarse; se usó CPU.' }
  }

  let lostReason: string | undefined
  void device.lost.then(info => { lostReason = info.message || 'La GPU se interrumpió; se usó CPU.' })
  let pipeline: { getBindGroupLayout(index: number): unknown }
  try {
    device.pushErrorScope('validation')
    pipeline = device.createComputePipeline({
      layout: 'auto',
      compute: { module: device.createShaderModule({ code: shader }), entryPoint: 'count_paths' },
    })
    const validationError = await device.popErrorScope()
    if (validationError) throw new Error(validationError.message)
  } catch {
    device.destroy()
    return { reason: 'La GPU no pudo validarse; se usó CPU.' }
  }

  return {
    counter: {
      async count(text: string, term: string, minSkip: number, maxSkip: number): Promise<GpuCountResult> {
        if (lostReason) return { reason: 'La GPU se interrumpió; se usó CPU.' }
        const countWidth = maxSkip - minSkip + 1
        const partitions = partitionsFor(text.length, term.length, minSkip)
        const textData = toCodePoints(text)
        const termData = toCodePoints(term)
        const outputLength = countWidth * 2 * partitions
        const buffers: GpuBuffer[] = []
        try {
          const makeBuffer = (size: number, usage: number): GpuBuffer => {
            const buffer = device.createBuffer({ size: Math.max(4, size), usage })
            buffers.push(buffer)
            return buffer
          }
          const textBuffer = makeBuffer(textData.byteLength, BUFFER_USAGE.STORAGE | BUFFER_USAGE.COPY_DST)
          const termBuffer = makeBuffer(termData.byteLength, BUFFER_USAGE.STORAGE | BUFFER_USAGE.COPY_DST)
          const paramsBuffer = makeBuffer(32, BUFFER_USAGE.UNIFORM | BUFFER_USAGE.COPY_DST)
          const outputSize = outputLength * Uint32Array.BYTES_PER_ELEMENT
          const outputBuffer = makeBuffer(outputSize, BUFFER_USAGE.STORAGE | BUFFER_USAGE.COPY_SRC)
          const readBuffer = makeBuffer(outputSize, BUFFER_USAGE.MAP_READ | BUFFER_USAGE.COPY_DST)
          device.queue.writeBuffer(textBuffer, 0, textData)
          device.queue.writeBuffer(termBuffer, 0, termData)
          device.queue.writeBuffer(paramsBuffer, 0, new Uint32Array([text.length, term.length, minSkip, countWidth, partitions]))
          const bindGroup = device.createBindGroup({
            layout: pipeline.getBindGroupLayout(0),
            entries: [
              { binding: 0, resource: { buffer: textBuffer } },
              { binding: 1, resource: { buffer: termBuffer } },
              { binding: 2, resource: { buffer: paramsBuffer } },
              { binding: 3, resource: { buffer: outputBuffer } },
            ],
          })
          device.pushErrorScope('validation')
          const encoder = device.createCommandEncoder()
          const pass = encoder.beginComputePass()
          pass.setPipeline(pipeline)
          pass.setBindGroup(0, bindGroup)
          pass.dispatchWorkgroups(countWidth, 2, partitions)
          pass.end()
          encoder.copyBufferToBuffer(outputBuffer, 0, readBuffer, 0, outputSize)
          device.queue.submit([encoder.finish()])
          const validationError = await device.popErrorScope()
          if (validationError) return { reason: 'La GPU no pudo validarse; se usó CPU.' }
          await readBuffer.mapAsync(BUFFER_USAGE.MAP_READ)
          if (lostReason) return { reason: 'La GPU se interrumpió; se usó CPU.' }
          const counts = new Uint32Array(readBuffer.getMappedRange().slice(0))
          readBuffer.unmap()
          if (counts.length !== outputLength) return { reason: 'La GPU entregó un resultado incompleto; se usó CPU.' }
          const count = counts.reduce((total, value) => total + value, 0)
          if (!Number.isSafeInteger(count)) return { reason: 'La GPU entregó un resultado inválido; se usó CPU.' }
          return { count }
        } catch {
          return { reason: 'La GPU falló; se usó CPU.' }
        } finally {
          for (const buffer of buffers) buffer.destroy()
        }
      },
      dispose(): void {
        device.destroy()
      },
    },
  }
}