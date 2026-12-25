import { useEffect, useImperativeHandle, useRef, useState, type Ref } from 'react'
import { useStore, type SearchFormData } from '../store'
import { searchEls } from '../lib/api'
import { searchWorkspaceStatus } from '../lib/workspace'
import { beginRun, createRun, finishRun, notifyHistoryChange, recordAttempt, saveEntry } from '../lib/journal'
import { INITIAL_FORM, resolveShortcut, type PrimarySearch, type SearchShortcut } from '../lib/searchExamples'
import { searchAccessIssue, type SearchAccessIssue } from '../lib/searchAccess'
import './searchAccess.css'

export default function SearchForm({ quickSearch, repeat }: {
  quickSearch?: Ref<PrimarySearch>; repeat?: Ref<(form: SearchFormData, term?: string) => void>
}) {
  const [formData, setFormData] = useState<SearchFormData>(INITIAL_FORM)
  const [submittedForm, setSubmittedForm] = useState<SearchFormData | null>(null)
  const [cancelled, setCancelled] = useState(false)
  const [historyWarning, setHistoryWarning] = useState<string | null>(null)
  const [formIssue, setFormIssue] = useState<SearchAccessIssue | null>(null)
  const requestController = useRef<AbortController | null>(null)
  const pendingForm = useRef<SearchFormData | null>(null)
  const formIssueRef = useRef<HTMLDivElement>(null)
  const patternRef = useRef<HTMLInputElement>(null)
  const { isLoading, error, setSearchResponse, setIsLoading, setError, restoredForm, consumeRestoredForm, activateHistory } = useStore()
  const status = searchWorkspaceStatus(formData, submittedForm, isLoading, cancelled)
  useEffect(() => () => requestController.current?.abort(), [])
  useEffect(() => { if (formIssue || error) formIssueRef.current?.focus() }, [formIssue, error])
  useEffect(() => {
    if (!restoredForm) return
    requestController.current?.abort()
    setHistoryWarning(null)
    setFormIssue(null)
    setFormData(restoredForm)
    setSubmittedForm(restoredForm)
    setCancelled(false)
    consumeRestoredForm()
  }, [restoredForm, consumeRestoredForm])
  const handleChange = <K extends keyof SearchFormData>(field: K, value: SearchFormData[K]) => {
    setCancelled(false)
    setHistoryWarning(null)
    setFormIssue(null)
    setError(null)
    setFormData(previous => ({ ...previous, [field]: value }))
  }
  const submit = async (formData: SearchFormData, suggestedTerm = '', focusSheet = 1) => {
    const accessIssue = searchAccessIssue(formData)
    if (accessIssue) {
      setFormIssue(accessIssue)
      setError(accessIssue.message)
      return
    }
    requestController.current?.abort()
    setCancelled(false)
    setHistoryWarning(null)
    setFormIssue(null)
    const controller = new AbortController()
    const version = useStore.getState().responseVersion
    const stale = () => controller.signal.aborted || useStore.getState().responseVersion !== version
    requestController.current = controller
    pendingForm.current = formData
    setIsLoading(true)
    setError(null)
    let runId: string | undefined
    try {
      try {
        runId = await beginRun(formData)
        notifyHistoryChange()
      } catch { setHistoryWarning('No se pudo iniciar el guardado. Se volverá a intentar al finalizar.') }
      if (stale()) {
        await logAttempt(formData, 'cancelled', undefined, runId)
        return
      }
      const response = await searchEls(formData, controller.signal)
      if (stale()) {
        await logAttempt(formData, 'cancelled', undefined, runId)
        return
      }
      pendingForm.current = null
      setSearchResponse(response, suggestedTerm, formData)
      const selectedResultIndex = response.results[focusSheet - 1] ? focusSheet - 1 : 0
      if (selectedResultIndex) useStore.getState().selectResult(selectedResultIndex)
      setSubmittedForm(formData)
      const entry = createRun({
        form: formData, response, selectedResultIndex, savedAt: new Date().toISOString(),
      })
      try {
        if (runId) await finishRun(runId, { ...entry, id: runId })
        else await saveEntry(entry)
        notifyHistoryChange()
        if (useStore.getState().searchResponse !== response) return
        setHistoryWarning(null)
        activateHistory(runId ?? entry.id)
      } catch {
        setHistoryWarning('No se pudo guardar esta búsqueda en el archivo local. Tus resultados siguen disponibles.')
      }
    } catch (error) {
      if (stale()) {
        void logAttempt(formData, 'cancelled', undefined, runId)
        return
      }
      const message = error instanceof Error ? error.message : 'Error inesperado en la búsqueda.'
      void logAttempt(formData, 'failed', message, runId)
      setError(message)
    } finally {
      if (requestController.current === controller) {
        requestController.current = null
        pendingForm.current = null
        setIsLoading(false)
      }
    }
  }
  // Both views submit through the same controller, version guard and journal.
  useImperativeHandle(repeat, () => (form: SearchFormData, term = '') => {
    if (isLoading) return
    setFormData(form)
    void submit(form, term)
  })
  useImperativeHandle(quickSearch, () => (shortcut: SearchShortcut) => {
    const { form, associatedTerm } = resolveShortcut(shortcut)
    if (isLoading || !form.pattern) return
    setFormData(form)
    void submit(form, associatedTerm, typeof shortcut !== 'string' && 'sheet' in shortcut ? shortcut.sheet : 1)
  })
  async function logAttempt(form: SearchFormData, state: 'cancelled' | 'failed', message?: string, runId?: string) {
    try {
      if (runId) await finishRun(runId, state, message)
      else await recordAttempt(form, state, message)
      notifyHistoryChange()
    } catch {
      setHistoryWarning('No se pudo guardar este intento. Revisa el almacenamiento del navegador.')
    }
  }
  const cancelSearch = () => {
    if (!pendingForm.current) return
    setCancelled(true)
    requestController.current?.abort()
  }
  const startExample = () => {
    const { form, associatedTerm } = resolveShortcut('BITCOIN')
    setFormData(form)
    void submit(form, associatedTerm)
  }

  return (
    <div className="search-panel">
      <h2>Búsqueda principal</h2>
      <p className="search-orientation">De 3 a 25 letras procesadas. Un salto de 1 busca letras contiguas; valores mayores aumentan la separación. Latino es una transcripción, no una traducción.</p>
      <button type="button" className="search-example" onClick={startExample} disabled={isLoading}>
          Probar ejemplo: BITCOIN · Latino
      </button>
      <form onSubmit={event => { event.preventDefault(); void submit(formData) }} className="space-y-4" aria-busy={isLoading}>
        <div>
          <label htmlFor="pattern" className="block text-sm font-medium mb-2">Término a buscar</label>
          <input ref={patternRef} id="pattern" type="text" value={formData.pattern} maxLength={100}
            onChange={event => handleChange('pattern', event.target.value)}
            className="w-full p-3 border border-gray-300 rounded-lg"
            placeholder="Ejemplo hebreo: בראשית" required dir="auto" aria-invalid={formIssue?.kind === 'alphabet'}
            aria-describedby={formIssue?.kind === 'alphabet' ? 'search-access-issue' : undefined} />
        </div>
        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          <div>
            <label htmlFor="language" className="block text-sm font-medium mb-2">Idioma de entrada</label>
            <select id="language" value={formData.language}
              onChange={event => handleChange('language', event.target.value as SearchFormData['language'])}
              className="w-full p-3 border border-gray-300 rounded-lg">
              <option value="hebrew">Hebreo</option>
              <option value="latin">Latino</option>
            </select>
          </div>
          <div>
            <label htmlFor="mode" className="block text-sm font-medium mb-2">Transformación</label>
            <select id="mode" value={formData.patternMode}
              onChange={event => handleChange('patternMode', event.target.value as SearchFormData['patternMode'])}
              className="w-full p-3 border border-gray-300 rounded-lg">
              <option value="standard">Estándar</option>
              <option value="atbash">Atbash</option>
              <option value="next">Letra siguiente</option>
              <option value="previous">Letra anterior</option>
            </select>
          </div>
          <div>
            <label htmlFor="direction" className="block text-sm font-medium mb-2">Dirección</label>
            <select id="direction" value={formData.direction}
              onChange={event => handleChange('direction', event.target.value as SearchFormData['direction'])}
              className="w-full p-3 border border-gray-300 rounded-lg">
              <option value="forward">Adelante</option>
              <option value="backward">Atrás</option>
              <option value="both">Ambas</option>
            </select>
          </div>
        </div>
        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          <div>
            <label htmlFor="minSkip" className="block text-sm font-medium mb-2">Salto mínimo</label>
            <input id="minSkip" type="number" value={formData.minSkip} min={1} max={10000} required
              onChange={event => handleChange('minSkip', Number(event.target.value))}
              className="w-full p-3 border border-gray-300 rounded-lg" />
          </div>
          <div>
            <label htmlFor="maxSkip" className="block text-sm font-medium mb-2">Salto máximo</label>
            <input id="maxSkip" type="number" value={formData.maxSkip} min={1} max={10000} required
              onChange={event => handleChange('maxSkip', Number(event.target.value))}
              className="w-full p-3 border border-gray-300 rounded-lg" />
          </div>
          <div>
            <label htmlFor="maxResults" className="block text-sm font-medium mb-2">Máximo de registros</label>
            <input id="maxResults" type="number" value={formData.maxResults} min={1} max={10000} required
              onChange={event => handleChange('maxResults', Number(event.target.value))}
              className="w-full p-3 border border-gray-300 rounded-lg" />
          </div>
        </div>
        <p role="status" aria-live="polite" className="text-sm text-slate-700">
          {status === 'loading' && 'Búsqueda en curso…'}
          {status === 'cancelled' && 'Búsqueda cancelada. Puedes iniciar otra consulta.'}
          {status === 'draft' && 'Cambios sin aplicar. Los resultados corresponden a la consulta anterior.'}
          {status === 'completed' && 'Resultados de la consulta visible.'}
          {status === 'ready' && 'Todo el Pentateuco · Hasta 10.000 registros.'}
        </p>
        {(formIssue || error) && <div ref={formIssueRef} id="search-access-issue" className="search-access-issue" role="alert" tabIndex={-1}>
          <p>{formIssue?.message ?? error}</p>
          {formIssue?.switchTo && <button type="button" className="btn-secondary"
            onClick={() => { handleChange('language', formIssue.switchTo!); patternRef.current?.focus() }}>
            Cambiar a {formIssue.switchTo === 'latin' ? 'Latino' : 'Hebreo'}
          </button>}
        </div>}
        {historyWarning && <p role="status" className="text-sm text-amber-900">{historyWarning}</p>}
        <div className="flex gap-4 pt-4">
          <button type="submit" disabled={isLoading} className="btn-primary flex-1 disabled:opacity-50">
            {isLoading ? 'Buscando…' : 'Buscar'}
          </button>
          <button type="button" disabled={isLoading} className="btn-secondary disabled:opacity-50"
            onClick={() => { setFormData(INITIAL_FORM); setCancelled(false); setHistoryWarning(null); setFormIssue(null); setSubmittedForm(null); setSearchResponse(null); setError(null) }}>
            Limpiar
          </button>
          {isLoading && <button type="button" className="btn-secondary" onClick={cancelSearch}>Cancelar</button>}
        </div>
      </form>
    </div>
  )
}
