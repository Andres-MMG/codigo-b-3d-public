# Del programa de Windows a las matrices 3D

Este proyecto intenta responder una pregunta comprobable: ante la misma
entrada y el mismo texto, ¿aparecen los mismos resultados, en el mismo orden
y en las mismas celdas? La referencia fue una copia local de **Código B**
para Windows. La aplicación web se escribió por separado.

## Antecedentes y créditos

Una [reseña de septiembre de 2003](https://elsimbolo.net/Philosophy/codigo.htm)
describe la distribución con el número de octubre de *Más Allá de la Ciencia*
y el uso de búsquedas complementarias. Dos relatos posteriores,
[OM OD](https://otrosmundosotrasdimensiones.blogspot.com/2014/06/codigo-b-el-codigo-secreto-de-la-biblia.html)
y [Segunda Realidad](https://segundarealidad.com/codigo-b-mensajes-ocultos/),
atribuyen el programa original a **Fernando Acevedo, Ángel Gutiérrez y David
Zurdo**. Esta última fuente también atribuye el léxico bíblico original a
**Jaime Vázquez Allegue**. Son referencias históricas secundarias, no una
declaración de autoría de esta web ni un permiso para redistribuir el CD.

La visualización que reúne todas las matrices de una consulta surgió como
una propuesta nueva durante la reconstrucción: conservar la palabra principal
en cada página y observar si las letras vecinas forman palabras entre páginas,
sin buscar otras matrices para completar un recorrido.

## Cómo se reconstruyó el comportamiento

1. **Identificar la versión.** Se inspeccionaron las cabeceras, importaciones
   y metadatos de `CODIGO_B.EXE` (versión de producto 3.01, MC Ediciones).
   Era un ejecutable PE32 x86 con código nativo de Visual Basic 5, importación
   de `MSVBVM50.DLL` y sin cabecera CLR. No se recuperó un proyecto VB original.
2. **Separar texto y presentación.** Se contrastaron los índices de posiciones
   con las 304.858 letras del archivo de búsqueda en Windows-1255. El lector de
   versículos y el léxico cumplen funciones diferentes: no sustituyen al texto
   del buscador. La web valida el archivo antes de usarlo y conserva las
   formas finales al dibujar las letras. Véanse [corpus](../backend/CORPUS.md)
   y [referencias de versículos](../backend/VERSE_CONTEXT.md).
3. **Formular reglas a partir del código nativo.** La inspección estática con
   Ghidra permitió estudiar en qué orden se examinaban posiciones candidatas,
   cómo se trataban ambos sentidos y cómo se construían las ventanas de la
   matriz. Estas observaciones se tradujeron en hipótesis y casos de prueba,
   no en una copia del ensamblador ni de una descompilación.
4. **Observar la aplicación real.** Se repitieron consultas en el escritorio y
   en la web. Se compararon cantidades, distancias, orden y celdas marcadas.
   Una exportación de resultados permitía comprobar el total, pero no todas
   las letras: para eso se usaron las capturas y una indexación independiente.
5. **Implementar y verificar.** El [motor de búsqueda](../backend/ENGINE.md)
   usa conjuntos de bits para localizar candidatos y restituye el orden antes
   de aplicar el límite. Una [prueba del motor](../backend/tests/test_native_search.py)
   lo compara con una implementación sencilla. Es una prueba de consistencia,
   distinta de la comparación directa con Windows.

## Qué se verificó y qué no

| Comprobación | Evidencia y alcance |
|---|---|
| `BITCOIN`, estándar, máximo 10.000 | Se observaron 11 resultados en Windows y se contrastó la secuencia de distancias. Las primeras fueron 8.429, 1.357, 4.717 y 4.878. |
| `ARB` asociada a `BITCOIN` | 33 celdas resaltadas comparadas en las once hojas. |
| Hoja 2, distancia 1.357 | Las 1.271 celdas leídas de la captura de escritorio coincidieron con la matriz web. No se hizo ese cotejo visual completo en las otras diez. |
| Once matrices de 31 × 41 | Se compararon 13.981 celdas con una segunda lectura del texto. Es una verificación interna, no once capturas del programa original. |

Los [resultados por hoja](../VERIFICATION.md) y la
[prueba de regresión](../backend/tests/test_desktop_observation.py) documentan
también las diferencias observadas. No se afirma equivalencia para todas las
entradas, fechas o búsquedas temáticas. La web no reproduce las puntuaciones de
probabilidad del escritorio.

## Qué añade la web

El historial, el descubrimiento automático y el crucigrama 3D son extensiones
del proyecto. Para `BITCOIN` la vista 3D invierte el orden de **todas las filas**
en las hojas 1, 5, 7 y 8. No intercambia columnas ni cambia el orden de las
once hojas. La matriz 2D de origen permanece intacta.

En el ejemplo de referencia, con palabras de al menos cuatro letras, se
contaron 273 recorridos dentro de una hoja y 198 entre hojas que comparten
alguna celda con la principal. Son recorridos, **no 471 palabras distintas**.
Un trayecto recto entre hojas no garantiza un salto constante en el texto
lineal. La alineación condiciona las coincidencias y no demuestra una relación
semántica, estadística ni predictiva.

## Qué se comparte

Se distribuyen la implementación web, pruebas y documentación. El manifiesto
de recursos contiene metadatos de identificación, no el contenido de los RTF.
Las [ayudas de lectura editoriales](../backend/DISCOVERY_LEXICON.md) se
distinguen del léxico original que se lee localmente. Los archivos del CD,
las capturas, los volcados, la salida de las herramientas de análisis y los
historiales personales no forman parte de la distribución pública.
