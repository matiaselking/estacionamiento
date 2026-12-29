# SGE Master — gestión de estacionamientos

Prototipo para administrar contratos de estacionamiento usando una hoja de Google Sheets como base
de datos. Partió como un proyecto de Google AI Studio (React, TypeScript y Vite).

## Correr

```bash
npm ci
npm run dev
```

En local usa **datos inventados** de demostración. La hoja y el asistente solo funcionan publicados
en Apps Script.

## Qué funciona y qué no

| Pantalla | Estado |
|---|---|
| Dashboard | Las cuatro cifras se calculan con los contratos. Los gráficos son de ejemplo. |
| Contratos | Lista y busca. Crear, editar y borrar están pendientes. |
| Base de datos | Vincula una hoja de Google Sheets (en Apps Script). |
| Conciliación BCI | Maqueta con movimientos de ejemplo. |
| Informes | Maqueta. |
| Asistente IA | Consulta a Gemini desde `Code.gs`. Sin probar contra el servicio real. |

## Publicar en Apps Script

`Code.gs` es el servidor. Falta automatizar un paso: Apps Script necesita la página en un solo
archivo `index.html`, y la compilación actual genera el HTML y el JavaScript por separado.

- Guarda la clave en *Propiedades del script* (`GEMINI_API_KEY`). No la pongas en el código.
- Publica la aplicación con acceso **Solo yo** (o tu organización): maneja nombres y RUT.
