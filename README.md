# ElemGirls Link

Sitio oficial de chatbots conectables del universo ElemGirls. Es un proyecto independiente del videojuego **ElemGirls**.

## Funciones
- Catálogo oficial de 100 personajes (EG-001 a EG-100), leído directamente desde el mismo archivo `src/catalog.json` del repositorio [ElemGirls](https://github.com/Reaccionador2Jeje/ElemGirls). No se mantiene una copia paralela: nombres, grupos, personalidad, descripción, colores, emojis y rutas de retratos proceden de esas fichas.
- Conversaciones individuales por personaje.
- Salas compartidas: conecta hasta cinco chicas adicionales a una conversación.
- Historial local persistente por sala mediante localStorage.
- Búsqueda y filtros por grupo.
- Adaptador para conectar un backend de IA sin exponer claves privadas en el navegador.

## Desarrollo

```sh
npm install
npm run dev
npm run build
```

## Conectar un motor de IA

El sitio funciona sin claves en el navegador. Para habilitar respuestas generativas, configura `VITE_ELEMGIRLS_AI_ENDPOINT` en el entorno de compilación con una URL de backend propia.

El backend recibe un POST JSON con:
- `character`: ficha oficial de la ElemGirl que debe responder.
- `participants`: personajes conectados a la sala.
- `message`: mensaje actual.
- `history`: últimos mensajes del chat.
- `product`: `ElemGirls Link`.

Debe responder JSON: `{ "reply": "texto de la personaje" }`.

No coloques claves de proveedores de IA en variables `VITE_*`: esas variables quedan visibles en el navegador. El modo incluido sin endpoint es una demostración local basada en las fichas; no se presenta como un modelo generativo.

## Datos y canon

ElemGirls Link no mantiene una copia independiente del roster: consume `src/catalog.json` y los retratos del repositorio ElemGirls para que IDs, nombres y personajes sigan siendo compartidos entre ambos proyectos.
