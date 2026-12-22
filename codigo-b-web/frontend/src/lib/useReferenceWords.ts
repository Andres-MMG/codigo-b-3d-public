import { useEffect } from 'react'
import { useStore, type SearchResponse } from '../store'
import { pathsFor, references, type WordSource } from './wordPins'
import { queryStudy, scanAssociations, type Secondary } from './study'
import { isVideoExample, probeFor, videoTerms } from './searchExamples'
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

async function loadExample(response: SearchResponse, words: WordSource[], page: number,
  signal: AbortSignal, current: () => boolean) {
  const terms = words.map(word => probeFor(word.term))
  const indices = response.results.length > 2 ? [page] : response.results.map((_, i) => i)
  let incomplete = false
  for (const index of indices) {
    if (!current()) return
    if (useStore.getState().verifiedSheets.includes(index)) continue
    const { startPosition: position, skip: distance, letterPositions } = response.results[index]
    try {
      const hits = await queryStudy<(Secondary | null)[]>('associations/sheet', {
        window: { position, distance, length: letterPositions.length }, terms,
      }, signal)
      if (!current()) return
      if (hits.length !== terms.length || hits.includes(null)) {
        incomplete = true
        continue
      }
      const pins = hits.flatMap((hit, i) => hit ? pathsFor(words[i], new Map([[index, hit]])) : [])
      useStore.getState().addPins(pins)
      useStore.setState(state => ({ verifiedSheets: [...state.verifiedSheets, index] }))
    } catch {
      incomplete = true
    }
  }
  if (current()) useStore.setState({
    referenceNotice: incomplete ? 'Hay hojas sin comprobar. No se cuentan como ausencias.' : '',
  })
}

// ResultsList stays mounted in 3D. One owner for both views.
export function useReferenceWords(response: SearchResponse, page: number) {
  const video = isVideoExample(response.results[0].pattern)
  const sheet = response.results.length > (video ? 2 : 64) ? page : null
  const responseVersion = useStore(state => state.responseVersion)
  const suggestedTerm = useStore(state => state.suggestedTerm)
  useEffect(() => {
    const words = references(response.results[0].pattern, suggestedTerm)
    if (!words.length) return
    const controller = new AbortController()
    const expected = { searchResponse: response, responseVersion }
    const current = () => bindsToPrimary(useStore.getState(), expected, controller.signal)
    async function load() {
      // The video fills the 25-term API batch. A community addition uses a separate request.
      if (video) await loadExample(response, words.splice(0, videoTerms.length), sheet ?? 0, controller.signal, current)
      if (!words.length || !current()) return
      let incomplete = video && !!useStore.getState().referenceNotice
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
  }, [response, responseVersion, sheet, video, suggestedTerm])
}
