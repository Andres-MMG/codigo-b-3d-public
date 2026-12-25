import { compareText } from './compareEngine.ts'
import type { CompareQuery, CompareResult } from './compareEngine.ts'

export type Alphabet = 'he' | 'en'
export interface Book {
  id: string
  title: string
  lang: Alphabet
  length: number
  role: 'study' | 'control' | 'local'
  edition: string
  source?: string
  sha256: string
  text?: string
}

const titles: Record<string, string> = {
  'torah-wlc': 'Pentateuco · WLC', isaiah: 'Isaías', joshua: 'Josué', judges: 'Jueces',
  psalms: 'Salmos', proverbs: 'Proverbios', gita: 'Bhagavad-gītā',
  dhammapada: 'Dhammapada', 'moby-dick': 'Moby-Dick',
}

export function parseCatalog(data: unknown): Book[] {
  const invalid = new Error('El catálogo de ediciones no es válido.')
  if (!Array.isArray(data) || data.length !== Object.keys(titles).length) throw invalid
  return Object.entries(titles).map(([id, title]) => {
    const item = data.find(entry => entry?.id === id)
    const role = id === 'moby-dick' ? 'control' : 'study'
    const lang = ['gita', 'dhammapada', 'moby-dick'].includes(id) ? 'en' : 'he'
    if (!item || item.role !== role || item.lang !== lang || !Number.isInteger(item.length)
      || item.length < 3 || item.length > 1_500_000 || !/^[a-f0-9]{64}$/.test(item.sha256)
      || !/^https:\/\/(github\.com|raw\.githubusercontent\.com|www\.gutenberg\.org)\//.test(item.source)) throw invalid
    return { id, title, role, lang, length: item.length, sha256: item.sha256,
      edition: item.edition, source: item.source }
  })
}

async function digest(bytes: Uint8Array<ArrayBuffer>) {
  if (!globalThis.crypto?.subtle) throw new Error('Para verificar los textos, abre la aplicación en localhost o HTTPS.')
  const hash = await crypto.subtle.digest('SHA-256', bytes)
  return Array.from(new Uint8Array(hash), byte => byte.toString(16).padStart(2, '0')).join('')
}

export async function verifyBook(book: Book, bytes: Uint8Array<ArrayBuffer>) {
  const text = new TextDecoder().decode(bytes)
  if (text.length !== book.length || await digest(bytes) !== book.sha256)
    throw new Error('Error de integridad: ' + book.title + '. Actualiza la biblioteca.')
  return text
}

const finals: Record<string, string> = { ך: 'כ', ם: 'מ', ן: 'נ', ף: 'פ', ץ: 'צ' }

function letters(input: string) {
  const cleaned = input.normalize('NFKD').replace(/[^\p{L}]/gu, '')
  if (/^[א-ת]+$/.test(cleaned))
    return { lang: 'he' as const, text: cleaned.replace(/[ךםןףץ]/g, letter => finals[letter]) }
  if (/^[a-zA-Z]*$/.test(cleaned)) return { lang: 'en' as const, text: cleaned.toUpperCase() }
  throw new Error('Usa un solo alfabeto: hebreo o latino (A–Z).')
}

const originalHash = '5841a81f12f5ec17bcd84a3d1858241cd298ddc78a2ac2386bdcb58e2e5da0ae'

export async function readLocal(file: File): Promise<Book> {
  const original = /^penta\.h$/i.test(file.name)
  if (!original && !/\.txt$/i.test(file.name)) throw new Error('Selecciona un archivo TXT o PENTA.H.')
  if (file.size > 5 * 1024 * 1024) throw new Error('El archivo supera los 5 MiB.')
  const bytes = new Uint8Array(await file.arrayBuffer())
  const sha256 = await digest(bytes)
  if (original && sha256 !== originalHash) throw new Error('El archivo no coincide con el PENTA.H original.')
  let body: string
  try {
    body = new TextDecoder(original ? 'windows-1255' : 'utf-8', { fatal: true }).decode(bytes)
  } catch {
    throw new Error('No se pudo leer el texto. Guarda el TXT en UTF-8.')
  }
  if (body.includes('\0')) throw new Error('El archivo no es texto plano.')
  const header = /^\*{3}\s*START OF (?:THE|THIS) PROJECT GUTENBERG[^\n]*$/im.exec(body)
  if (header) body = body.slice(header.index + header[0].length).split(/^\*{3}\s*END OF (?:THE|THIS) PROJECT GUTENBERG/im)[0]
  const { lang, text } = letters(body)
  if (text.length < 3 || text.length > 1_500_000) throw new Error('Se requieren entre 3 y 1.500.000 letras.')
  return { id: 'local-' + sha256, sha256, lang, text, length: text.length, role: 'local',
    title: original ? 'Pentateuco · original' : file.name, edition: original ? 'PENTA.H verificado' : 'TXT local' }
}

export function createRun(selection: Book[], query: CompareQuery, equal: boolean) {
  if (!selection.length) throw new Error('Selecciona al menos un texto.')
  const normalized = letters(query.term)
  if (selection.some(book => book.lang !== normalized.lang)) throw new Error('El término y los textos deben usar el mismo alfabeto.')
  if (normalized.text.length < 3 || normalized.text.length > 25) throw new Error('Escribe entre 3 y 25 letras.')
  const { minSkip, maxSkip, trials, seed } = query
  const width = maxSkip - minSkip + 1
  if (![minSkip, maxSkip].every(Number.isInteger) || minSkip < 1 || maxSkip > 10_000 || width < 1 || width > 200)
    throw new Error('Elige de 1 a 200 saltos consecutivos entre 1 y 10.000.')
  if (!Number.isInteger(trials) || trials < 0 || trials > 99 || !Number.isInteger(seed))
    throw new Error('Revisa el número de mezclas y la semilla.')
  const books = [...selection].sort((a, b) => Number(a.role === 'control') - Number(b.role === 'control'))
  const prefix = equal ? Math.min(...books.map(b => b.length)) : undefined
  const total = books.reduce((sum, book) => sum + (prefix ?? book.length), 0)
  if (total * width * (trials + 1) > 800_000_000)
    throw new Error('La consulta supera el límite de cálculo. Reduce el intervalo, los textos o las mezclas.')
  return { books, query: { ...query, term: normalized.text }, prefix }
}

export type Run = ReturnType<typeof createRun>
export type Row = Pick<Book, 'id' | 'title' | 'length' | 'role' | 'sha256'> & CompareResult
export type Update = { progress: string } | { rows: Row[] } | { error: string }

export async function executeRun(run: Run, load: (book: Book) => Promise<string>, progress: (title: string) => void) {
  const rows: Row[] = []
  for (const book of run.books) {
    progress(book.title)
    const { id, title, role, sha256 } = book
    const text = (book.text ?? await load(book)).slice(0, run.prefix)
    rows.push({ id, title, role, sha256, length: text.length, ...await compareText(text, run.query) })
  }
  return rows
}

export function summarize({ count, opportunities, controls }: Pick<CompareResult, 'count' | 'opportunities' | 'controls'>) {
  const n = controls.length
  return {
    rate: opportunities ? count * 1_000_000 / opportunities : null,
    mean: n && opportunities ? controls.reduce((a, b) => a + b, 0) / n : null,
    tail: n && opportunities ? (1 + controls.filter(value => value >= count).length) / (n + 1) : null,
  }
}
