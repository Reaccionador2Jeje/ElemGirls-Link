const CATALOG_URL = "https://raw.githubusercontent.com/Reaccionador2Jeje/ElemGirls/main/src/catalog.json";
const CHARACTER_ASSET_BASE = "https://raw.githubusercontent.com/Reaccionador2Jeje/ElemGirls/main/public/characters/";

function validateCatalog(catalog) {
  if (!Array.isArray(catalog) || catalog.length !== 250) {
    throw new Error("El catálogo oficial debe contener las 250 ElemGirls.");
  }

  const ids = new Set();
  for (const girl of catalog) {
    if (!girl || !/^EG-\d{3}$/.test(girl.id || "") || !girl.name || !girl.group || !girl.image) {
      throw new Error("El catálogo oficial contiene una ficha incompleta o inválida.");
    }
    if (ids.has(girl.id)) {
      throw new Error(`El catálogo oficial repite el identificador ${girl.id}.`);
    }
    if (!girl.image.startsWith("./characters/")) {
      throw new Error(`La imagen oficial de ${girl.id} tiene una ruta inesperada.`);
    }
    ids.add(girl.id);
  }
  if (ids.size !== 250 || !catalog.some((girl) => girl.id === "EG-250")) {
    throw new Error("El catálogo oficial debe incluir las identidades EG-001 a EG-250.");
  }
}

export async function loadCatalog() {
  const response = await fetch(CATALOG_URL, { cache: "no-cache" });
  if (!response.ok) throw new Error(`No se pudo cargar el catálogo oficial (HTTP ${response.status}).`);

  const catalog = await response.json();
  validateCatalog(catalog);

  // La ficha del videojuego es la fuente de verdad: nombre, grupo,
  // personalidad, descripción, emoji, color e imagen no se duplican aquí.
  return catalog.map((girl) => ({
    ...girl,
    imageUrl: new URL(girl.image.replace("./characters/", ""), CHARACTER_ASSET_BASE).href
  }));
}
