# ElemGirls Link

Sitio oficial de chatbots conectables del universo ElemGirls. Es un proyecto independiente del videojuego **ElemGirls**.

## Funciones
- Catálogo oficial de 250 personajes (EG-001 a EG-250), consumido directamente desde el repositorio ElemGirls., leído directamente desde el mismo archivo `src/catalog.json` del repositorio [ElemGirls](https://github.com/Reaccionador2Jeje/ElemGirls).
- Conversaciones individuales y salas compartidas con hasta seis personajes.
- Historial local persistente por sala mediante localStorage.
- Respuestas generativas en español con personalidad contextual por personaje.
- Backend privado en Cloudflare Workers + Workers AI. La clave y el acceso al proveedor nunca se exponen en el navegador.

## Desarrollo

```sh
npm install
npm run dev
npm run build
```

## Backend de IA

El endpoint de producción es:
`https://elemgirls-link-ai.cristopheriguaran-7.workers.dev/api/chat`

- Worker: `elemgirls-link-ai`
- Modelo: `@cf/meta/llama-3.3-70b-instruct-fp8-fast`
- Health check: `/health`
- Ruta de conversación: `POST /api/chat`
- Generación de retratos: `POST /api/image` con `@cf/black-forest-labs/flux-1-schnell` (4 pasos).
- Los retratos generados se guardan en IndexedDB del navegador para reutilizarlos sin volver a consumir inferencias.

El código desplegado se mantiene en `backend/worker.js`. El Worker usa el binding privado `AI` de Cloudflare Workers AI. No se necesita una API key en el frontend. El prompt se construye con la ficha oficial de cada personaje y el historial reciente de la sala.

Para cambiar el endpoint en otro entorno, define `VITE_ELEMGIRLS_AI_ENDPOINT` durante la compilación. No guardes claves privadas en variables `VITE_*`.

## Variantes coleccionables

Link utiliza las cinco rarezas oficiales (Normal, Rara, Épica, Legendaria y Celestial) y permite elegir una apariencia por personaje. La selección se guarda localmente y en Link Sync. Los desbloqueos y Fragmentos de Aura siguen siendo propiedad del videojuego ElemGirls; Link no altera ni inventa el inventario del juego. Los retratos generados se guardan por personaje y rareza.

## Datos y canon

ElemGirls Link no mantiene una copia independiente del roster: consume `src/catalog.json` y los retratos del repositorio ElemGirls para que IDs, nombres y personajes sigan siendo compartidos.
