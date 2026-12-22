# Juego de la vida en la hoja completa

La acción **Juego de la vida** aparece únicamente después de encontrar una simetría local y usa las celdas de ese espejo ganador como semilla. Se ejecuta localmente en el navegador; no envía ni guarda datos.

En **Explorar** o **Vista 3D**, selecciona una hoja y pulsa **Buscar simetrías → Juego de la vida**. La cuadrícula ocupa el lugar de la matriz principal. La figura empieza en la generación 0, en sus coordenadas visibles, sin recorte ni centrado automático. En 3D se ve de frente una sola hoja, no una simulación entre capas.

Solo aparecen las células vivas. No se dibujan letras, palabras ni marcas anteriores. La palabra principal queda fuera de la semilla, pero sus posiciones están disponibles para nacimientos posteriores. La evolución aplica Conway B3/S23 en la hoja finita: los bordes no se conectan entre sí.

Usa **Ejecutar**, **Pausar**, **Avanzar** o **Reiniciar**. La ejecución se detiene si no quedan células vivas, se repite una configuración o se alcanzan 80 generaciones. **Volver a la hoja** o **Esc** detiene la simulación y recupera las marcas de la matriz. Cambiar de hoja o limpiar el análisis también cierra el juego.

## Prueba local con Playwright CLI

Abre la aplicación local en una sesión nueva. Guarda el bloque siguiente en un archivo temporal `sheetLife.playwright.js` y ejecuta `playwright-cli run-code --filename=sheetLife.playwright.js` desde esa carpeta. Es una prueba interactiva con el corpus local, no una prueba de la imagen de producción.

FUTURO × HUMANO se abre en la hoja 35 en 2D. La prueba selecciona la hoja 1 en ambas vistas, comprueba las 22 posiciones originales y compara las 20 células vivas tras avanzar.

```js
async page => {
  const hostname = await page.evaluate(() => location.hostname)
  if (!['localhost', '127.0.0.1'].includes(hostname)) throw new Error('Expected a local test server')
  const button = name => page.getByRole('button', { name, exact: true })
  const expect = (condition, message) => { if (!condition) throw new Error(message) }
  const game = page.getByRole('region', { name: 'Juego de la vida' })
  const liveCells = () => game.locator('[data-alive]').evaluateAll(cells =>
    cells.map(cell => cell.getAttribute('y') + ':' + cell.getAttribute('x')).sort().join())

  async function checkSheet(host, original) {
    await button('Buscar simetrías').click()
    await button('Marcar pares en la hoja').click()
    const seed = await page.locator('.sheet-patterns:visible [data-pair]').evaluateAll(cells =>
      cells.map(cell => cell.title).sort())
    expect(seed.length === 22, 'Expected the FUTURO mirror on sheet 1')
    await button('Juego de la vida').click()
    await game.waitFor()
    expect(await host.locator('.sheet-life').isVisible(), 'Game must occupy the main stage')
    expect(!await original.isVisible(), 'Letters and the primary word must be hidden')
    const map = game.getByRole('img')
    expect(await map.getAttribute('viewBox') === '0 0 41 31', 'Must render the entire 31 × 41 sheet')
    expect(await liveCells() === seed.join(), 'Do not shift, reflect or add the primary word')
    await button('Avanzar').click()
    const next = await liveCells()
    expect(next.split(',').length === 20, 'Expected only the 20 live cells in generation 1')
    expect(await map.getAttribute('viewBox') === '0 0 41 31', 'The sheet must not follow the population')
    await button('Reiniciar').click()
    expect(await liveCells() === seed.join(), 'Reset must restore the original positions')
    await button('Volver a la hoja').click()
    expect(!await game.count() && await original.isVisible(), 'The original matrix must return')
    expect(await button('Quitar marcas geométricas').isVisible(), 'Keep previous marks')
    await button('Juego de la vida').click()
    await button('Ejecutar').click()
    await button('Limpiar análisis').click()
    expect(!await game.count() && await original.isVisible(), 'Clearing a running game must restore the matrix')
    return next
  }

  await button('Vista 3D').click()
  const example = page.getByRole('button', { name: /FUTURO × HUMANO/ })
  await example.waitFor()
  if (await button('Solo necesarias').isVisible()) await button('Solo necesarias').click()
  await example.click()
  await button('1').click()
  await button('Vista en plano').click()
  const stack = page.locator('.v-stage')
  const next3D = await checkSheet(stack, stack.locator('canvas'))
  await button('Explorar').click()
  if (await button('Primero').isEnabled()) await button('Primero').click()
  await page.getByRole('heading', { name: 'Historia de la hoja 1', exact: true }).waitFor()
  const study = page.locator('#matrix-entry .study')
  const next2D = await checkSheet(study, study.locator('.matrix-grid'))
  expect(next2D === next3D, '2D and 3D must evolve the same pattern')
  return { sheet: 1, generation0: 22, generation1: next2D.split(',').length }
}
```
