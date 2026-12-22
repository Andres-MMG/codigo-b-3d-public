import { useEffect, useMemo, useState } from 'react'
import type { SearchResult } from '../store'
import { queryStudy } from './study'
import type { PassageGrid } from './passageLetters'
import { indexSheet, type Lighting, type SheetResponse } from './sheetBook'

type Book = ReturnType<typeof indexSheet>
const cache = new WeakMap<number[], SheetResponse>()

// Keep raw coordinates in the cache: the stack can display the same sheet upside down.
export function useSheetBook(result: SearchResult, grid: PassageGrid, sheet: number) {
  const { startPosition, skip, letterPositions } = result
  const [attempt, retry] = useState(0)
  const [loaded, setLoaded] = useState<{ grid: PassageGrid; attempt: number; book: Book | null }>()
  const [selection, select] = useState<{ grid: PassageGrid; id: number; pattern: string[] }>({ grid, id: 0, pattern: [] })
  if (selection.grid !== grid) select({ grid, id: 0, pattern: [] })

  useEffect(() => {
    const request = new AbortController()
    const { signal } = request
    async function load() {
      await Promise.resolve()
      if (signal.aborted) return
      try {
        const data = cache.get(letterPositions) ?? await queryStudy<SheetResponse>('verses/sheet',
          { position: startPosition, distance: skip, length: letterPositions.length }, signal)
        if (signal.aborted) return
        const book = indexSheet(data, grid)
        cache.set(letterPositions, data)
        setLoaded({ grid, attempt, book })
      } catch {
        if (!signal.aborted) setLoaded({ grid, attempt, book: null })
      }
    }
    void load()
    return () => request.abort()
  }, [startPosition, skip, letterPositions, grid, attempt])

  const book = loaded?.grid === grid && loaded.attempt === attempt ? loaded.book : undefined
  const selected = book?.passages.get(selection.id) ?? null
  const light = useMemo<Lighting>(() => ({
    sheet, verse: new Set(selected?.cells), pattern: new Set(selection.pattern),
  }), [sheet, selected, selection.pattern])
  return {
    book, selected, light,
    choose: (id: number) => select(current => ({ ...current, id })),
    highlight: (pattern: string[]) => select(current => ({ ...current, pattern })),
    retry: () => retry(n => n + 1),
  }
}

export type SheetBook = ReturnType<typeof useSheetBook>
