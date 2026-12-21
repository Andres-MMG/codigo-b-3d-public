# Código B Web - Frontend

Frontend React + TypeScript + Vite para búsquedas ELS.

La vista de trabajo conserva la última búsqueda completada mientras se editan parámetros y permite cancelar la solicitud activa en el navegador. Las estadísticas son únicamente descriptivas de los registros devueltos. La exportación e impresión de una matriz incluyen solo los datos cargados localmente; una búsqueda parcial no representa un total exhaustivo.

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
