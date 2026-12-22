import { useEffect, useRef } from 'react'
import { cyclePalette } from './light'

type Props = { art: string; scene: number; play: boolean; alt?: string }

export default function SceneLight({ art, scene, play, alt }: Props) {
  const source = useRef<HTMLImageElement>(null)
  const surface = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    if (!play) return
    const photo = source.current!
    const canvas = surface.current!
    const ctx = canvas.getContext('2d', { willReadFrequently: true })
    if (!ctx) return
    let visible = false
    let timer: number | undefined
    const observer = new IntersectionObserver(entries => {
      visible = entries[0].isIntersecting
      sync()
    })
    let paint: (() => void) | undefined
    function stop() {
      window.clearInterval(timer)
      timer = undefined
    }
    function sync() {
      if (!visible || document.hidden) return stop()
      if (timer !== undefined || !photo.naturalWidth) return
      if (!paint) paint = prepare(ctx!)
      paint()
      timer = window.setInterval(paint, 80)
    }
    function prepare(ctx: CanvasRenderingContext2D) {
      const w = canvas.width, h = canvas.height
      ctx.drawImage(photo, 0, 0, w, h)
      const cycle = cyclePalette(ctx.getImageData(0, 0, w, h).data, w, scene)
      const out = ctx.createImageData(w, h)
      let step = 0
      return () => {
        cycle(out.data, step++)
        ctx.putImageData(out, 0, 0)
      }
    }
    observer.observe(canvas)
    photo.addEventListener('load', sync)
    document.addEventListener('visibilitychange', sync)
    return () => {
      stop()
      observer.disconnect()
      photo.removeEventListener('load', sync)
      document.removeEventListener('visibilitychange', sync)
    }
  }, [art, play, scene])
  const layer = alt ? 'film-still' : 'film-art'
  return <>
    <img ref={source} className={layer} src={art} alt={alt ?? ''} width="1672" height="941"
      loading={alt ? 'lazy' : 'eager'} fetchPriority={alt ? 'auto' : 'high'} />
    <canvas ref={surface} aria-hidden="true" className={layer + ' film-light'} width="640" height="360" />
  </>
}
