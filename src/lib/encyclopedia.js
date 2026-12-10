const esc = (value = "") => String(value ?? "").replace(/[&<>"']/g, (char) => ({
  "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
})[char]);
const show = (value) => value === null || value === undefined || value === "" ? "No establecido en el canon disponible." : esc(value);
const list = (values) => Array.isArray(values) && values.length ? values.map(esc).join(", ") : "Sin datos registrados.";
const section = (title, rows) => `<section class="encyclopedia-section"><h4>${esc(title)}</h4><div class="encyclopedia-facts">${rows.map(([label, value]) => `<div><small>${esc(label)}</small><p>${value}</p></div>`).join("")}</div></section>`;

export function encyclopediaMarkup(catalog, query, group, selectedId) {
  const normalized = query.trim().toLocaleLowerCase("es");
  const groups = ["Todas", ...new Set(catalog.map((girl) => girl.group))];
  const matches = catalog.filter((girl) => {
    const inGroup = group === "Todas" || girl.group === group;
    const profile = girl.encyclopediaProfile;
    const searchable = [girl.id, girl.name, girl.group, girl.species, girl.personality, girl.description,
      ...(girl.friendships || []), ...(profile?.emochi?.knowledge || [])].join(" ").toLocaleLowerCase("es");
    return inGroup && (!normalized || searchable.includes(normalized));
  });
  const selected = matches.find((girl) => girl.id === selectedId) || matches[0] || null;
  const profile = selected?.encyclopediaProfile;
  const appearance = profile?.appearance || {};
  const personality = profile?.personality || {};
  const identity = profile?.identity || {};
  const daily = profile?.dailyLife || {};
  const relationships = profile?.relationships || {};
  const story = profile?.story || {};
  const abilities = profile?.abilities || {};
  const emochi = profile?.emochi || {};
  const metadata = profile?.metadata || {};

  return `<div class="modal-backdrop encyclopedia-backdrop" id="encyclopedia-modal">
    <section class="encyclopedia-modal" role="dialog" aria-modal="true" aria-labelledby="encyclopedia-title">
      <header class="encyclopedia-heading">
        <div><span class="eyebrow">ARCHIVO OFICIAL · UNIVERSO ELEM GIRLS</span><h2 id="encyclopedia-title">📚 Enciclopedia ElemGirls</h2>
          <p>250 fichas individuales conectadas al catálogo oficial.</p></div>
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
            <div class="encyclopedia-identity"><span class="eyebrow">${esc(selected.id)} · FICHA OFICIAL</span><h3>${esc(selected.name)} ${esc(selected.emoji)}</h3><p>${show(selected.personality)}</p><small>${esc(metadata.profileCompleteness || "Ficha base")} · ${profile ? "Enciclopedia extendida conectada" : "Esperando publicación de enciclopedia extendida"}</small></div>
          </div>
          ${section("Identidad", [["Grupo", show(identity.group || selected.group)], ["Especie / categoría", show(identity.species || selected.species)], ["Elemento", show(identity.element)], ["Capítulo", show(selected.chapter)], ["Color oficial", show(appearance.officialColor || selected.color)], ["Presencia actual", selected.presentDay ? "Presente · Ciudad de Lumina" : "No confirmada"]])}
          ${section("Apariencia", [["Descripción", show(appearance.description)], ["Cabello", show(appearance.hair)], ["Ojos", show(appearance.eyes)], ["Vestimenta", show(appearance.clothing)], ["Accesorios", list(appearance.accessories)]])}
          ${section("Personalidad", [["Rasgo principal", show(personality.main || selected.personality)], ["Descripción oficial", show(personality.description || selected.description)], ["Virtudes", list(personality.virtues)], ["Gustos", list(personality.likes)], ["Disgustos", list(personality.dislikes)], ["Sueños", list(personality.dreams)]])}
          ${section("Vida cotidiana", [["Residencia", show(daily.residence || (selected.presentDay ? "Ciudad de Lumina" : null))], ["Rutina", list(daily.routine)], ["Pasatiempos", list(daily.hobbies)], ["Lugares favoritos", list(daily.favoritePlaces)], ["Comidas favoritas", list(daily.favoriteFood)]])}
          ${section("Relaciones", [["Amistades", list(relationships.friends?.length ? relationships.friends : selected.friendships)], ["Mejores amigas", list(relationships.bestFriends)], ["Familia", list(relationships.family)], ["Rivalidades", list(relationships.rivals)]])}
          ${section("Historia", [["Origen", show(story.origin)], ["Historia", show(story.background || selected.description)], ["Acontecimientos", list(story.importantEvents)], ["Recuerdos", list(story.memories)], ["Objetivos", list(story.futureGoals)]])}
          ${section("Habilidades", [["Poderes", list(abilities.powers)], ["Técnicas", list(abilities.techniques)], ["Habilidades pasivas", list(abilities.passiveSkills)], ["Limitaciones", list(abilities.limitations)]])}
          ${section("Emochi", [["Identidad IA", show(emochi.identity)], ["Personalidad IA", show(emochi.personality)], ["Voz y comportamiento", show(emochi.voice || emochi.behavior)], ["Conocimiento disponible", list(emochi.knowledge)]])}
          <p class="encyclopedia-canon-note">Los campos sin información indican datos todavía no establecidos; Emochi no debe presentarlos como hechos oficiales.</p>
          <button class="send-button encyclopedia-chat" id="encyclopedia-chat" data-chat-id="${esc(selected.id)}">Conversar con ${esc(selected.name)} ↗</button>` : '<div class="encyclopedia-empty-detail">Selecciona una ficha para consultar sus datos.</div>'}
        </article>
      </div>
      <footer class="encyclopedia-footer"><span>Fuente: Reaccionador2Jeje/ElemGirls</span><span>Ficha extendida sincronizada para Emochi.</span></footer>
    </section>
  </div>`;
}
