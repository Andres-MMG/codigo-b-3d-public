import { useRef, useState } from 'react'
import { convertDate } from '../lib/hebrewDate'
import './hebrewDate.css'

type Props = {
  label?: string
  onUse?: (term: string, year: number) => void
  disabled?: boolean
  onRange?: (from: string, to: string, evening: boolean) => void
}

export default function HebrewDate({ onUse, disabled, onRange, label = 'Fechas' }: Props) {
  const dialog = useRef<HTMLDialogElement>(null)
  const [date, setDate] = useState('')
  const [until, setUntil] = useState('')
  const invalidRange = until && (until < date || Date.parse(until) - Date.parse(date) >= 366 * 86400000)
  const [evening, setEvening] = useState(false)
  const result = convertDate(date, evening)
  return <>
    <button type="button" className="date-open no-print" disabled={disabled}
      aria-haspopup="dialog" onClick={() => dialog.current?.showModal()}>{label}</button>
    <dialog ref={dialog} className="hebrew-date" aria-label="Conversión de fechas">
      <h2>Conversión de fechas</h2>
      <label>Fecha gregoriana
        <input type="date" min="0001-01-01" max="9999-12-31" value={date} onChange={e => setDate(e.target.value)} />
      </label>
      {onRange && <label>Hasta (opcional)
        <input type="date" min={date || '0001-01-01'} max="9999-12-31" value={until} onChange={e => setUntil(e.target.value)} />
      </label>}
      <label><input type="checkbox" checked={evening} onChange={e => setEvening(e.target.checked)} /> Después de la puesta del sol</label>
      <div role="status">
        {result ? <>
          <strong>{result.day} de {result.month} de {result.year}</strong>
          <p>Año para buscar: <bdi lang="he" dir="rtl">{result.letters || '—'}</bdi> · Sin millares ni puntuación.</p>
          {result.letters.length < 3 && <p>Se necesitan al menos tres letras para buscar el año.</p>}
        </> : date ? 'No se pudo convertir esta fecha en el navegador.' : 'El día del calendario hebreo comienza al atardecer.'}
      </div>
      {!onUse && <p>Abre una matriz y pulsa Fechas para usar el año como término asociado.</p>}
      {onRange && <>
        <p>La búsqueda automática revisa cada día del intervalo (máximo 366 días). Sin fecha final revisa solo el día elegido.</p>
        <p>Busca día, mes y año hebreos juntos en 8 direcciones. También busca los años por separado con salto variable.</p>
        {invalidRange && <p role="alert">Usa un intervalo de 1 a 366 días en orden cronológico.</p>}
      </>}
      <div className="date-actions">
        <button type="button" onClick={() => dialog.current?.close()}>Cerrar</button>
        {onUse && <button type="button" className={onRange ? '' : 'btn-primary'} disabled={disabled || !result || result.letters.length < 3}
          onClick={() => {
            if (!result) return
            onUse(result.letters, result.year)
            dialog.current?.close()
          }}>{onRange ? 'Buscar solo el año inicial' : 'Usar año como asociado'}</button>}
        {onRange && <button type="button" className="btn-primary" disabled={disabled || !result || !!invalidRange}
          onClick={() => {
            onRange(date, until, evening)
            dialog.current?.close()
          }}>Buscar fechas automáticamente</button>}
      </div>
    </dialog>
  </>
}
