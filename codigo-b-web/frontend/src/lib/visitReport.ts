export type VisitSource = 'youtube' | 'google' | 'direct' | 'other'

export interface VisitPoint {
  date: string
  count: number
}

export interface VisitBreakdown {
  label: string
  count: number
}

export interface RecentVisit {
  at: number
  network: string
  country: string
  source: VisitSource | string
  browser: string
  device: string
}

export interface VisitReport {
  today: number
  week: number
  month: number
  active: number
  daily: VisitPoint[]
  countries: VisitBreakdown[]
  sources: VisitBreakdown[]
  devices: VisitBreakdown[]
  browsers: VisitBreakdown[]
  recent: RecentVisit[]
}

const SOURCE_LABELS: Record<VisitSource, string> = {
  youtube: 'YouTube',
  google: 'Google',
  direct: 'Acceso directo',
  other: 'Otro',
}

export function completeDaily(points: VisitPoint[], today = new Date()): VisitPoint[] {
  const values = new Map(points.map(point => [point.date, Math.max(0, Number(point.count) || 0)]))
  const end = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate()))
  return Array.from({ length: 30 }, (_, offset) => {
    const date = new Date(end)
    date.setUTCDate(end.getUTCDate() - (29 - offset))
    const key = date.toISOString().slice(0, 10)
    return { date: key, count: values.get(key) ?? 0 }
  })
}

export function countryLabel(code: string): string {
  const normalized = code.trim().toUpperCase()
  if (!normalized || normalized === 'ZZ') return 'Desconocido'
  try {
    return new Intl.DisplayNames(['es'], { type: 'region' }).of(normalized) ?? normalized
  } catch {
    return normalized
  }
}

export function sourceLabel(source: string): string {
  return SOURCE_LABELS[source as VisitSource] ?? SOURCE_LABELS.other
}

export function chartMax(points: VisitPoint[]): number {
  return Math.max(1, ...points.map(point => point.count))
}

export function maskNetwork(network: string): string {
  const value = network.trim()
  const ipv4 = value.match(/^(\d{1,3}\.\d{1,3})\.(?:\d{1,3}\.)?\d{1,3}(\/\d+)?$/)
  if (ipv4) return `${ipv4[1]}.•••.•••${ipv4[2] ?? ''}`
  if (value.includes(':')) return `${value.split(':').slice(0, 2).join(':')}:•••`
  return value || 'Oculta'
}
