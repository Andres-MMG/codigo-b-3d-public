import { useEffect } from 'react'
import { useStore, type SearchResponse } from '../store'
import { pathsFor, references, type WordSource } from './wordPins'
import { queryStudy, scanAssociations } from './study'
import { bindsToPrimary } from './matrixStack'

export async function locateWord(response: SearchResponse, sheet: number | null, word: WordSource, signal: AbortSignal) {
  const results = sheet === null ? response.results : [response.results[sheet]]
  const language = /[א-ת]/u.test(word.term) ? 'hebrew' : 'latin'
  const matches = await scanAssociations(results, windows => queryStudy('associations', {
    pattern: word.term, language, windows, includeAdjacent: true,
  }, signal), signal)
  const items = new Map([...matches.items].map(([index, hit]) => [index + (sheet ?? 0), hit]))
  return { pins: pathsFor(word, items), matches: { ...matches, indices: [...items.keys()], items }, unavailable: matches.unavailable }
}

// One owner for both views. Never auto-scan thousands of returned matrices.
export function useReferenceWords(response: SearchResponse, page: number) {
  const sheet = response.results.length > 64 ? page : null
  const responseVersion = useStore(state => state.responseVersion)
  useEffect(() => {
    const words = references(response.results[0].pattern)
    if (!words.length) return
    const controller = new AbortController()
    const expected = { searchResponse: response, responseVersion }
    const current = () => bindsToPrimary(useStore.getState(), expected, controller.signal)
    async function load() {
      let incomplete = false
      for (const word of words) {
        if (!current()) return
        try {
          const result = await locateWord(response, sheet, word, controller.signal)
          if (!current()) return
          if (result.pins.length) useStore.getState().addPins(result.pins)
          incomplete ||= result.unavailable > 0
        } catch {
          incomplete = true
        }
      }
      if (current()) useStore.setState({
        referenceNotice: incomplete ? 'No se pudieron comprobar todas las referencias.' :
          sheet === null ? '' : 'Más de 64 hojas: se comprueban las referencias al abrir cada hoja.',
      })
    }
    const timer = window.setTimeout(load, 0)
    return () => { window.clearTimeout(timer); controller.abort() }
  }, [response, responseVersion, sheet])
}
