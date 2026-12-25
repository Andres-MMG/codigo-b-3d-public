# Comparative ELS engine

`compareText` is the browser-worker engine for applying one normalized query to one normalized text. It does not load books, alter the original corpus, or perform statistical interpretation.

## Quick path

1. Call `compareText(text, query)` once per study group.
2. Render `count`, `opportunities`, the bounded `hits` sample, and `controls` separately.
3. Use `engine`, timing fields, and `reason` to disclose the execution path.

## Result contract

```ts
const result = await compareText(text, {
  term: 'ABC',
  minSkip: 1,
  maxSkip: 200,
  trials: 99,
  seed: 42,
  gpu: true,
})
```

| Field | Meaning |
| --- | --- |
| `count` | All matching directed ELS paths. |
| `opportunities` | Every tested directed start, including both orientations. |
| `hits` | The first 12 matching paths for inspection; `position` is one-based in reading direction and `step` is signed. |
| `controls` | One count for every deterministic Fisher-Yates permutation of the complete letter sequence. |
| `engine` | `webgpu` only if GPU runs the returned controls after a parity-checked initial probe; otherwise `cpu`. |
| `cpuMs`, `gpuMs` | Comparable original-text measurements. `gpuMs` includes device setup, pipeline validation, compute, and readback. |
| `reason` | A short neutral Spanish explanation when requested GPU execution falls back. |

## ELS semantics

For each absolute skip in the inclusive range, the engine tests each valid start in the forward and backward direction. It does not suppress overlaps, repeated occurrences, or palindromes: a palindrome still has two distinct directed paths. A negative step means the displayed first letter is read toward lower text positions.

The engine receives already-normalized BMP-base-letter strings. It validates the documented term, skip, and trial limits but leaves aggregate workload limits to the caller. Cancellation belongs to the dedicated browser worker: terminating that worker ends both CPU and GPU work.

## GPU policy

The CPU first counts the observed text and collects its inspectable hits. When controls are requested, WebGPU then creates one reusable device and pipeline, validates it, counts the same observed text, and includes setup and readback in its benchmark. GPU controls are selected only when that one initial count exactly matches CPU and is faster end-to-end.

Once selected, GPU alone counts every shuffled control; the CPU does **not** recompute those controls. If a GPU control returns an invalid result, a validation error, a device-loss signal, or an API failure, the current and all remaining controls fall back to CPU. The reported `gpuMs` remains only the comparable initial probe. With no controls, no GPU timing is reported because GPU was not used for a returned count.

The WGSL compute pass partitions long paths across a third workgroup dimension, writes totals to storage, and copies totals to a CPU-readable buffer. Buffers and the reusable device are released at the end of the comparison. No dependency or GPU type package is required: the module uses local structural WebGPU interfaces.

## Verification

- `tests/compareEngine.test.mjs` exhaustively compares 128 short texts with an independent directed-path oracle.
- The tests confirm overlap and palindrome orientation accounting, deterministic controls, GPU-unavailable fallback, selected-GPU controls without CPU recomputation, and mid-control fallback.
- Browser GPU parity must be exercised by the integration worker on a WebGPU-capable browser before presenting a GPU result as selected.