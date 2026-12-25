import { executeRun, verifyBook } from './library'
import type { Book, Run, Update } from './library'

async function load(book: Book) {
  const response = await fetch('/library/' + book.id + '.txt', { credentials: 'omit' })
  if (!response.ok) throw new Error('No se pudo abrir ' + book.title + '.')
  return verifyBook(book, new Uint8Array(await response.arrayBuffer()))
}

function notify(update: Update) {
  self.postMessage(update)
}

self.onmessage = async ({ data }: MessageEvent<Run>) => {
  try {
    const rows = await executeRun(data, load, progress => notify({ progress }))
    notify({ rows })
  } catch (error) {
    notify({ error: error instanceof Error ? error.message : 'No se pudo completar el análisis.' })
  }
}
