# Código B 3D

Una aplicación web para **todo público** que permite explorar el Pentateuco
hebreo en dos y tres dimensiones. No es necesario conocer hebreo para probarla:
se puede escribir una palabra en caracteres latinos y seguir su recorrido letra
por letra.

**[Abrir Código B 3D](https://codigob3d.mylai.cl/) · [Licencia MIT](LICENSE) · © 2026 MyL AI**

### La letra 4.155

La portada abre en `/`. **Entrar a la app** lleva a `/#app` y `/#els-3d` sigue
abriendo directamente las matrices. El nombre Código B en la aplicación vuelve
a la portada. Los enlaces de búsqueda compartida no requieren pasar por ella.

Las tres escenas ilustran una ficción. La portada, la carta y los Vigilantes
usan los mismos WebP y un ciclo local de 64 tonos. El control de movimiento
pausa la luz y el acercamiento a la montaña. Al abrir la página se respeta
la preferencia de movimiento reducido. El audio y los videos son optativos.

En `/#origen` están los dos videos de Nacho Rojo (Verdad Oculta) y la
presentación de *El Código B, seis años después*. El archivo abre lecturas
HTML en lugar de descargar el PDF o los textos de producción:

- `/#archivo/dossier`: las 11 escenas originales, sus fotogramas y las
  tres secciones de pruebas y referencias.
- `/#archivo/vigilantes`: el segundo guion, las notas de montaje y las
  comprobaciones del episodio.
- `/#archivo/locucion`: los mismos párrafos sin indicaciones de rodaje.

Los textos y las capturas están en `src/film/media` dentro del frontend.
Los apéndices se presentan en `Evidence.tsx`. Al actualizar el guion,
compruebe la correspondencia con la locución en `tests/filmReader.test.mjs`.
Los datos del cruce y las posiciones se leen del registro de ocho consultas
sin consultar el servidor ni distribuir el Pentateuco.

Los recursos de portada están en `codigo-b-web/frontend/src/film/media`.
La tipografía Cinzel se distribuye con su licencia SIL OFL. Para una publicación
se debe prever la distribución de los medios: los archivos binarios no forman
parte del flujo de promoción limitado a código fuente.

Esta edición pública contiene el código fuente, no el texto bíblico de la
instalación original ni las bases de datos de usuarios. Para probar una búsqueda
sin instalar esos recursos, use la aplicación web.

### Biblioteca comparativa

La [biblioteca](codigo-b-web/docs/comparative-library.md) usa ediciones públicas
normalizadas independientes del Pentateuco de la instalación. **Moby-Dick** es
un control literario separado; no se mezcla con los textos de estudio. El
catálogo indica la procedencia y la huella SHA-256 de cada edición.

El [registro de ediciones](codigo-b-web/docs/library-editions.md) explica la
preparación y la atribución. Los textos proceden del Open Scriptures Hebrew
Bible Project (WLC) y de las ediciones de Edwin Arnold, F. Max Müller y
Herman Melville indicadas allí. La licencia MIT del código no sustituye los
términos de las fuentes. La portada, la película y su archivo se mantienen
como punto de entrada al sitio.

Una secuencia de letras equidistantes (ELS) se forma tomando una letra cada
cierto número de posiciones. Si se comienza en la posición 10 y el salto es 4,
se leen las posiciones 10, 14, 18 y así sucesivamente. El programa muestra
las coincidencias, no demuestra predicciones.

## De dónde viene la idea

El punto de partida fue **Código B**, distribuido con la revista *Más Allá de
la Ciencia* en octubre de 2003, según una [reseña de la época](https://elsimbolo.net/Philosophy/codigo.htm).
Las [referencias históricas](https://segundarealidad.com/codigo-b-mensajes-ocultos/)
atribuyen el programa a Fernando Acevedo, Ángel Gutiérrez y David Zurdo.
La pregunta que motivó esta versión fue si se podía reproducir una búsqueda
del escritorio y luego explorar **solo las hojas devueltas** como un crucigrama
tridimensional.

Partimos del comportamiento observable de `CODIGO_B.EXE`: anotamos las
entradas, los saltos, la orientación y el orden de las páginas. Reconstruimos
el motor en Python y comparamos matrices de 31 filas por 41 columnas con
capturas de Windows. La vista que apila las hojas y permite girarlas es una
aportación de esta versión. **No es una edición oficial ni una copia del
código fuente del ejecutable.** Las pruebas de referencia no garantizan
igualdad para todas las búsquedas.

[Origen, ingeniería inversa y límites de la comparación](codigo-b-web/docs/ingenieria-inversa.md)

## Qué permite hacer

- Buscar una palabra, recorrer los resultados en orden y consultar las
  coordenadas originales de cada coincidencia.
- Encontrar palabras dentro de una hoja o en diagonal entre hojas adyacentes.
  Marcar varias a la vez, rotar la pila y seleccionar una hoja para abrir
  **Vista en plano**, sin modificar el texto.
- En **Vista 3D → En hoja**, el mismo campo filtra la lista y busca letras.
  Escriba una palabra o sigla y pulse **Enter** o **Añadir** para conservar
  las coincidencias y buscar otra. No hay tres casillas ni un límite de tres
  palabras. Use **Todas** para buscar en todas las hojas de la pila.
- **Destacadas** muestra los recorridos comprobados de cada ejemplo y de sus
  búsquedas al principio de la lista. Las casillas de cada recorrido se comparten
  con Explorar hasta cambiar la consulta principal. Los filtros de cruces y de
  traducción se aplican al diccionario, no ocultan las coincidencias solicitadas.
  Se incluye la primera asociación de salto variable por hoja y las líneas
  contiguas en ocho direcciones, sin duplicar una ruta leída al revés.
- Consultar el historial local, incluidas búsquedas sin resultados. Las marcas
  del crucigrama pertenecen a la vista actual, no al historial persistente.
- Revisar palabras asociadas, posibles lecturas y referencias de los versículos
  disponibles. «Sin traducción» indica una entrada sin equivalencia local, no
  que sea un número. **Ocultar sin traducción** filtra la lista sin borrar
  las marcas ni las búsquedas guardadas.
- **Vista 3D → Fechas**: seleccione una fecha gregoriana y, opcionalmente,
  una fecha final. **Buscar fechas automáticamente** examina hasta 366 días.
  El navegador busca las letras del día, el nombre del mes y las letras del año
  hebreos juntos, sin separadores ni millares, en ocho direcciones contiguas.
  Los años se buscan también por separado, incluso con salto variable.
  **Un año suelto no es una fecha completa**. Marque la opción de puesta del
  sol si el evento fue después del ocaso. Para consultar solo el año use
  **Buscar solo el año inicial** en 3D o **Usar año como asociado** en Explorar.
  No se ha verificado la codificación exacta del año del ejecutable.
  El volumen experimental conserva su código de dígitos independiente.

**Ejemplo del [video (6:43)](https://www.youtube.com/watch?v=hmOXbWIXh0M&t=403s):**
`COVID19` en latino estándar, ambos sentidos y saltos 1–10.000, devuelve dos
matrices (5058 y 5173). `CRIMEN` aparece marcado en la primera y no en la
segunda. Como pruebas adicionales, `EEUU` y `YUAN` aparecen en las dos,
con recorridos contiguos solo en la primera. En la primera matriz, `CRIMEN`
está en la fila 5, columnas 11–16 (índices desde cero, orientación original).
No comparte una letra con la secuencia principal. Esto no establece causalidad.

**Ejemplo verificable:** con los recursos locales de referencia, `BITCOIN` en
modo latino estándar con ambos sentidos y saltos de 1 a 10.000 devuelve 11
matrices. En **Vista 3D**, seleccione **Cruzan**, marque una palabra en **En
hoja** y luego otra en **Entre hojas**. Las dos quedan visibles.
Una intersección indica una celda compartida, no un mensaje ni una predicción.

## Dónde se guarda cada búsqueda

El uso es gratuito y anónimo por defecto. **Solo necesarias** conserva el
historial de la sesión en memoria. **Aceptar opcionales** permite conservar
el historial en este navegador (IndexedDB). Es independiente de la cuenta.
Para trasladar el historial, use **Explorar → Historial de
búsquedas → Respaldar** y, en el navegador de destino, **Restaurar**. El JSON
es privado: no lo añada al repositorio, a una incidencia ni a la imagen.

**Mi cuenta → Crear cuenta** requiere un alias, una contraseña y la aceptación
de los términos, no cookies opcionales. No hay recuperación de contraseña.
Después de buscar, **Guardar en mi cuenta** guarda solo los parámetros.
La primera vez es privada. **Publicar → Confirmar publicación** genera un
enlace no listado; cualquiera que lo reciba puede ver y repetir la búsqueda.
**Retirar enlace** impide nuevas lecturas, pero no borra copias.

Antes de habilitar el registro: completar el responsable, contacto, política
de conservación y revisión legal. Configurar `CODIGO_B_ORIGIN` con el origen
HTTPS exacto y `CODIGO_B_ACCOUNT_DIR` con un volumen privado persistente
escribible por UID 10001, separado del corpus de solo lectura. Sin estas
variables la imagen permite seguir buscando, pero desactiva las cuentas.
Definir también `CODIGO_B_OPERATOR` y `CODIGO_B_CONTACT` con los datos públicos
del responsable y del canal de privacidad. Montar el volumen nuevo en
`/var/lib/codigo-b` y usar como directorio de datos `/var/lib/codigo-b/private`.
No reutilizar el volumen del texto ni apuntar al sistema de archivos efímero.
Ver [configuración y respaldo](codigo-b-web/backend/docs/accounts.md).

### Estadísticas privadas

El historial y las estadísticas tienen permisos independientes. Solo con
permiso se cuenta una carga de página, no las búsquedas. La IP se reduce a
una red parcial antes del almacenamiento. El país es aproximado y se consulta
localmente, sin enviar direcciones a terceros. El panel muestra visitas de
hoy, 7 y 30 días, procedencia, dispositivos y actividad reciente de redes,
no personas. La cuenta propietaria se vincula con un código de un solo uso
desde la [terminal privada de la aplicación](codigo-b-web/backend/docs/accounts.md#owner-only-statistics).
No basta con registrar un alias o ser el primero. Datos geográficos:
[DB-IP Lite](https://db-ip.com/); mapa adaptado de [MapSVG](https://mapsvg.com/maps/world)
y [SVG Maps](https://github.com/VictorCazanave/svg-maps/tree/master/packages/world),
con atribución [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).

## Cómo contribuir

Puede hacer un fork, modificar el código y proponer mejoras mediante un
pull request a `main`. Incluya una descripción y las pruebas correspondientes.
No adjunte credenciales, archivos de la instalación, copias de seguridad ni
historiales de búsqueda a los cambios o a las incidencias.

GitHub Actions valida los cambios en un entorno sin datos privados. La
comprobación `check` compila la imagen, ejecuta las pruebas y comprueba que la
búsqueda sin corpus responde con 503 en lugar de devolver resultados ficticios.
Solo el propietario puede integrar propuestas en `main`.

El repositorio público no tiene credenciales de producción. Para publicar una
mejora en el sitio, el propietario incorpora los cambios revisados a la rama
principal del repositorio privado de producción. Su flujo de GitHub Actions
valida, construye y despliega automáticamente la imagen. Ni un fork ni un
pull request público ejecutan el despliegue.

## Cómo probarlo

El backend usa Python y FastAPI; la interfaz usa React y TypeScript. La
aplicación no necesita ejecutar el programa de Windows. **El repositorio no
incluye el corpus**, el ejecutable, los instaladores, las fuentes tipográficas
ni los documentos de ayuda y léxico originales. Para la búsqueda completa se
necesita una copia local de los [recursos indicados en la guía](codigo-b-web/README.md#local-files-required-beside-this-directory).

Para probar la lógica sin esos archivos, desde la raíz y con Python 3.11+
con las [dependencias del backend](codigo-b-web/backend/requirements.txt)
instaladas y Node.js 22.12+:

```powershell
Set-Location codigo-b-web/backend
python -B -m unittest discover -s tests -p test_native_search.py
python -B -m unittest discover -s tests -p test_primary_input.py
Set-Location ../frontend
node --experimental-strip-types --test tests/*.test.mjs
```

- [Instalación, ejecución y pruebas de integración](codigo-b-web/README.md)
- [Comparaciones con la aplicación original](codigo-b-web/VERIFICATION.md)
- [Diseño y rendimiento del motor](codigo-b-web/backend/ENGINE.md)
- [Geometría de las hojas y recorridos](codigo-b-web/backend/docs/result-stack.md)

## Licencia y datos

El código propio de MyL AI se distribuye con la [licencia MIT](LICENSE).
Se permite usar, modificar y redistribuir el código conservando el aviso de
copyright y la licencia. Los componentes de terceros conservan sus licencias.

No se incluyen los seis archivos de texto originales (`PENTA.H` y
`L1H.TXT` a `L5H.TXT`) ni los suplementos editoriales `gloss_*.tsv`.
El léxico web usa el glosario incorporado, por lo que su cobertura es menor
que en la instalación completa. Las pruebas de integración con datos externos
y los recuentos históricos requieren los recursos correspondientes.

Los créditos históricos identifican el origen del proyecto. No implican
afiliación con sus autores o la editorial ni conceden derechos sobre sus
materiales.
