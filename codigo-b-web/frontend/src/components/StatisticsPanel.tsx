import { useStore, type SearchResult } from '../store'

function describeResults(results: SearchResult[]) {
  if (!results.length) return null
  const skips = results.map(result => Math.abs(result.skip))
  const directions = results.reduce((counts, result) => ({
    ...counts,
    [result.direction]: counts[result.direction] + 1,
  }), { forward: 0, backward: 0 })
  return {
    minimumSkip: Math.min(...skips), maximumSkip: Math.max(...skips),
    distinctSkips: new Set(skips).size, directions,
  }
}

export default function StatisticsPanel() {
  const { searchMeta, searchResults, isLoading } = useStore()
  if (!searchMeta || isLoading) return null
  const reasons = {
    result_limit: 'Se alcanzó el límite reducido de resultados solicitado.',
    native_cap: 'Se alcanzó el límite original de 10000 registros aceptados.',
    time_limit: 'Se alcanzó el límite de tiempo del servidor.',
    work_limit: 'Se alcanzó el presupuesto de pares del servidor.',
  }
  const reason = searchMeta.reason ? reasons[searchMeta.reason] : ''
  const descriptive = describeResults(searchResults)
  return (
    <section className="bg-white border border-gray-200 rounded-lg p-6" aria-label="Resumen de búsqueda">
      <h2 className="text-xl font-semibold mb-3">Resumen de búsqueda</h2>
      <p className="mb-3">
        {searchMeta.returnedMatches} {searchMeta.returnedMatches === 1 ? 'coincidencia' : 'coincidencias'} en {searchMeta.durationMs.toFixed(0)} ms.
      </p>
      <p role="status" className={searchMeta.partial
        ? 'rounded bg-amber-50 p-3 text-amber-900'
        : 'rounded bg-green-50 p-3 text-green-900'}>
        {searchMeta.partial
          ? `Búsqueda parcial. ${reason} Este conteo no representa el total del rango solicitado.`
          : 'Búsqueda completada para el patrón, la dirección y el rango de saltos solicitados.'}
      </p>
      <p className="mt-3 text-xs text-gray-600">
        Pares cubiertos: {searchMeta.workUnits.toLocaleString()} / {searchMeta.workLimit.toLocaleString()}.
        {' '}Límite de tiempo: {searchMeta.timeLimitSeconds} s.
        {' '}Máximo de resultados: {searchMeta.maxResults}.
      </p>
      {descriptive && <section className="mt-4 rounded border border-slate-200 bg-slate-50 p-3 text-sm" aria-label="Estadísticas descriptivas de resultados devueltos">
        <h3 className="font-semibold">Descripción de los resultados devueltos</h3>
        <dl className="mt-2 grid grid-cols-2 gap-x-4 gap-y-1 md:grid-cols-4">
          <div><dt className="text-slate-600">Saltos distintos</dt><dd>{descriptive.distinctSkips}</dd></div>
          <div><dt className="text-slate-600">Salto mínimo</dt><dd>{descriptive.minimumSkip}</dd></div>
          <div><dt className="text-slate-600">Salto máximo</dt><dd>{descriptive.maximumSkip}</dd></div>
          <div><dt className="text-slate-600">Direcciones</dt><dd>{descriptive.directions.forward} adelante, {descriptive.directions.backward} atrás</dd></div>
        </dl>
        <p className="mt-2 text-xs text-slate-600">Son conteos descriptivos de los registros devueltos; no infieren significación ni un total cuando la búsqueda es parcial.</p>
      </section>}
      <details className="mt-4 text-sm text-gray-700">
        <summary className="cursor-pointer">Corpus y limitaciones verificadas</summary>
        <p className="mt-2">{searchMeta.source}: {searchMeta.corpus.length.toLocaleString()} letras. Posiciones desde 1.</p>
        <p className="mt-1 text-xs break-all">SHA-256: {searchMeta.corpus.sha256}</p>
        <ul className="mt-2 list-disc pl-5 space-y-1">
          {searchMeta.notices.map(notice => <li key={notice}>{notice}</li>)}
        </ul>
      </details>
    </section>
  )
}
