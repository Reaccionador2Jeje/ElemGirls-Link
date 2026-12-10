const esc = (value = "") => String(value ?? "").replace(/[&<>"']/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char]);
const normalize = (value) => String(value ?? "").trim().toLocaleLowerCase("es");

export function relationshipsMarkup(catalog, query = "") {
  const term = normalize(query);
  const groups = [...new Set(catalog.map((girl) => girl.group))].map((name) => ({
    name,
    girls: catalog.filter((girl) => girl.group === name)
  })).map((group) => ({
    ...group,
    girls: group.girls.filter((girl) => !term || [girl.id, girl.name, girl.group, girl.species, girl.personality].some((value) => normalize(value).includes(term)))
  })).filter((group) => group.girls.length);
  const visible = groups.reduce((sum, group) => sum + group.girls.length, 0);
  const registered = catalog.reduce((sum, girl) => sum + (Array.isArray(girl.friendships) ? girl.friendships.length : 0), 0);

  return `<div class="modal-backdrop relationships-backdrop" id="relationships-modal">
    <section class="relationships-modal" role="dialog" aria-modal="true" aria-labelledby="relationships-title">
      <header class="relationships-heading">
        <div><span class="eyebrow">RED OFICIAL · UNIVERSO ELEM GIRLS</span><h2 id="relationships-title">🕸️ Mapa de relaciones</h2>
          <p>Explora cómo se organiza el universo de las 250 ElemGirls.</p></div>
        <button class="icon-button" id="relationships-close" aria-label="Cerrar mapa">×</button>
      </header>
      <div class="relationships-summary">
        <div><strong>${catalog.length}</strong><span>personajes</span></div>
        <div><strong>${new Set(catalog.map((girl) => girl.group)).size}</strong><span>grupos oficiales</span></div>
        <div><strong>${registered}</strong><span>vínculos de amistad registrados</span></div>
      </div>
      <label class="relationships-search"><span>⌕</span><input id="relationships-search" type="search" value="${esc(query)}" placeholder="Buscar personaje, grupo o ID..." autocomplete="off"></label>
      <div class="relationships-groups">
        ${groups.map((group) => `<section class="relationship-cluster">
          <header><span class="relationship-cluster-mark">✦</span><div><h3>${esc(group.name)}</h3><small>${group.girls.length} ${group.girls.length === 1 ? "ElemGirl" : "ElemGirls"} visibles</small></div></header>
          <div class="relationship-nodes">${group.girls.map((girl) => `<button class="relationship-node" data-relationship-id="${esc(girl.id)}" style="--node-color:${esc(girl.color || "#b8d8ff")}">
            <span>${esc(girl.emoji || "✦")}</span><b>${esc(girl.name)}</b><small>${esc(girl.id)}</small>
          </button>`).join("")}</div>
        </section>`).join("") || '<p class="relationships-empty">No hay personajes que coincidan con esa búsqueda.</p>'}
      </div>
      <footer class="relationships-note">
        <b>Sobre los vínculos:</b> el catálogo actual todavía no registra amistades entre personajes. Por eso el mapa muestra grupos oficiales y no dibuja amistades inventadas. Cuando se añadan relaciones canónicas a <code>friendships</code>, podremos conectarlas aquí.
        <span>${visible} de ${catalog.length} personajes mostrados · Pulsa una ElemGirl para abrir su ficha.</span>
      </footer>
    </section>
  </div>`;
}
