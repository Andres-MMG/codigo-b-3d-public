import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { createGenesis324Score, GENESIS_3_24_SOURCE, makeVerseScore, makeWordScore, type ScoreNote } from '../lib/sheetMusic'
import './sheetAudio.css'

export interface SheetAudioWord {
  term: string
  letters: string
}

export interface SheetAudioVerse {
  label: string
  letters: string
}

export interface SheetAudioProps {
  words: SheetAudioWord[]
  verse: SheetAudioVerse | null
}

type Playing = 'word' | 'verse' | 'genesis' | null

type AudioRun = {
  context: AudioContext
  sources: OscillatorNode[]
  finishTimer: number | null
}

function hasHiddenAncestor(node: HTMLElement): boolean {
  for (let current: HTMLElement | null = node; current; current = current.parentElement) {
    if (current.hidden || getComputedStyle(current).display === 'none' || getComputedStyle(current).visibility === 'hidden') return true
  }
  return document.hidden
}

export default function SheetAudio({ words, verse }: SheetAudioProps) {
  const root = useRef<HTMLElement>(null)
  const run = useRef<AudioRun | null>(null)
  const revision = useRef(0)
  const [playing, setPlaying] = useState<Playing>(null)
  const [message, setMessage] = useState('')
  const selectionKey = useMemo(
    () => `${verse?.label ?? ''}\u0000${verse?.letters ?? ''}\u0000${words.map(word => `${word.term}\u0001${word.letters}`).join('\u0002')}`,
    [verse, words],
  )

  const stop = useCallback(() => {
    revision.current += 1
    const active = run.current
    if (active) {
      if (active.finishTimer !== null) window.clearTimeout(active.finishTimer)
      active.sources.forEach(source => {
        try { source.stop() } catch { /* already stopped */ }
        source.disconnect()
      })
      void active.context.close().catch(() => undefined)
      run.current = null
    }
    setPlaying(null)
  }, [])

  const play = useCallback(async (kind: Exclude<Playing, null>, score: ScoreNote[]) => {
    stop()
    if (!score.length) {
      setMessage('No hay letras visibles para reproducir.')
      return
    }

    const AudioContextConstructor = window.AudioContext
    if (!AudioContextConstructor) {
      setMessage('Este navegador no ofrece audio local Web Audio.')
      return
    }

    const token = revision.current
    try {
      const context = new AudioContextConstructor()
      const sources: OscillatorNode[] = []
      run.current = { context, sources, finishTimer: null }
      await context.resume()
      if (token !== revision.current) return
      if (!root.current || hasHiddenAncestor(root.current)) {
        stop()
        return
      }
      const start = context.currentTime + 0.025
      let offset = 0
      score.forEach(note => {
        const oscillator = context.createOscillator()
        const gain = context.createGain()
        oscillator.type = note.waveform
        oscillator.frequency.setValueAtTime(note.hz, start + offset)
        gain.gain.setValueAtTime(0.0001, start + offset)
        gain.gain.exponentialRampToValueAtTime(0.11, start + offset + 0.015)
        gain.gain.exponentialRampToValueAtTime(0.0001, start + offset + note.seconds)
        oscillator.connect(gain).connect(context.destination)
        oscillator.start(start + offset)
        oscillator.stop(start + offset + note.seconds + 0.02)
        sources.push(oscillator)
        offset += note.seconds + 0.035
      })
      const finishTimer = window.setTimeout(() => {
        if (revision.current === token) {
          run.current = null
          setPlaying(null)
          void context.close().catch(() => undefined)
        }
      }, Math.ceil((offset + 0.12) * 1000))
      run.current = { context, sources, finishTimer }
      setMessage('')
      setPlaying(kind)
    } catch {
      if (token === revision.current) {
        stop()
        setMessage('No se pudo iniciar el audio local.')
      }
    }
  }, [stop])

  useEffect(() => stop, [stop])
  useEffect(() => { stop() }, [selectionKey, stop])
  useEffect(() => {
    const haltWhenHidden = () => {
      if (root.current && hasHiddenAncestor(root.current)) stop()
    }
    const observer = new MutationObserver(haltWhenHidden)
    for (let node = root.current; node; node = node.parentElement) {
      observer.observe(node, { attributes: true, attributeFilter: ['hidden', 'class', 'style'] })
    }
    document.addEventListener('visibilitychange', haltWhenHidden)
    return () => {
      observer.disconnect()
      document.removeEventListener('visibilitychange', haltWhenHidden)
    }
  }, [stop])

  return <section className="sheet-audio" ref={root} aria-label="Audio local de la hoja">
    <div className="sheet-audio-actions">
      <strong>Escuchar</strong>
      {playing && <button type="button" className="sheet-audio-stop" onClick={stop}>Detener</button>}
      {words.map((word, index) => <button key={`${word.term}-${index}`} type="button"
        onClick={() => void play('word', makeWordScore(word.letters))} disabled={!word.letters.trim()}
        aria-label={`Escuchar palabra ${word.term}`}>
        <span aria-hidden="true">▷ </span><bdi>{word.term}</bdi>
      </button>)}
      {verse && <button type="button" className="sheet-audio-verse"
        onClick={() => void play('verse', makeVerseScore(verse.letters))} disabled={!verse.letters.trim()}>
        Oír letras · {verse.label}
      </button>}
      <button type="button" className="sheet-audio-genesis" onClick={() => void play('genesis', createGenesis324Score())}>
        Escuchar Génesis 3:24
      </button>
    </div>
    <p>Las letras se convierten en notas. Génesis 3:24 es una interpretación de los <a href={GENESIS_3_24_SOURCE} target="_blank" rel="noreferrer">signos de cantilación</a>, no una partitura antigua.</p>
    {message && <p role="alert">{message}</p>}
  </section>
}
