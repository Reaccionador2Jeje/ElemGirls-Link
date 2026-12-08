const CATALOG_URL = "https://raw.githubusercontent.com/Reaccionador2Jeje/ElemGirls/main/src/catalog.json";
const CHARACTER_ASSET_BASE = "https://raw.githubusercontent.com/Reaccionador2Jeje/ElemGirls/main/public/characters/";

export async function loadCatalog() {
  const response = await fetch(CATALOG_URL, { cache: "no-cache" });
  if (!response.ok) throw new Error(`No se pudo cargar el catálogo oficial (HTTP ${response.status}).`);
  const catalog = await response.json();
  if (!Array.isArray(catalog) || catalog.length !== 100) {
    throw new Error("El catálogo oficial debe contener las 100 ElemGirls.");
  }
  const ids = new Set(catalog.map((girl) => girl.id));
  if (ids.size !== 100 || catalog.some((girl) => !girl.id || !girl.name)) {
    throw new Error("El catálogo contiene identificadores o personajes inválidos.");
  }
  return catalog.map((girl) => ({
    ...girl,
    imageUrl: `${CHARACTER_ASSET_BASE}${girl.id}.svg`
  }));
}
