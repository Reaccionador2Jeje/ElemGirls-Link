const esc = (value = "") => String(value).replace(/[&<>"']/g, (char) => ({
  "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
})[char]);

export function encyclopediaMarkup(catalog, query, group, selectedId) {
  const normalized = query.trim().toLocaleLowerCase("es");
  const groups = ["Todas", ...new Set(catalog.map((girl) => girl.group))];
  const matches = catalog.filter((girl) => {
    const inGroup = group === "Todas" || girl.group === group;
    const haystack = [girl.id, girl.name, girl.group, girl.species, girl.personality, girl.description,
      ...(Array.isArray(girl.friendships) ? girl.friendships : [])].join(" ").toLocaleLowerCase("es");
    return inGroup && (!normalized || haystack.includes(normalized));
  });
  const selected = matches.find((girl) => girl.id === selectedId) || matches[0] || null;

  return `<div class="modal-backdrop encyclopedia-backdrop" id="encyclopedia-modal">
    <section class="encyclopedia-modal" role="dialog" aria-modal="true" aria-labelledby="encyclopedia-title">
      <header class="encyclopedia-heading">
        <div><span class="eyebrow">ARCHIVO OFICIAL · UNIVERSO ELEM GIRLS</span><h2 id="encyclopedia-title">📚 Enciclopedia ElemGirls</h2>
          <p>Consulta las fichas oficiales de las 250 personajes de Lumina.</p></div>
        <button class="icon-button" id="encyclopedia-close" aria-label="Cerrar enciclopedia">×</button>
      </header>
      <div class="encyclopedia-tools">
        <label class="encyclopedia-search"><span>⌕</span><input id="encyclopedia-search" type="search" value="${esc(query)}" placeholder="Buscar por nombre, ID, especie, personalidad..." autocomplete="off"></label>
        <select id="encyclopedia-group" aria-label="Filtrar por grupo">${groups.map((item) => `<option value="${esc(item)}" ${group === item ? "selected" : ""}>${esc(item)}</option>`).join("")}</select>
        <span class="encyclopedia-count">${matches.length} / ${catalog.length} fichas</span>
      </div>
      <div class="encyclopedia-content">
        <nav class="encyclopedia-results" aria-label="Personajes encontrados">
          ${matches.map((girl) => `<button class="encyclopedia-entry ${selected?.id === girl.id ? "active" : ""}" data-encyclopedia-id="${esc(girl.id)}">
            <img src="${esc(girl.imageUrl)}" alt="" loading="lazy" onerror="this.hidden=true">
            <span><b>${esc(girl.name)}</b><small>${esc(girl.id)} · ${esc(girl.group)}</small></span><i>${esc(girl.emoji)}</i>
          </button>`).join("") || '<p class="encyclopedia-empty">No encontramos fichas con esos criterios.</p>'}
        </nav>
        <article class="encyclopedia-detail">
          ${selected ? `<div class="encyclopedia-profile">
            <div class="encyclopedia-portrait" style="--girl-color:${esc(selected.color)}"><img src="${esc(selected.imageUrl)}" alt="Retrato oficial de ${esc(selected.name)}" onerror="this.hidden=true"><span>${esc(selected.emoji)}</span></div>
            <div class="encyclopedia-identity"><span class="eyebrow">${esc(selected.id)} · FICHA OFICIAL</span><h3>${esc(selected.name)} ${esc(selected.emoji)}</h3><p>${esc(selected.personality)}</p></div>
          </div>
          <div class="encyclopedia-facts">
            <div><small>Grupo</small><b>${esc(selected.group)}</b></div>
            <div><small>Especie / categoría</small><b>${esc(selected.species)}</b></div>
            <div><small>Capítulo</small><b>${esc(selected.chapter)}</b></div>
            <div><small>Época</small><b>${selected.presentDay ? "Presente · Ciudad de Lumina" : "Según canon oficial"}</b></div>
            <div class="wide"><small>Descripción</small><p>${esc(selected.description)}</p></div>
            <div class="wide"><small>Amistades registradas</small><p>${Array.isArray(selected.friendships) && selected.friendships.length ? selected.friendships.map(esc).join(", ") : "Todavía no hay amistades registradas en esta ficha."}</p></div>
          </div>
          <button class="send-button encyclopedia-chat" id="encyclopedia-chat" data-chat-id="${esc(selected.id)}">Conversar con ${esc(selected.name)} ↗</button>` : '<div class="encyclopedia-empty-detail">Selecciona una ficha para consultar sus datos.</div>'}
        </article>
      </div>
      <footer class="encyclopedia-footer"><span>Fuente de verdad: Reaccionador2Jeje/ElemGirls · src/catalog.json</span><span>Los datos se cargan directamente del catálogo oficial.</span></footer>
    </section>
  </div>`;
}
