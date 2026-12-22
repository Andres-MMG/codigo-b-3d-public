import { lazy, Suspense, useEffect, useState } from 'react'
import { isCover } from './film/entry'

const App = lazy(() => import('./App'))
const Cover = lazy(() => import('./film/Cover'))

export default function Entry() {
  const [cover, setCover] = useState(() => isCover(location.hash))
  useEffect(() => {
    document.title = cover ? 'La letra 4.155 · Código B' : 'Código B Web'
    function navigate() {
      const next = isCover(location.hash)
      if (next !== cover) window.scrollTo(0, 0)
      setCover(next)
    }
    window.addEventListener('hashchange', navigate)
    return () => window.removeEventListener('hashchange', navigate)
  }, [cover])

  return <Suspense fallback={<div className="entry-loading" role="status">Código B</div>}>
    {cover ? <Cover /> : <App />}
  </Suspense>
}
