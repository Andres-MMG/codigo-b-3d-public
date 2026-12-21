export function clampResultIndex(index: number, count: number): number {
  if (count <= 0) return 0
  const integerIndex = Number.isFinite(index) ? Math.trunc(index) : 0
  return Math.max(0, Math.min(integerIndex, count - 1))
}

export function moveResultIndex(index: number, count: number, direction: -1 | 1): number {
  return clampResultIndex(clampResultIndex(index, count) + direction, count)
}

export function replaceResults<T>(results: T[] | null): { searchResults: T[]; selectedResultIndex: number } {
  return { searchResults: results ?? [], selectedResultIndex: 0 }
}
