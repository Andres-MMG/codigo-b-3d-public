# ELS-3D · Laboratorio local de Código B

Abra **Vista 3D** o [el ejemplo](http://127.0.0.1:5173/#els-3d). Si el navegador muestra una compilación anterior, vuelva a cargar la pestaña. **Explorar** vuelve a la matriz clásica. El laboratorio conserva su selección al cambiar de pestaña interna, pero no modifica ni guarda nuevas entradas en el archivo 2D. Recargar inicia el ejemplo.

## Prueba reproducible

1. Use **Ejemplo**: BITCOIN, מרגלים y אברהם; 59 columnas × 23 filas; saltos de 1 a 9.000; ambos sentidos. El primer término usa la misma transcripción latina que la búsqueda clásica. Los dos siguientes son lecturas hebreas, no traducciones automáticas de una cadena latina. Se normalizan las consonantes finales sin alterar las posiciones.
2. Se obtuvieron 1, 11 y 828 rectas, respectivamente. El total son tres posiciones comunes entre términos distintos. BITCOIN (vector 0, 0, −1; salto −1.357) va de la posición 71.495 a la 63.353. Cruza מרגלים en 64.710 y אברהם en 63.353. El tercer cruce, en 63.659, **no** contiene BITCOIN. El ejemplo fue elegido por esos cruces.
3. En **Trayectoria principal**, cada letra lleva debajo el número de su hoja. Una hoja es un corte del texto, no otra copia de la misma palabra. Una recta sin cambio de profundidad queda completa en una sola hoja. En BITCOIN, cada una de las hojas 53 a 47 aporta una letra. Seleccione una letra para filtrar las palabras de esa hoja o repita la selección para quitar el filtro.
4. En **Más relevantes**, pase el cursor o enfoque un término con el teclado para iluminar su recorrido; pulse para fijarlo, repita para soltarlo o use Escape. Primero se ofrecen las trayectorias representativas de los otros términos solicitados. El diccionario añade hasta 12 lecturas distintas por hoja de la principal, de cuatro letras o más, en ocho direcciones adyacentes. Prioriza los cruces en la misma posición y las traducciones. Las apariciones de diccionario no se suman a los cruces estadísticos de las búsquedas 3D. Las cifras de cada grupo no representan conceptos únicos.
5. En **Geometría, dirección y control aleatorio** cambie las dimensiones o solicite un vector entero con signo. En este modo no se utiliza el rango de saltos. Se admiten 1–4 entradas, de 3–25 letras procesadas. Las fechas AAAA-MM-DD o AAAAMMDD válidas se convierten dígito a dígito (0=א, 1=ב, …, 9=י), en orden, sin separadores. Es un código experimental reversible, no una fecha bíblica. El modo latino ordinario no debe ignorar ceros silenciosamente.

## Interpretación

En **Vista, comparaciones y datos** se encuentran los ajustes de cámara y las comparaciones manuales. Arrastre o use las flechas sobre el lienzo para girar; la rueda controla el zoom. Cada letra resaltada cuenta con una ventana de 13 × 13 en su propia hoja. El ajuste de capas es una referencia para el contexto: pueden aparecer más ventanas para incluir todas las letras. El contexto usa el glifo original; los resaltados, su forma normalizada. La cámara no mueve los datos.

El blanco marca una posición común. La distancia es la mínima euclídea entre letras, no entre segmentos ni entre píxeles. Por ejemplo, los recorridos que empiezan en 147.973 (−1.119) y 146.562 (−8.131) están a 5,20 celdas: no comparten una letra. El filtro de distancia se aplica a las trayectorias disponibles en pantalla.

Para coordenadas desde cero, la posición canónica desde uno es
`1 + x + W(y + H z)`. Un paso espacial constante tiene salto lineal
`dx + W(dy + H dz)`. Toda recta válida aquí es una ELS; no toda ELS es recta para estas dimensiones, pues puede doblarse en los bordes. Por eso el conteo no se debe equiparar a las 11 coincidencias de la búsqueda tradicional de BITCOIN. Compartir una posición canónica es independiente de la cámara. La cercanía y la elegibilidad de las rectas sí dependen de las dimensiones.

Solo se utilizan las 304.858 letras verificadas del Pentateuco. Como 304.858 = 2 × 152.429 y 152.429 es primo, no hay dimensiones enteras W, H y profundidad mayores que uno que llenen el volumen sin sobrantes. Se recorren las 225 capas del ejemplo y se excluyen las 467 celdas vacías de la última. No se repite texto.

**Control exploratorio:** para cada mezcla se permutan todas las letras normalizadas (sin reemplazo), manteniendo exactamente la frecuencia de cada una. Se repite la búsqueda completa y se cuentan posiciones distintas compartidas por al menos dos términos, antes del recorte visual. Si algún barrido es parcial, no se informa una cola. Con semilla 1729 y 9 mezclas el ejemplo produjo 0, 0, 1, 1, 0, 0, 0, 1 y 2 frente a 3 observadas. La fracción corregida es (1 + mezclas con valor ≥ observado)/(1 + mezclas) = 0,10. Es el mínimo posible con nueve controles. **No es evidencia de un mensaje ni una probabilidad de que la relación sea verdadera**: los términos fueron elegidos después de explorar, no se ajusta por múltiples pruebas y el barajado destruye la estructura lingüística.

## API y límites

- POST `/api/v1/search/volume/words`: `{"width":59,"height":23,"positions":[71495,70138,68781,67424,66067,64710,63353]}`. Recibe una recta de 3 a 25 posiciones canónicas y devuelve solo hallazgos de las hojas participantes; [límites y criterios del diccionario](../backend/docs/volume-words.md). El indicador `limited` señala que se alcanzaron 4.000 apariciones en una hoja antes de seleccionar sus representantes.

- POST `/api/v1/search/volume`: `{"terms":["BITCOIN","מרגלים","אברהם"],"width":59,"height":23,"minimum":1,"maximum":9000,"vector":null,"trials":0}`. Dimensiones 2–160; saltos absolutos 1–10.000; vector opcional como [dx,dy,dz]; de 0 a 9 mezclas. Usa el límite compartido de dos búsquedas. Los resultados incluyen las posiciones, pasos y vectores; no se envía la Torá completa.
- POST `/api/v1/search/volume/layers`: `{"width":59,"height":23,"layers":[{"x":39,"y":9,"z":46}]}`. Hasta 17 ventanas con coordenadas desde cero; la interfaz numera las capas desde uno.
- Se muestran como máximo 120 trayectorias, priorizando cruces. Se indican por separado el recorte de la vista y un cálculo parcial por límite de recursos. Véanse [el motor](../backend/docs/volume-engine.md) y [la cámara](volume-camera.md).
- No hay servicios externos ni dependencias nuevas en esta vista. Las skills procedentes de la [guía del primer video](https://prompteafacil.com/guias/10-repos-animaciones) y de [Sculta](https://github.com/wrong-nebula/sculta/blob/main/docs/agent-setup.md) son herramientas de autoría independientes, no el motor de búsqueda ni un requisito de ejecución.
