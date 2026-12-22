import { useEffect, useRef } from 'react'
import { cyclePalette } from './light'

export default function Light({ art, scene, play }: { art: string; scene: number; play: boolean }) {
  const source = useRef<HTMLImageElement>(null)
  const surface = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    if (!play) return
    const photo = source.current!
    const canvas = surface.current!
    const ctx = canvas.getContext('2d', { willReadFrequently: true })
    if (!ctx) return
    let disposed = false
    let timer: number | undefined
    const observer = new IntersectionObserver(entries => {
      if (entries[0].isIntersecting && !document.hidden) start()
      else stop()
    })
    let paint: (() => void) | undefined
    function stop() {
      window.clearInterval(timer)
      timer = undefined
    }
    function start() {
      if (paint && timer === undefined) timer = window.setInterval(paint, 80)
    }
    function visibility() {
      if (document.hidden) stop()
      else if (canvas.getBoundingClientRect().bottom > 0) start()
    }
    photo.decode().then(() => {
      if (disposed) return
      const w = canvas.width, h = canvas.height
      ctx.drawImage(photo, 0, 0, w, h)
      const cycle = cyclePalette(ctx.getImageData(0, 0, w, h).data, w, scene)
      const out = ctx.createImageData(w, h)
      let step = 0
      paint = () => {
        cycle(out.data, step++)
        ctx.putImageData(out, 0, 0)
      }
      paint()
      observer.observe(canvas)
      document.addEventListener('visibilitychange', visibility)
    }).catch(() => ctx.clearRect(0, 0, canvas.width, canvas.height))
    return () => {
      disposed = true
      stop()
      observer.disconnect()
      document.removeEventListener('visibilitychange', visibility)
    }
  }, [play, scene])
  return <>
    <img ref={source} className="film-art" src={art} fetchPriority="high" alt="" />
    <canvas ref={surface} aria-hidden="true" className="film-art film-light" width="640" height="360" />
  </>
}
