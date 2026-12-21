import { useEffect, useState } from 'react'
import type { Readings } from './autoDiscovery'

let catalog: Promise<Readings> | undefined

async function getReadings(): Promise<Readings> {
  const response = await fetch(`${import.meta.env.VITE_API_BASE_URL ?? ''}/api/v1/search/readings`, { cache: 'no-store' })
  if (!response.ok) throw new Error('No se pudieron actualizar las lecturas.')
  const value = await response.json()
  if (!value?.glosses || !value?.fragments) throw new Error('Catálogo no disponible.')
  return value
}

// One catalog per app load. Never send saved queries or the user's archive to the server.
export function useReadings() {
  const [readings, setReadings] = useState<Readings | null>(null)
  const [failed, setFailed] = useState(false)
  useEffect(() => {
    let live = true
    catalog ??= getReadings().catch(error => { catalog = undefined; throw error })
    void catalog.then(value => { if (live) setReadings(value) })
      .catch(() => { if (live) setFailed(true) })
    return () => { live = false }
  }, [])
  return { readings, failed }
}
