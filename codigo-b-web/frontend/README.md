# Código B Web - Frontend

Frontend React + TypeScript + Vite para búsquedas ELS.

La vista de trabajo conserva la última búsqueda completada mientras se editan parámetros y permite cancelar la solicitud activa en el navegador. Las estadísticas son únicamente descriptivas de los registros devueltos. La exportación e impresión de una matriz incluyen solo los datos cargados localmente; una búsqueda parcial no representa un total exhaustivo.

## Contexto bíblico

En **Explorar**, debajo de la matriz, y en **Vista 3D**, sobre las hojas, el recuadro identifica
el libro, el capítulo y el versículo de la letra seleccionada. El selector permite recorrer las
letras de la palabra principal y sus cruces marcados. En «Todas» se presenta la primera hoja
con un cruce marcado, o la primera hoja si no hay cruces. Seleccionar otra hoja actualiza la lectura.

La [guía editorial](docs/chapter-guide.md) resume capítulos, no traduce los términos buscados.
El enlace a Sefaria abre el versículo solo al pulsarlo. Si el lector local no confirma una
referencia exacta, el recuadro no atribuye la letra a un pasaje. La consulta al lector usa
solo posiciones canónicas; no envía las sugerencias de IA.

Para reproducir el ejemplo, buscar **ALIEN** en latino, en ambos sentidos, con saltos de 1 a 25.
Añadir **MARTE**: en la hoja 1, la posición 4.155 corresponde a la álef de אדם en
[Génesis 3:24](https://www.sefaria.org/Genesis.3.24). El recuadro incluye un resumen específico
del versículo. **MARTA** tiene la misma transcripción en este modo: no es un segundo cruce independiente.

## Requisitos
- Node.js 22.12+
- Backend FastAPI ejecutándose en `http://localhost:8000`

## Instalación
```bash
npm install
```

## Desarrollo
```bash
npm run dev
```

Opcional: configurar `VITE_API_BASE_URL` en `.env`.

## Build
```bash
npm run build
```
