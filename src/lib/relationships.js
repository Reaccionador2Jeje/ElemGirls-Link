const esc = (value = "") => String(value ?? "").replace(/[&<>"']/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char]);
const normalize = (value) => String(value ?? "").trim().toLocaleLowerCase("es");

function resolveFriendshipTarget(value, catalog, byId, byName) {
  const raw = typeof value === "string" ? value : value?.id || value?.characterId || value?.name || value?.target;
  if (!raw) return null;
  return byId.get(String(raw).trim().toUpperCase()) || byName.get(normalize(raw)) || null;
}

function collectFriendships(catalog) {
  const byId = new Map(catalog.map((girl) => [String(girl.id).toUpperCase(), girl]));
  const byName = new Map(catalog.map((girl) => [normalize(girl.name), girl]));
  const edges = new Map();

  for (const source of catalog) {
    const entries = Array.isArray(source.friendships) ? source.friendships : [];
    for (const entry of entries) {
      const target = resolveFriendshipTarget(entry, catalog, byId, byName);
      if (!target || target.id === source.id) continue;
      const pair = [String(source.id), String(target.id)].sort();
      const key = pair.join("::");
      const relationType = typeof entry === "object" && entry ? (entry.type || entry.relationship || "Amistad") : "Amistad";
      if (!edges.has(key)) edges.set(key, { a: byId.get(pair[0].toUpperCase()) || source, b: byId.get(pair[1].toUpperCase()) || target, type: relationType });
    }
  }
  return [...edges.values()];
}

export function relationshipsMarkup(catalog, query = "") {
  const term = normalize(query);
  const edges = collectFriendships(catalog);
  const visibleEdges = edges.filter(({ a, b, type }) => !term || [a.name, a.id, b.name, b.id, a.group, b.group, type].some((value) => normalize(value).includes(term)));
  const groups = [...new Set(catalog.map((girl) => girl.group))].map((name) => ({
    name,
    girls: catalog.filter((girl) => girl.group === name)
  })).map((group) => ({
    ...group,
    girls: group.girls.filter((girl) => !term || [girl.id, girl.name, girl.group, girl.species, girl.personality].some((value) => normalize(value).includes(term)))
  })).filter((group) => group.girls.length);
  const visible = groups.reduce((sum, group) => sum + group.girls.length, 0);
  const registeredEntries = catalog.reduce((sum, girl) => sum + (Array.isArray(girl.friendships) ? girl.friendships.length : 0), 0);
  const relationMarkup = visibleEdges.map(({ a, b, type }) => `<article class="relationship-link">
    <button class="relationship-link-person" data-relationship-id="${esc(a.id)}" style="--node-color:${esc(a.color || "#b8d8ff")}"><span>${esc(a.emoji || "✦")}</span><b>${esc(a.name)}</b><small>${esc(a.id)}</small></button>
    <span class="relationship-link-line" aria-label="${esc(type)}"><i></i><b>${esc(type)}</b><i></i></span>
    <button class="relationship-link-person" data-relationship-id="${esc(b.id)}" style="--node-color:${esc(b.color || "#b8d8ff")}"><span>${esc(b.emoji || "✦")}</span><b>${esc(b.name)}</b><small>${esc(b.id)}</small></button>
  </article>`).join("");

  return `<div class="modal-backdrop relationships-backdrop" id="relationships-modal">
    <section class="relationships-modal" role="dialog" aria-modal="true" aria-labelledby="relationships-title">
      <header class="relationships-heading">
        <div><span class="eyebrow">RED OFICIAL · UNIVERSO ELEM GIRLS</span><h2 id="relationships-title">🕸️ Mapa de relaciones</h2>
          <p>Explora los grupos y las amistades registradas en el catálogo oficial.</p></div>
        <button class="icon-button" id="relationships-close" aria-label="Cerrar mapa">×</button>
      </header>
      <div class="relationships-summary">
        <div><strong>${catalog.length}</strong><span>personajes</span></div>
        <div><strong>${new Set(catalog.map((girl) => girl.group)).size}</strong><span>grupos oficiales</span></div>
        <div><strong>${edges.length}</strong><span>amistades únicas</span></div>
      </div>
      <label class="relationships-search"><span>⌕</span><input id="relationships-search" type="search" value="${esc(query)}" placeholder="Buscar personaje, grupo o ID..." autocomplete="off"></label>
      <div class="relationships-groups">
        <section class="relationship-network">
          <header><span class="relationship-cluster-mark">♡</span><div><h3>Conexiones oficiales</h3><small>${visibleEdges.length} de ${edges.length} amistades visibles · ${registeredEntries} registros en el catálogo</small></div></header>
          ${relationMarkup || (edges.length ? '<p class="relationships-empty">No hay conexiones que coincidan con esa búsqueda.</p>' : '<p class="relationships-empty">Todavía no hay amistades registradas en el catálogo. Cuando se añadan IDs o nombres oficiales en <code>friendships</code>, las conexiones aparecerán aquí automáticamente.</p>')}
        </section>
        ${groups.map((group) => `<section class="relationship-cluster">
          <header><span class="relationship-cluster-mark">✦</span><div><h3>${esc(group.name)}</h3><small>${group.girls.length} ${group.girls.length === 1 ? "ElemGirl" : "ElemGirls"} visibles</small></div></header>
          <div class="relationship-nodes">${group.girls.map((girl) => `<button class="relationship-node" data-relationship-id="${esc(girl.id)}" style="--node-color:${esc(girl.color || "#b8d8ff")}">
            <span>${esc(girl.emoji || "✦")}</span><b>${esc(girl.name)}</b><small>${esc(girl.id)}</small>
          </button>`).join("")}</div>
        </section>`).join("") || '<p class="relationships-empty">No hay personajes que coincidan con esa búsqueda.</p>'}
      </div>
      <footer class="relationships-note">
        <b>Datos canónicos:</b> las conexiones se leen directamente de <code>friendships</code>. Se aceptan IDs oficiales, nombres exactos y objetos con <code>id</code>, <code>name</code> o <code>type</code>. Los vínculos duplicados y recíprocos se muestran una sola vez; no se crean amistades automáticamente.
        <span>${visible} de ${catalog.length} personajes mostrados · Pulsa cualquier personaje para abrir su ficha.</span>
      </footer>
    </section>
  </div>`;
}
