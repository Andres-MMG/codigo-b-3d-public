import { useEffect, useState } from 'react'
import { queryStudy, type Verse } from './study'

// The two views receive the same immutable position array for each result.
// Retain confirmed responses only for as long as the result itself is alive.
const cache = new WeakMap<number[], Verse[]>()

export function usePassage(positions: number[]) {
  const [attempt, setAttempt] = useState(0)
  const [loaded, setLoaded] = useState(() => ({
    positions, verses: cache.get(positions) ?? null, failed: false, attempt,
  }))
  useEffect(() => {
    const request = new AbortController()
    const { signal } = request
    async function load() {
      // Skip discarded mounts and transmit only canonical positions.
      await Promise.resolve()
      if (signal.aborted) return
      try {
        const verses = cache.get(positions) ?? await queryStudy<Verse[]>('verses', { positions }, signal)
        if (signal.aborted) return
        if (!Array.isArray(verses) || verses.length !== positions.length) throw new Error('Incomplete verse response')
        cache.set(positions, verses)
        setLoaded({ positions, verses, failed: false, attempt })
      } catch {
        if (!signal.aborted) setLoaded({ positions, verses: null, failed: true, attempt })
      }
    }
    void load()
    return () => request.abort()
  }, [positions, attempt])
  const current = loaded.positions === positions && loaded.attempt === attempt
  return {
    verses: current ? loaded.verses : null,
    failed: current && loaded.failed,
    retry: () => setAttempt(n => n + 1),
  }
}
