import {
  createHistoryEntry, historyId, isHistoryEntry, localHistoryStorage, readHistory,
  type HistoryEntry, type HistorySnapshot,
} from './history.ts'
import type { SearchFormData } from '../store.ts'
import { validScan, type ScanPage } from './discovery.ts'
import { journalPersistenceEnabled } from './consent.ts'

const DATABASE_NAME = 'codigo-b-history'
const DATABASE_VERSION = 2
const SCANS = 'discoveries'
const RECORDS_STORE = 'records'
const META_STORE = 'meta'
const MIGRATION_KEY = 'legacy-history-v1'
const CHANGE_EVENT = 'codigo-b-history'

export type AttemptStatus = 'pending' | 'cancelled' | 'failed'

interface AttemptRecord {
  id: string
  kind: 'attempt'
  status: AttemptStatus
  form: SearchFormData
  savedAt: string
  message?: string
}

interface CompletedRecord extends HistoryEntry {
  kind?: 'completed'
}

export type JournalRecord = CompletedRecord | AttemptRecord

const fallbackRecords = new Map<string, JournalRecord>()
const fallbackPages = new Map<string, ScanPage>()
let fallbackMigrated = false

function runId(snapshot: HistorySnapshot): string {
  const suffix = typeof crypto !== 'undefined' && 'randomUUID' in crypto
    ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(36).slice(2)}`
  return `${historyId(snapshot.form)}:${snapshot.savedAt}:${suffix}`
}

export function createRun(snapshot: HistorySnapshot): HistoryEntry {
  return createHistoryEntry(snapshot, runId(snapshot))
}

export function notifyHistoryChange(): void {
  if (typeof window !== 'undefined') window.dispatchEvent(new Event(CHANGE_EVENT))
}

export async function listEntries(): Promise<HistoryEntry[]> {
  const records = await listRecords()
  return records.filter(isCompletedRecord).sort((left, right) => right.savedAt.localeCompare(left.savedAt))
}

export async function listActivity(): Promise<JournalRecord[]> {
  return (await listRecords()).sort((left, right) => right.savedAt.localeCompare(left.savedAt))
}

export async function getEntry(id: string): Promise<HistoryEntry | undefined> {
  const record = await getRecord(id)
  return isCompletedRecord(record) ? record : undefined
}

/** Reads and writes in one readwrite transaction so delayed UI work cannot overwrite newer fields. */
export async function updateEntry(id: string, edit: (entry: HistoryEntry) => HistoryEntry): Promise<void> {
  const database = await openDatabase()
  if (!database) {
    const current = fallbackRecords.get(id)
    if (!isCompletedRecord(current)) throw new Error('Registro no disponible.')
    const updated = edit(current)
    if (!isCompletedRecord(updated) || updated.id !== id) throw new Error('La actualización del historial no es válida.')
    fallbackRecords.set(id, updated)
    return
  }
  await migrateLegacy(database)
  await new Promise<void>((resolve, reject) => {
    const transaction = database.transaction(RECORDS_STORE, 'readwrite')
    const store = transaction.objectStore(RECORDS_STORE)
    const request = store.get(id)
    request.onerror = () => reject(request.error ?? new Error('No se pudo leer el historial.'))
    request.onsuccess = () => {
      if (!isCompletedRecord(request.result)) { transaction.abort(); return }
      const updated = edit(request.result)
      if (updated === request.result) return
      if (!isCompletedRecord(updated) || updated.id !== id) {
        transaction.abort()
        reject(new Error('La actualización del historial no es válida.'))
        return
      }
      store.put(updated)
    }
    transaction.oncomplete = () => resolve()
    transaction.onerror = () => reject(transaction.error ?? new Error('No se pudo guardar el historial.'))
    transaction.onabort = () => reject(transaction.error ?? new Error('No se pudo guardar el historial.'))
  })
}

export async function saveEntry(entry: HistoryEntry): Promise<void> {
  if (!isCompletedRecord(entry)) throw new Error('La búsqueda no se puede archivar.')
  await putRecord(entry)
}

export async function recordAttempt(form: SearchFormData, status: AttemptStatus, message?: string): Promise<string> {
  const entry: AttemptRecord = {
    id: `${historyId(form)}:attempt:${new Date().toISOString()}:${Math.random().toString(36).slice(2)}`,
    kind: 'attempt', status, form, savedAt: new Date().toISOString(), ...(message ? { message } : {}),
  }
  await putRecord(entry)
  return entry.id
}

export function beginRun(form: SearchFormData) {
  return recordAttempt(form, 'pending')
}

export async function finishRun(id: string, outcome: HistoryEntry | 'cancelled' | 'failed', message?: string) {
  const finish = (previous: JournalRecord | undefined): JournalRecord => {
    if (previous?.kind !== 'attempt' || previous.status !== 'pending') throw new Error('La consulta ya no está pendiente.')
    if (typeof outcome === 'string') return { ...previous, status: outcome, message }
    if (!isCompletedRecord(outcome) || outcome.id !== id) throw new Error('La consulta no coincide.')
    return outcome
  }
  const database = await openDatabase()
  if (!database) {
    fallbackRecords.set(id, finish(fallbackRecords.get(id)))
    return
  }
  await transactionDone(database, RECORDS_STORE, 'readwrite', store => {
    const current = store.get(id)
    current.onsuccess = () => {
      try { store.put(finish(current.result)) } catch { store.transaction.abort() }
    }
  })
}

export function exportArchive(records: JournalRecord[], scans: ScanPage[] = []): string {
  return JSON.stringify({ version: 1, exportedAt: new Date().toISOString(), entries: records, scans })
}

/** Read both stores from the same snapshot, even while another tab is importing. */
export async function backupArchive(): Promise<string> {
  const database = await openDatabase()
  if (!database) {
    if (journalPersistenceEnabled()) await migrateFallback()
    return exportArchive([...fallbackRecords.values()], [...fallbackPages.values()])
  }
  await migrateLegacy(database)
  const snapshot = await new Promise<{ records: JournalRecord[]; scans: ScanPage[] }>((resolve, reject) => {
    const transaction = database.transaction([RECORDS_STORE, SCANS], 'readonly')
    const records = transaction.objectStore(RECORDS_STORE).getAll()
    const scans = transaction.objectStore(SCANS).getAll()
    transaction.oncomplete = () => resolve({ records: records.result, scans: scans.result })
    transaction.onabort = () => reject(transaction.error ?? new Error('No se pudo leer el archivo completo.'))
  })
  return exportArchive(snapshot.records, snapshot.scans)
}

function pageKey(scan: ScanPage) {
  return JSON.stringify([scan.run, scan.page, scan.mode, scan.minimum])
}

export async function saveScan(scan: ScanPage) {
  const key = pageKey(scan)
  const enrich = (current?: ScanPage): ScanPage => {
    if (!current) return scan
    if (current.suggestions || !scan.suggestions) return current
    return { ...current, suggestions: scan.suggestions, terms: scan.terms }
  }
  const database = await openDatabase()
  if (!database) { fallbackPages.set(key, enrich(fallbackPages.get(key))); return }
  await transactionDone(database, SCANS, 'readwrite', store => {
    const request = store.get(key)
    request.onsuccess = () => {
      const next = enrich(request.result)
      if (next !== request.result) store.put(next, key)
    }
  })
}

export async function readScans(run?: string): Promise<ScanPage[]> {
  const database = await openDatabase()
  if (!database) return [...fallbackPages.values()].filter(scan => !run || scan.run === run)
  return new Promise((resolve, reject) => {
    const store = database.transaction(SCANS).objectStore(SCANS)
    const request = run ? store.index('run').getAll(run) : store.getAll()
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error)
  })
}

export async function importArchive(serialized: string): Promise<number> {
  let data: unknown
  try { data = JSON.parse(serialized) } catch { throw new Error('El archivo de respaldo no es JSON válido.') }
  const { version, entries, scans = [] } = (data ?? {}) as { version?: number; entries?: unknown[]; scans?: unknown[] }
  if (version !== 1 || !Array.isArray(entries) || !entries.length || !entries.every(isJournalRecord))
    throw new Error('El respaldo contiene búsquedas no válidas. No se cambió el archivo local.')
  const counts = new Map(entries.map(e => [e.id, isCompletedRecord(e) ? e.response.results.length : 0]))
  if (counts.size !== entries.length || !Array.isArray(scans) ||
    !scans.every((scan): scan is ScanPage => validScan(scan, counts.get((scan as ScanPage)?.run) ?? 0))
    || new Set(scans.map(pageKey)).size !== scans.length) throw new Error('Respaldo con registros duplicados o matrices no válidas.')
  const database = await openDatabase()
  if (!database) {
    if (journalPersistenceEnabled()) await migrateFallback()
    appendBackup(entries, scans, new Set(fallbackRecords.keys()),
      item => fallbackRecords.set(item.id, item), scan => fallbackPages.set(pageKey(scan), scan))
  } else {
    await migrateLegacy(database)
    await new Promise<void>((resolve, reject) => {
      const transaction = database.transaction([RECORDS_STORE, SCANS], 'readwrite')
      const store = transaction.objectStore(RECORDS_STORE)
      const keys = store.getAllKeys()
      keys.onsuccess = () => appendBackup(entries, scans, new Set(keys.result.map(String)),
        item => store.add(item), scan => transaction.objectStore(SCANS).add(scan, pageKey(scan)))
      transaction.oncomplete = () => resolve()
      transaction.onabort = () => reject(new Error('No se pudo restaurar la copia completa. No se modificó el historial.'))
    })
  }
  return entries.length
}

async function listRecords(): Promise<JournalRecord[]> {
  const database = await openDatabase()
  if (!database) {
    if (journalPersistenceEnabled()) await migrateFallback()
    return [...fallbackRecords.values()]
  }
  await migrateLegacy(database)
  return readAll(database)
}

async function getRecord(id: string): Promise<JournalRecord | undefined> {
  const database = await openDatabase()
  if (!database) {
    if (journalPersistenceEnabled()) await migrateFallback()
    return fallbackRecords.get(id)
  }
  await migrateLegacy(database)
  return new Promise(resolve => {
    const request = database.transaction(RECORDS_STORE).objectStore(RECORDS_STORE).get(id)
    request.onsuccess = () => resolve(isJournalRecord(request.result) ? request.result : undefined)
    request.onerror = () => resolve(undefined)
  })
}

async function putRecord(record: JournalRecord): Promise<void> {
  const database = await openDatabase()
  if (!database) {
    if (journalPersistenceEnabled()) await migrateFallback()
    if (fallbackRecords.has(record.id)) throw new Error('Identificador de búsqueda repetido.')
    fallbackRecords.set(record.id, record)
    return
  }
  await migrateLegacy(database)
  await transactionDone(database, RECORDS_STORE, 'readwrite', store => store.add(record))
}

function appendBackup(entries: JournalRecord[], scans: ScanPage[], ids: Set<string>,
  add: (entry: JournalRecord) => void, addScan: (scan: ScanPage) => void) {
  const renamed = new Map<string, string>()
  for (const entry of entries) {
    const id = uniqueId(entry.id, candidate => ids.has(candidate))
    ids.add(id)
    renamed.set(entry.id, id)
    add({ ...entry, id })
  }
  for (const scan of scans) addScan({ ...scan, run: renamed.get(scan.run)! })
}

function uniqueId(id: string, exists: (candidate: string) => boolean): string {
  let candidate = id
  let version = 2
  while (exists(candidate)) candidate = `${id}:import-${version++}`
  return candidate
}

function isCompletedRecord(value: unknown): value is CompletedRecord {
  return isHistoryEntry(value) && (value as { kind?: unknown }).kind !== 'attempt'
}

function isJournalRecord(value: unknown): value is JournalRecord {
  if (isCompletedRecord(value)) return true
  if (!value || typeof value !== 'object') return false
  const attempt = value as Partial<AttemptRecord>
  return attempt.kind === 'attempt' && (attempt.status === 'pending' || attempt.status === 'cancelled' || attempt.status === 'failed')
    && typeof attempt.id === 'string' && typeof attempt.savedAt === 'string' && typeof attempt.form?.pattern === 'string'
    && (attempt.message === undefined || typeof attempt.message === 'string')
}

async function migrateFallback(): Promise<void> {
  if (fallbackMigrated) return
  fallbackMigrated = true
  for (const entry of readHistory(localHistoryStorage())) {
    const id = uniqueId(entry.id, candidate => fallbackRecords.has(candidate))
    fallbackRecords.set(id, { ...entry, id })
  }
}

let connection: Promise<IDBDatabase> | undefined

async function openDatabase(): Promise<IDBDatabase | null> {
  // Before opt-in, keep the journal in memory and do not migrate localStorage.
  if (!journalPersistenceEnabled()) return null
  if (typeof indexedDB === 'undefined') {
    if (typeof window !== 'undefined') throw new Error('Este navegador no permite guardar el archivo local (IndexedDB).')
    return null
  }
  connection ??= new Promise<IDBDatabase>((resolve, reject) => {
    const request = indexedDB.open(DATABASE_NAME, DATABASE_VERSION)
    request.onupgradeneeded = () => {
      const database = request.result
      if (!database.objectStoreNames.contains(RECORDS_STORE)) database.createObjectStore(RECORDS_STORE, { keyPath: 'id' })
      if (!database.objectStoreNames.contains(META_STORE)) database.createObjectStore(META_STORE)
      if (!database.objectStoreNames.contains(SCANS)) database.createObjectStore(SCANS).createIndex('run', 'run')
    }
    request.onsuccess = () => {
      request.result.onversionchange = () => { request.result.close(); connection = undefined }
      resolve(request.result)
    }
    request.onblocked = () => reject(new Error('Cierra otras pestañas de Código B para actualizar el historial.'))
    request.onerror = () => reject(request.error ?? new Error('No se pudo abrir el archivo local.'))
  })
  try { return await connection } catch (error) { connection = undefined; throw error }
}

let migrated = false
async function migrateLegacy(database: IDBDatabase): Promise<void> {
  if (migrated) return
  const storage = localHistoryStorage()
  const records = readHistory(storage)
  await new Promise<void>((resolve, reject) => {
    const transaction = database.transaction([RECORDS_STORE, META_STORE], 'readwrite')
    const store = transaction.objectStore(RECORDS_STORE)
    const meta = transaction.objectStore(META_STORE)
    const request = meta.get(MIGRATION_KEY)
    request.onsuccess = () => {
      if (request.result || !storage) return
      const keys = store.getAllKeys()
      keys.onsuccess = () => {
        appendBackup(records, [], new Set(keys.result.map(String)), entry => store.add(entry), () => {})
        meta.put(true, MIGRATION_KEY)
      }
    }
    transaction.oncomplete = () => resolve()
    transaction.onabort = () => reject(new Error('No se pudo migrar el historial anterior.'))
    transaction.onerror = () => reject(transaction.error ?? new Error('No se pudo migrar el historial anterior.'))
  })
  migrated = true
}

function readAll(database: IDBDatabase): Promise<JournalRecord[]> {
  return new Promise((resolve, reject) => {
    const request = database.transaction(RECORDS_STORE).objectStore(RECORDS_STORE).getAll()
    request.onsuccess = () => resolve(request.result.filter(isJournalRecord))
    request.onerror = () => reject(request.error)
  })
}

function transactionDone(database: IDBDatabase, storeName: string, mode: IDBTransactionMode, work: (store: IDBObjectStore) => void): Promise<void> {
  return new Promise((resolve, reject) => {
    const transaction = database.transaction(storeName, mode)
    work(transaction.objectStore(storeName))
    transaction.oncomplete = () => resolve()
    transaction.onerror = () => reject(transaction.error ?? new Error('No se pudo guardar el historial.'))
    transaction.onabort = () => reject(transaction.error ?? new Error('No se pudo guardar el historial.'))
  })
}
