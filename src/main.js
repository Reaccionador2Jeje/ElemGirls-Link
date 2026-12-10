import "./styles.css";
import "./encyclopedia.css";
import { encyclopediaMarkup } from "./lib/encyclopedia.js";
import { relationshipsMarkup } from "./lib/relationships.js";
import { loadCatalog } from "./lib/catalog.js";
import { VARIANT_RARITIES, getVariant } from "./lib/variants.js";
import { getGirlReply, AI_ENABLED } from "./lib/chat-engine.js";
import { beginLinkLogin, finishLinkLogin, linkLogout, linkSyncNow, fetchLinkSync, queueLinkSync, getLinkSyncStatus } from "./lib/link-sync.js";

const STORAGE_KEY = "elemgirls-link-v1";
const IMAGE_ENDPOINT = (import.meta.env.VITE_ELEMGIRLS_AI_ENDPOINT || "https://elemgirls-link-ai.cristopheriguaran-7.workers.dev/api/chat").replace(/\/api\/chat\/?$/, "/api/image");
const IMAGE_DB_NAME = "elemgirls-link-portraits";
const state = {
  catalog: [],
  mobileTab: "chat",
  showEncyclopedia: false,
  showRelationships: false,
  relationshipQuery: "",
  encyclopediaQuery: "",
  encyclopediaGroup: "Todas",
  encyclopediaSelectedId: null,
  variantSelections: {},
  selectedId: null,
  connectedIds: [],
  conversations: {},
  rooms: {},
  roomMeta: {},
  roomSearch: "",
  roomFilter: "all",
  memories: {},
  showMemories: false,
  profile: { displayName: "", about: "", interests: "", tone: "natural", detail: "balanced" },
  showProfile: false,
  account: null,
  showAccount: false,
  syncMessage: "",
  activeRoomId: null,
  query: "",
  filter: "Todas",
  busy: false,
  imageBusyId: null,
  showRecovery: false,
  voiceActive: false,
  voiceRecognition: null,
  voiceName: "",
  recovery: { team: ["", "", ""], phase: 0, completed: false, log: [] }
};

const app = document.querySelector("#app");
const $ = (selector, root = document) => root.querySelector(selector);
const escapeHtml = (value = "") => String(value).replace(/[&<>"']/g, (char) => ({
  "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
})[char]);

function loadSaved() {
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || "{}");
    state.conversations = saved.conversations || {};
    state.rooms = saved.rooms && typeof saved.rooms === "object" ? saved.rooms : {};
    state.roomMeta = saved.roomMeta && typeof saved.roomMeta === "object" ? saved.roomMeta : {};
    state.memories = saved.memories && typeof saved.memories === "object" ? saved.memories : {};
    const profile = saved.profile && typeof saved.profile === "object" ? saved.profile : {};
    state.profile = { displayName: String(profile.displayName || "").slice(0, 40), about: String(profile.about || "").slice(0, 280), interests: String(profile.interests || "").slice(0, 240), tone: ["natural", "energetic", "calm", "concise"].includes(profile.tone) ? profile.tone : "natural", detail: ["brief", "balanced", "detailed"].includes(profile.detail) ? profile.detail : "balanced" };
    state.activeRoomId = typeof saved.activeRoomId === "string" ? saved.activeRoomId : null;
    state.connectedIds = Array.isArray(saved.connectedIds) ? saved.connectedIds : [];
    state.selectedId = typeof saved.selectedId === "string" ? saved.selectedId : null;
    state.variantSelections = saved.variantSelections && typeof saved.variantSelections === "object" ? saved.variantSelections : {};
    state.voiceName = typeof saved.voiceName === "string" ? saved.voiceName : "";
    const recovery = saved.recovery && typeof saved.recovery === "object" ? saved.recovery : {};
    state.recovery = { team: Array.isArray(recovery.team) ? recovery.team.slice(0, 3) : ["", "", ""], phase: Math.max(0, Math.min(4, Number(recovery.phase) || 0)), completed: Boolean(recovery.completed), log: Array.isArray(recovery.log) ? recovery.log.slice(-12) : [] };
  } catch {
    state.conversations = {};
    state.rooms = {};
    state.roomMeta = {};
    state.memories = {};
    state.activeRoomId = null;
    state.connectedIds = [];
    state.selectedId = null;
    state.variantSelections = {};
    state.recovery = { team: ["", "", ""], phase: 0, completed: false, log: [] };
  }
}

function save() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify({
    conversations: state.conversations,
    rooms: state.rooms,
    roomMeta: state.roomMeta,
    memories: state.memories,
    profile: state.profile,
    activeRoomId: state.activeRoomId,
    connectedIds: state.connectedIds,
    selectedId: state.selectedId,
    variantSelections: state.variantSelections,
    voiceName: state.voiceName,
    recovery: state.recovery
  }));
  if (state.account) queueLinkSync(exportSyncPayload());
}

function exportSyncPayload() {
  return { schemaVersion: 1, variantSelections: state.variantSelections, conversations: state.conversations, rooms: state.rooms, roomMeta: state.roomMeta, memories: state.memories, profile: state.profile, activeRoomId: state.activeRoomId, connectedIds: state.connectedIds, selectedId: state.selectedId, voiceName: state.voiceName, recovery: state.recovery, updatedAt: new Date().toISOString() };
}
function mergeSyncPayload(remote) {
  if (!remote || remote.schemaVersion !== 1) return;
  const local = exportSyncPayload();
  const conversations = { ...(remote.conversations || {}) };
  for (const [key, messages] of Object.entries(local.conversations || {})) {
    const combined = [...(conversations[key] || []), ...(Array.isArray(messages) ? messages : [])], seen = new Set();
    conversations[key] = combined.filter((message) => { const signature = JSON.stringify(message); if (seen.has(signature)) return false; seen.add(signature); return true; }).slice(-500);
  }
  const memories = { ...(remote.memories || {}) };
  for (const [id, entries] of Object.entries(local.memories || {})) memories[id] = [...new Set([...(memories[id] || []), ...(Array.isArray(entries) ? entries : [])])].slice(0, 20);
  const localHasProfile = local.profile && JSON.stringify(local.profile) !== JSON.stringify({ displayName: "", about: "", interests: "", tone: "natural", detail: "balanced" });
  state.conversations = conversations;
  state.rooms = { ...(remote.rooms || {}), ...(local.rooms || {}) };
  state.roomMeta = { ...(remote.roomMeta || {}), ...(local.roomMeta || {}) };
  state.memories = memories;
  state.profile = localHasProfile ? local.profile : (remote.profile || local.profile);
  state.activeRoomId = local.activeRoomId || remote.activeRoomId || null;
  state.connectedIds = local.connectedIds?.length ? local.connectedIds : (remote.connectedIds || []);
  state.selectedId = local.selectedId || remote.selectedId || state.selectedId;
  state.variantSelections = { ...(remote.variantSelections || {}), ...(local.variantSelections || {}) };
  state.voiceName = local.voiceName || remote.voiceName || "";
  state.recovery = local.recovery?.log?.length ? local.recovery : (remote.recovery || local.recovery);
}

function openPortraitDB() {
  return new Promise((resolve, reject) => {
    if (!("indexedDB" in window)) return reject(new Error("Este navegador no permite guardar retratos localmente."));
    const request = indexedDB.open(IMAGE_DB_NAME, 1);
    request.onupgradeneeded = () => {
      if (!request.result.objectStoreNames.contains("portraits")) request.result.createObjectStore("portraits");
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error || new Error("No se pudo abrir el almacenamiento de retratos."));
  });
}

async function loadPortraits() {
  try {
    const db = await openPortraitDB();
    const portraits = await new Promise((resolve, reject) => {
      const request = db.transaction("portraits", "readonly").objectStore("portraits").getAll();
      request.onsuccess = () => resolve(request.result || []);
      request.onerror = () => reject(request.error);
    });
    const ids = await new Promise((resolve, reject) => {
      const request = db.transaction("portraits", "readonly").objectStore("portraits").getAllKeys();
      request.onsuccess = () => resolve(request.result || []);
      request.onerror = () => reject(request.error);
    });
    for (let i = 0; i < ids.length; i++) {
      const key = String(ids[i] || "");
      if (key.startsWith("v3:")) {
        const girl = state.catalog.find((item) => item.id === key.slice(3));
        if (girl && typeof portraits[i] === "string") girl.imageUrl = portraits[i];
        continue;
      }
      if (key.startsWith("v4:")) {
        const [, id, rarity] = key.split(":");
        const girl = state.catalog.find((item) => item.id === id);
        if (girl && typeof portraits[i] === "string" && VARIANT_RARITIES.some((item) => item.id === rarity)) {
          girl.variantImages ||= {};
          girl.variantImages[rarity] = portraits[i];
        }
      }
    }
    db.close();
  } catch (error) {
    console.warn("Retratos guardados no disponibles:", error);
  }
}

async function savePortrait(id, rarity, dataURI) {
  const db = await openPortraitDB();
  await new Promise((resolve, reject) => {
    const transaction = db.transaction("portraits", "readwrite");
    transaction.objectStore("portraits").put(dataURI, `v4:${id}:${rarity}`);
    transaction.oncomplete = resolve;
    transaction.onerror = () => reject(transaction.error);
  });
  db.close();
}

async function buildVisualBible(girl) {
  const bible = { bodyMaterial: 'not specified in canon; preserve official humanoid anatomy', skin: 'natural organic skin, not liquid, crystal, metal, stone or fur', hair: '', eyes: '', outfit: 'fabric clothing; preserve official silhouette', anatomy: 'no invented animal ears, tails, horns or wings', palette: [], gradients: {} };
  try {
    const response = await fetch(girl.imageUrl, { cache: 'force-cache' });
    if (!response.ok) throw new Error('SVG unavailable');
    const source = await response.text();
    const doc = new DOMParser().parseFromString(source, 'image/svg+xml');
    const svg = doc.documentElement;
    for (const name of ['hairGrad','skinGrad','outfitGrad','bgGrad','auraGrad']) {
      const gradient = svg.querySelector('#' + name);
      if (!gradient) continue;
      const colors = [...gradient.querySelectorAll('stop')].map((stop) => stop.getAttribute('stop-color')).filter(Boolean);
      if (colors.length) bible.gradients[name] = [...new Set(colors)];
    }
    bible.palette = [...new Set([...source.matchAll(/(?:stop-color|fill|stroke)="(#[0-9a-fA-F]{6})"/g)].map((m) => m[1]))].slice(0, 24);
    if (bible.gradients.hairGrad) bible.hair = bible.gradients.hairGrad.join(', ');
    if (bible.gradients.skinGrad) bible.skin = 'organic skin, official colors ' + bible.gradients.skinGrad.join(', ');
    if (bible.gradients.outfitGrad) bible.outfit = 'fabric clothing, official colors ' + bible.gradients.outfitGrad.join(', ');
    const eyeGroups = [...svg.querySelectorAll('g[transform]')].filter((group) => group.querySelectorAll('ellipse').length >= 2);
    const irisColors = eyeGroups.map((group) => group.querySelectorAll('ellipse')[1].getAttribute('fill')).filter(Boolean);
    if (irisColors.length) bible.eyes = 'official iris colors: ' + [...new Set(irisColors)].join(', ');
    bible.svgFeatures = [...source.matchAll(/<!--\\s*([^>]+?)\\s*-->/g)].map((match) => match[1].trim()).slice(0, 24);
    bible.svgLabel = svg.getAttribute('aria-label') || girl.name;
    const svgBlob = new Blob([source], { type: 'image/svg+xml' });
    const objectUrl = URL.createObjectURL(svgBlob);
    try {
      const reference = new Image();
      reference.decoding = 'async';
      reference.src = objectUrl;
      await reference.decode();
      const canvas = document.createElement('canvas');
      canvas.width = 512;
      canvas.height = 512;
      const context = canvas.getContext('2d');
      context.fillStyle = '#ffffff';
      context.fillRect(0, 0, 512, 512);
      const scale = Math.min(512 / reference.width, 512 / reference.height);
      const width = reference.width * scale;
      const height = reference.height * scale;
      context.drawImage(reference, (512 - width) / 2, (512 - height) / 2, width, height);
      bible.referenceImage = canvas.toDataURL('image/jpeg', 0.88).split(',')[1];
    } finally { URL.revokeObjectURL(objectUrl); }
  } catch { bible.referenceWarning = 'Official SVG unavailable; do not invent materials or anatomy.'; }
  return bible;
}

async function generatePortrait() {
  const girl = activeGirl();
  if (!girl || state.imageBusyId) return;
  const rarityId = activeVariantId(girl);
  const rarity = getVariant(rarityId);
  state.imageBusyId = girl.id;
  render();
  try {
    const visualBible = await buildVisualBible(girl);
    const response = await fetch(IMAGE_ENDPOINT, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        character: {
          id: girl.id,
          name: girl.name,
          personality: girl.personality,
          description: girl.description,
          group: girl.group,
          species: girl.species,
          emoji: girl.emoji,
          color: girl.color,
          variantId: rarityId,
          visualBible,
          referenceImage: visualBible.referenceImage
        },
        style: "soft pastel fantasy anime illustration, consistent character sheet quality",
        variantId: rarityId
      })
    });
    const result = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(result.error || `Cloudflare Workers AI respondió HTTP ${response.status}.`);
    if (!result.image) throw new Error("El modelo no devolvió una imagen.");
    const dataURI = `data:${result.mimeType || "image/jpeg"};base64,${result.image}`;
    girl.variantImages ||= {};
    girl.variantImages[rarityId] = dataURI;
    try { await savePortrait(girl.id, rarityId, dataURI); }
    catch (storageError) { console.warn("No se pudo guardar el retrato:", storageError); }
  } catch (error) {
    alert(`No se pudo generar el retrato ${rarity.label} de ${girl.name}: ${error.message}`);
  } finally {
    state.imageBusyId = null;
    render();
  }
}

function activeGirl() {
  return state.catalog.find((girl) => girl.id === state.selectedId);
}

function activeVariantId(girl) {
  return state.variantSelections[girl?.id] || "normal";
}

function portraitUrl(girl) {
  if (!girl) return "";
  return girl.variantImages?.[activeVariantId(girl)] || girl.imageUrl;
}

function withVariant(girl) {
  return { ...girl, variantId: activeVariantId(girl), variantLabel: getVariant(activeVariantId(girl)).label };
}

function conversationKey() {
  return state.activeRoomId || [state.selectedId, ...state.connectedIds.filter((id) => id !== state.selectedId).sort()].join("::");
}

function createRoom() {
  const id = `room-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  state.activeRoomId = id;
  state.rooms[id] = { selectedId: state.selectedId, connectedIds: [...state.connectedIds], createdAt: new Date().toISOString() };
  state.roomMeta[id] = { title: "", favorite: false, pinned: false, updatedAt: new Date().toISOString() };
  state.conversations[id] = [];
  save();
}

function currentMessages() {
  return state.conversations[conversationKey()] || [];
}

function groups() {
  return ["Todas", ...new Set(state.catalog.map((girl) => girl.group))];
}

function roomTitle(key) {
  const meta = state.roomMeta[key];
  if (meta?.title?.trim()) return meta.title.trim();
  const ids = key.split("::").filter(Boolean);
  const room = state.rooms[key];
  const participants = room ? [room.selectedId, ...(room.connectedIds || [])] : ids;
  const names = participants.map((id) => state.catalog.find((girl) => girl.id === id)?.name || id);
  return names.join(" + ") || "Conversación";
}

function recentRoomsMarkup() {
  const query = state.roomSearch.trim().toLocaleLowerCase("es");
  const rooms = Object.entries(state.conversations)
    .filter(([, messages]) => Array.isArray(messages) && messages.length)
    .filter(([key, messages]) => {
      const meta = state.roomMeta[key] || {};
      const favorite = Boolean(meta.favorite);
      const pinned = Boolean(meta.pinned);
      if (state.roomFilter === "favorites" && !favorite) return false;
      if (state.roomFilter === "pinned" && !pinned) return false;
      if (!query) return true;
      const searchable = [roomTitle(key), ...messages.map((message) => message.text || "")].join(" ").toLocaleLowerCase("es");
      return searchable.includes(query);
    })
    .sort((a, b) => {
      const am = state.roomMeta[a[0]] || {};
      const bm = state.roomMeta[b[0]] || {};
      if (Boolean(am.pinned) !== Boolean(bm.pinned)) return am.pinned ? -1 : 1;
      const at = am.updatedAt || a[1][a[1].length - 1]?.time || "";
      const bt = bm.updatedAt || b[1][b[1].length - 1]?.time || "";
      return String(bt).localeCompare(String(at));
    })
    .slice(0, 30);
  if (!rooms.length) return '<p class="room-empty">No hay conversaciones que coincidan. Prueba otro filtro o búsqueda.</p>';
  return rooms.map(([key, messages]) => {
    const preview = messages[messages.length - 1]?.text || "Conversación";
    const meta = state.roomMeta[key] || {};
    return `<div class="room-entry ${key === conversationKey() ? "active" : ""}" data-room-entry="${escapeHtml(key)}">
      <button class="room-open" data-room-key="${escapeHtml(key)}" title="Abrir conversación">
        <span class="room-icon">${meta.pinned ? "📌" : meta.favorite ? "★" : "◌"}</span>
        <span class="room-copy"><b>${escapeHtml(roomTitle(key))}</b><small>${escapeHtml(preview.slice(0, 58))}</small></span>
        <span class="room-count">${messages.length}</span>
      </button>
      <div class="room-actions">
        <button data-room-action="favorite" data-room-id="${escapeHtml(key)}" title="${meta.favorite ? "Quitar de favoritos" : "Añadir a favoritos"}" aria-label="${meta.favorite ? "Quitar de favoritos" : "Añadir a favoritos"}">${meta.favorite ? "★" : "☆"}</button>
        <button data-room-action="pin" data-room-id="${escapeHtml(key)}" title="${meta.pinned ? "Desfijar" : "Fijar arriba"}" aria-label="${meta.pinned ? "Desfijar" : "Fijar arriba"}">${meta.pinned ? "📌" : "⌃"}</button>
        <button data-room-action="rename" data-room-id="${escapeHtml(key)}" title="Renombrar" aria-label="Renombrar">✎</button>
        <button data-room-action="delete" data-room-id="${escapeHtml(key)}" title="Eliminar" aria-label="Eliminar">×</button>
      </div>
    </div>`;
  }).join("");
}
function filteredGirls() {
  const query = state.query.trim().toLocaleLowerCase("es");
  return state.catalog.filter((girl) => {
    const matchesGroup = state.filter === "Todas" || girl.group === state.filter;
    const matchesQuery = !query || [girl.name, girl.id, girl.group, girl.species, girl.personality]
      .join(" ").toLocaleLowerCase("es").includes(query);
    return matchesGroup && matchesQuery;
  });
}

function render() {
  const girl = activeGirl();
  const messages = currentMessages();
  const connected = state.connectedIds.map((id) => state.catalog.find((item) => item.id === id)).filter(Boolean).map(withVariant);
  app.innerHTML = `
    <div class="shell">
      <header class="topbar">
        <a class="brand" href="#" aria-label="ElemGirls Link inicio">
          <span class="brand-mark">✦</span>
          <span>ElemGirls <b>Link</b><small>EL UNIVERSO CONECTADO</small></span>
        </a>
        <div class="topbar-right"><span class="online-dot"></span> 250 chicas disponibles <span class="top-divider"></span><button class="outline-button" id="encyclopedia-open">📚 Enciclopedia</button><button class="outline-button" id="relationships-open">🕸️ Relaciones</button><button class="sync-account-button" id="account-open">${state.account ? "☁ " + escapeHtml(state.account.name || "AtDev") : "🔐 Conectar AtDev"}</button><span class="saved-label">${state.account ? "Link Sync activo" : "Guardado localmente"}</span></div>
      </header>
      <main class="workspace mobile-tab-${state.mobileTab}">
        <aside class="sidebar">
          <div class="side-heading"><div><span class="eyebrow">TU UNIVERSO</span><h1>Personajes</h1></div><span class="count-pill">${state.catalog.length}</span></div>
          <label class="searchbox"><span>⌕</span><input id="search" type="search" placeholder="Buscar una ElemGirl..." value="${escapeHtml(state.query)}"></label>
          <div class="filter-wrap"><select id="group-filter" aria-label="Filtrar por grupo">${groups().map((group) => `<option ${state.filter === group ? "selected" : ""}>${escapeHtml(group)}</option>`).join("")}</select></div>
          <div class="girl-list" id="girl-list">
            ${filteredGirls().map((item) => `
              <button class="girl-row ${item.id === state.selectedId ? "active" : ""}" data-girl="${item.id}">
                <span class="mini-avatar" style="--girl-color:${item.color}"><img src="${portraitUrl(item)}" alt="" loading="lazy" onerror="this.hidden=true"><i>${item.emoji}</i></span>
                <span class="girl-info"><b>${escapeHtml(item.name)}</b><small>${escapeHtml(item.group)} · ${getVariant(activeVariantId(item)).label}</small></span>
                <span class="row-arrow">›</span>
              </button>`).join("") || '<p class="empty-list">No encontramos personajes con esa búsqueda.</p>'}
          </div>
          <section class="recent-rooms">
            <div class="rooms-heading"><span class="eyebrow">TU ACTIVIDAD</span><span>CONVERSACIONES</span></div>
            <input id="room-search" class="room-search" type="search" placeholder="Buscar en tus chats..." value="${escapeHtml(state.roomSearch)}" aria-label="Buscar conversaciones">
            <select id="room-filter" class="room-filter" aria-label="Filtrar conversaciones">
              <option value="all" ${state.roomFilter === "all" ? "selected" : ""}>Todas</option>
              <option value="favorites" ${state.roomFilter === "favorites" ? "selected" : ""}>★ Favoritas</option>
              <option value="pinned" ${state.roomFilter === "pinned" ? "selected" : ""}>📌 Fijadas</option>
            </select>
            <div id="recent-rooms-list">${recentRoomsMarkup()}</div>
          </section>
          <div class="sidebar-foot"><span class="tiny-spark">✦</span> Catálogo oficial · EG-001 a EG-250</div>
        </aside>
        <section class="chat-area">
          ${girl ? chatMarkup(girl, connected, messages) : welcomeMarkup()}
        </section>
      </main>
      <nav class="mobile-nav" aria-label="Navegación principal"><button type="button" data-mobile-tab="chat" class="${state.mobileTab === "chat" ? "active" : ""}"><span>⌂</span><small>Inicio</small></button><button type="button" data-mobile-tab="girls" class="${state.mobileTab === "girls" ? "active" : ""}"><span>✦</span><small>ElemGirls</small></button><button type="button" data-mobile-tab="activity" class="${state.mobileTab === "activity" ? "active" : ""}"><span>◷</span><small>Actividad</small></button><button type="button" data-mobile-tab="profile" class="${state.mobileTab === "profile" ? "active" : ""}"><span>♙</span><small>Perfil</small></button></nav>
      <footer class="footer"><span>ElemGirls Link</span><span>Un lugar para que las 250 historias se encuentren.</span><span>AtDev · 2026</span></footer>
    </div>
    ${state.showAccount ? accountDialogMarkup() : ""}
    ${state.showEncyclopedia ? encyclopediaMarkup(state.catalog, state.encyclopediaQuery, state.encyclopediaGroup, state.encyclopediaSelectedId || state.selectedId) : ""}
    ${state.showRelationships ? relationshipsMarkup(state.catalog, state.relationshipQuery) : ""}`;
  bindEvents();
}

function accountDialogMarkup() {
  return `<div class="modal-backdrop" id="account-modal"><section class="connect-modal account-modal">
    <div class="modal-heading"><div><span class="eyebrow">LINK SYNC · ATDEV ACCOUNTS</span><h3>☁ Tu cuenta y sincronización</h3></div><button class="icon-button" id="account-close" aria-label="Cerrar">×</button></div>
    ${state.account ? `<div class="account-identity"><span class="account-avatar">✦</span><div><b>${escapeHtml(state.account.name || "Cuenta AtDev")}</b><small>${escapeHtml(state.account.email || "")}</small></div></div><p class="profile-intro">Tu cuenta está conectada. Tus conversaciones, recuerdos, perfil y organización de chats pueden sincronizarse con otros dispositivos donde inicies sesión.</p><p class="sync-status">${escapeHtml(state.syncMessage || "Cuenta conectada con AtDev Accounts.")}</p><div class="profile-actions"><button class="outline-button" id="account-logout">Cerrar sesión</button><button class="send-button" id="sync-now">☁ Sincronizar ahora</button></div>` : `<p class="profile-intro">Inicia sesión con AtDev Accounts para guardar tus datos en la nube y recuperarlos desde otro dispositivo. La autorización se realiza mediante OAuth 2.0 + PKCE.</p><p class="sync-status">${escapeHtml(state.syncMessage || "Todavía no has conectado una cuenta.")}</p><button class="send-button account-login" id="account-login">Continuar con AtDev Accounts ↗</button>`}
    <small class="voice-note">No compartas tu contraseña de AtDev con ElemGirls Link. El inicio de sesión ocurre en la página oficial de AtDev Accounts.</small>
  </section></div>`;
}
function welcomeMarkup() {
  return `<div class="welcome">
    <div class="welcome-orbit"><span>✦</span><span>♡</span><span>✧</span><div class="welcome-core">EG</div></div>
    <span class="eyebrow">BIENVENIDO A LUMINA</span>
    <h2>Las conversaciones<br>comienzan aquí.</h2>
    <p>Elige una ElemGirl para conocerla. Puedes conversar con ella a solas o conectar a varias en una misma sala.</p>
    <div class="welcome-stats"><div><b>250</b><small>PERSONAJES</small></div><i></i><div><b>∞</b><small>CONEXIONES</small></div><i></i><div><b>1</b><small>UNIVERSO</small></div></div>
    <span class="welcome-hint">← Selecciona una chica en la lista</span>
  </div>`;
}

function chatMarkup(girl, connected, messages) {
  const allParticipants = [girl, ...connected];
  return `
    <div class="chat-header">
      <div class="chat-person">
        <div class="profile-avatar" style="--girl-color:${girl.color}"><img src="${portraitUrl(girl)}" alt="${escapeHtml(girl.name)}" onerror="this.hidden=true"><span class="portrait-fallback">${girl.emoji}</span></div>
        <div><span class="eyebrow">CONVERSACIÓN PRIVADA</span><h2>${escapeHtml(girl.name)} <span>${girl.emoji}</span></h2><p>${escapeHtml(girl.personality)} · ${escapeHtml(girl.group)}</p><label class="variant-control"><span>Apariencia</span><select id="variant-select" aria-label="Elegir variante de apariencia">${VARIANT_RARITIES.map((variant) => `<option value="${variant.id}" ${activeVariantId(girl) === variant.id ? "selected" : ""}>${variant.icon} ${variant.label}</option>`).join("")}</select></label></div>
      </div>
      <div class="header-actions"><button class="outline-button" id="new-chat">＋ Nuevo chat</button><button class="outline-button voice-call-button" id="voice-call">☎ Llamada IA</button><button class="outline-button portrait-button" id="generate-portrait" ${state.imageBusyId === girl.id ? "disabled" : ""}>${state.imageBusyId === girl.id ? "◌ Generando..." : "✨ Generar retrato"}</button><button class="outline-button" id="connect-toggle">＋ Conectar chicas</button><button class="outline-button" id="memory-open">🧠 Memoria</button><button class="outline-button" id="profile-open">👤 Perfil</button><button class="outline-button recovery-open" id="recovery-open">🤖 Hacki Recovery</button><button class="icon-button" id="clear-chat" title="Limpiar conversación" aria-label="Limpiar conversación">⌫</button></div>
    </div>
    <div class="connection-bar">
      <div class="connection-copy"><span class="connection-icon">⌘</span><div><b>Conexiones de esta sala</b><small>${connected.length ? `${connected.length} chica(s) conectada(s)` : "Conecta a más ElemGirls para crear una conversación grupal."}</small></div></div>
      <div class="connection-avatars">${connected.map((item) => `<button class="connected-chip" data-remove="${item.id}" title="Desconectar a ${escapeHtml(item.name)}"><img src="${portraitUrl(item)}" alt="" onerror="this.hidden=true"><span>${escapeHtml(item.name)}</span><i>×</i></button>`).join("")}</div>
    </div>
    <div class="messages" id="messages">
      ${messages.length ? messages.map((message) => messageMarkup(message)).join("") : `
        <div class="day-divider"><span>COMIENZA UNA NUEVA CONVERSACIÓN</span></div>
        <div class="first-message">
          <div class="hello-avatar" style="--girl-color:${girl.color}"><img src="${portraitUrl(girl)}" alt="" onerror="this.hidden=true"><span class="portrait-fallback">${girl.emoji}</span></div>
          <div><span class="message-name">${escapeHtml(girl.name)}</span><div class="bubble girl-bubble">¡Holaaa! ${girl.emoji} Soy ${escapeHtml(girl.name)}. ¡Qué bueno que estés aquí! ¿De qué te gustaría hablar?</div><small class="message-time">Ahora</small></div>
        </div>`}
    </div>
    ${messages.length ? "" : `<section class="starter-experience" aria-label="Ideas para comenzar"><div class="starter-heading"><span>✦</span><div><b>¿Qué hacemos hoy?</b><small>Elige una idea para comenzar con ${escapeHtml(girl.name)}.</small></div></div><div class="starter-grid"><button type="button" class="starter-card" data-starter="Cuéntame más sobre ti y sobre cómo es tu vida en Lumina."><span>💬</span><b>Conocernos</b><small>Descubre su personalidad</small></button><button type="button" class="starter-card" data-starter="¿Qué lugar de Lumina te gustaría mostrarme y por qué?"><span>🌌</span><b>Explorar Lumina</b><small>Conoce su mundo</small></button><button type="button" class="starter-card" data-starter="¿Te gustaría que inventáramos una pequeña aventura juntos?"><span>🧭</span><b>Crear aventura</b><small>Imaginemos una historia</small></button><button type="button" class="starter-card" data-starter="Hagamos un juego de preguntas: tú me haces una y luego yo te hago otra."><span>🎲</span><b>Jugar</b><small>Un juego de preguntas</small></button></div></section>`}
    <div class="composer-wrap">
      <div class="composer-hint"><span>↵</span> Enter para enviar <span class="hint-separator">·</span> Las conversaciones se guardan en este dispositivo</div>
      <form id="message-form" class="composer">
        <input id="message-input" autocomplete="off" maxlength="1200" placeholder="Escribe un mensaje a ${escapeHtml(girl.name)}..." ${state.busy ? "disabled" : ""}>
        <button type="submit" class="send-button" ${state.busy ? "disabled" : ""}>Enviar <span>↗</span></button>
      </form>
      <div class="mode-note">${AI_ENABLED ? '<span class="ai-indicator"></span> IA generativa conectada · Cloudflare Workers AI' : '<span class="local-indicator"></span> Modo local de demostración'}</div>
    </div>
    ${state.showConnect ? connectDialog() : ""}
    ${state.showRecovery ? recoveryDialog() : ""}
    ${state.showMemories ? memoryDialog() : ""}
    ${state.showProfile ? profileDialog() : ""}
    ${state.voiceActive ? voiceCallDialog() : ""}
  `;
}

function memoryDialog() {
  const girl = activeGirl();
  if (!girl) return "";
  const entries = state.memories[girl.id] || [];
  return `<div class="modal-backdrop" id="memory-modal"><section class="connect-modal memory-modal">
    <div class="modal-heading"><div><span class="eyebrow">LINK MEMORIES · ${escapeHtml(girl.id)}</span><h3>🧠 Recuerdos de ${escapeHtml(girl.name)}</h3></div><button class="icon-button" id="memory-close" aria-label="Cerrar">×</button></div>
    <p class="memory-intro">Guarda datos que quieras que esta ElemGirl tenga presentes en futuras conversaciones. Los recuerdos se almacenan en este dispositivo y puedes editarlos o borrarlos.</p>
    <div class="memory-list">${entries.length ? entries.map((entry,index)=>`<div class="memory-entry"><span>${escapeHtml(entry)}</span><button type="button" data-memory-remove="${index}" aria-label="Eliminar recuerdo">×</button></div>`).join("") : '<p class="room-empty">Todavía no hay recuerdos guardados.</p>'}</div>
    <form id="memory-form" class="memory-form"><label for="memory-input">Añadir un recuerdo</label><textarea id="memory-input" maxlength="240" rows="3" placeholder="Ej.: Me gusta crear proyectos con JavaScript..." required></textarea><button class="send-button" type="submit" ${entries.length >= 20 ? "disabled" : ""}>Guardar recuerdo ↗</button></form>
    <small class="voice-note">Máximo 20 recuerdos por ElemGirl. Evita guardar contraseñas, datos privados o información sensible.</small>
  </section></div>`;
}

function profileDialog() {
  const profile = state.profile;
  return `<div class="modal-backdrop" id="profile-modal"><section class="connect-modal profile-modal">
    <div class="modal-heading"><div><span class="eyebrow">LINK PROFILES · PERFIL LOCAL</span><h3>👤 Mi perfil</h3></div><button class="icon-button" id="profile-close" aria-label="Cerrar">×</button></div>
    <p class="profile-intro">Configura cómo quieres presentarte y cómo prefieres que conversen contigo. Estos datos se guardan en este navegador y se comparten con el servicio de IA al enviar mensajes.</p>
    <form id="profile-form" class="profile-form">
      <label for="profile-name">Nombre visible</label><input id="profile-name" maxlength="40" value="${escapeHtml(profile.displayName)}" placeholder="¿Cómo quieres que te llamen?">
      <label for="profile-about">Sobre mí</label><textarea id="profile-about" maxlength="280" rows="3" placeholder="Una breve presentación, si quieres...">${escapeHtml(profile.about)}</textarea>
      <label for="profile-interests">Mis intereses</label><textarea id="profile-interests" maxlength="240" rows="2" placeholder="Ej.: tecnología, dibujo, videojuegos...">${escapeHtml(profile.interests)}</textarea>
      <label for="profile-tone">Estilo de conversación</label><select id="profile-tone"><option value="natural" ${profile.tone === "natural" ? "selected" : ""}>Natural</option><option value="energetic" ${profile.tone === "energetic" ? "selected" : ""}>Enérgico</option><option value="calm" ${profile.tone === "calm" ? "selected" : ""}>Tranquilo</option><option value="concise" ${profile.tone === "concise" ? "selected" : ""}>Directo</option></select>
      <label for="profile-detail">Extensión de las respuestas</label><select id="profile-detail"><option value="brief" ${profile.detail === "brief" ? "selected" : ""}>Breves</option><option value="balanced" ${profile.detail === "balanced" ? "selected" : ""}>Equilibradas</option><option value="detailed" ${profile.detail === "detailed" ? "selected" : ""}>Detalladas</option></select>
      <div class="profile-actions"><button type="button" class="outline-button" id="profile-reset">Restablecer</button><button type="submit" class="send-button">Guardar perfil ↗</button></div>
    </form>
    <small class="voice-note">No incluyas contraseñas, direcciones, datos de contacto ni información privada. Puedes borrar el perfil cuando quieras.</small>
  </section></div>`;
}

function voiceCallDialog() {
  const girl = activeGirl();
  return `<div class="modal-backdrop voice-backdrop" id="voice-modal"><section class="connect-modal voice-modal">
    <div class="modal-heading"><div><span class="eyebrow">ELEM GIRLS LINK · VOZ IA</span><h3>☎ Llamada con ${escapeHtml(girl?.name || "ElemGirl")}</h3></div><button class="icon-button" id="voice-close" aria-label="Cerrar">×</button></div>
    <div class="voice-avatar" style="--girl-color:${girl?.color || "#c6b4ff"}"><img src="${portraitUrl(girl)}" alt="" onerror="this.hidden=true"><span class="portrait-fallback">${girl?.emoji || "✦"}</span></div>
    <p id="voice-status" class="voice-status">Pulsa el micrófono para comenzar a hablar.</p>
    <label class="voice-picker-label" for="voice-select">Voz para la llamada</label><select class="voice-picker" id="voice-select"><option value="">Cargando voces disponibles...</option></select>
    <div class="voice-transcript" id="voice-transcript">La conversación aparecerá aquí.</div>
    <div class="voice-controls"><button class="voice-mic" id="voice-mic" aria-label="Hablar">🎙</button><button class="outline-button" id="voice-stop">Finalizar llamada</button></div>
    <small class="voice-note">En una sala grupal, cada ElemGirl responderá por turno y la llamada leerá todas las respuestas. Las voces dependen de las instaladas en tu navegador.</small>
  </section></div>`;
}

function availableVoices() {
  return window.speechSynthesis?.getVoices?.() || [];
}

function populateVoicePicker() {
  const picker = $("#voice-select");
  if (!picker || !("speechSynthesis" in window)) return;
  const voices = availableVoices();
  const spanish = voices.filter((voice) => voice.lang?.toLowerCase().startsWith("es"));
  const options = spanish.length ? spanish : voices;
  picker.innerHTML = '<option value="">Voz automática del navegador</option>' + options.map((voice) =>
    `<option value="${escapeHtml(voice.name)}" ${state.voiceName === voice.name ? "selected" : ""}>${escapeHtml(voice.name)} · ${escapeHtml(voice.lang || "idioma desconocido")}</option>`
  ).join("");
  if (state.voiceName && !options.some((voice) => voice.name === state.voiceName)) state.voiceName = "";
}

function speakGroupReplies(replies) {
  if (!("speechSynthesis" in window) || !replies.length) return;
  window.speechSynthesis.cancel();
  const voices = availableVoices();
  const spanish = voices.filter((voice) => voice.lang?.toLowerCase().startsWith("es"));
  const preferred = voices.find((voice) => voice.name === state.voiceName);
  const pool = spanish.length ? spanish : voices;
  let index = 0;
  const speakNext = () => {
    if (!state.voiceActive || index >= replies.length) return;
    const item = replies[index];
    const utterance = new SpeechSynthesisUtterance(item.text);
    utterance.lang = "es-CL";
    utterance.rate = 1;
    if (index === 0 && preferred) utterance.voice = preferred;
    else if (pool.length) utterance.voice = pool[(Math.max(0, pool.indexOf(preferred)) + index) % pool.length];
    utterance.onend = () => { index += 1; speakNext(); };
    utterance.onerror = () => { index += 1; speakNext(); };
    window.speechSynthesis.speak(utterance);
  };
  speakNext();
}

async function startVoiceRecognition() {
  const Recognition = window.SpeechRecognition || window.webkitSpeechRecognition;
  const status = $("#voice-status");
  const transcript = $("#voice-transcript");
  if (!Recognition) {
    status.textContent = "Este navegador no ofrece reconocimiento de voz. Prueba con Chrome o Chromium actualizado.";
    return;
  }
  const recognition = new Recognition();
  state.voiceRecognition = recognition;
  recognition.lang = "es-CL";
  recognition.interimResults = true;
  recognition.continuous = false;
  status.textContent = "Escuchando... habla cuando estés listo.";
  $("#voice-mic").classList.add("listening");
  let finalText = "";
  recognition.onresult = (event) => {
    let interim = "";
    for (let i = event.resultIndex; i < event.results.length; i++) {
      const phrase = event.results[i][0].transcript;
      if (event.results[i].isFinal) finalText += phrase;
      else interim += phrase;
    }
    transcript.textContent = (finalText + " " + interim).trim();
  };
  recognition.onerror = (event) => { status.textContent = `No se pudo reconocer la voz: ${event.error}.`; };
  recognition.onend = async () => {
    $("#voice-mic")?.classList.remove("listening");
    state.voiceRecognition = null;
    const spoken = finalText.trim();
    if (!spoken || !state.voiceActive) { if (state.voiceActive) status.textContent = "No se detectó voz. Puedes intentarlo otra vez."; return; }
    status.textContent = "Enviando tu mensaje a la IA...";
    try {
      const replies = await sendVoiceMessage(spoken);
      if (!state.voiceActive) return;
      transcript.textContent = `Tú: ${spoken}\n\n${replies.map((item) => `${item.name}: ${item.text}`).join("\n\n")}`;
      status.textContent = replies.length > 1 ? `${replies.length} ElemGirls respondieron. Puedes volver a hablar.` : "Respuesta recibida. Puedes volver a hablar.";
      speakGroupReplies(replies);
    } catch (error) {
      status.textContent = `Error de IA: ${error.message}`;
    }
  };
  recognition.start();
}

async function sendVoiceMessage(text) {
  const participants = [activeGirl(), ...state.connectedIds.map((id) => state.catalog.find((item) => item.id === id)).filter(Boolean)].map(withVariant);
  const key = conversationKey();
  const messages = state.conversations[key] || [];
  const meta = state.roomMeta[key] || (state.roomMeta[key] = { title: "", favorite: false, pinned: false });
  meta.updatedAt = new Date().toISOString();
  messages.push({ role: "user", text, time: new Date().toLocaleTimeString("es-CL", { hour: "2-digit", minute: "2-digit" }) });
  state.conversations[key] = messages;
  const replies = [];
  for (const girl of participants) {
    const transcript = messages.map(({ role, text: content, characterId }) => ({ role, content, characterId }));
    const result = await getGirlReply(girl, text, transcript, participants, "chat", state.memories[girl.id] || [], state.profile);
    messages.push({ role: "assistant", characterId: girl.id, text: result.text, time: new Date().toLocaleTimeString("es-CL", { hour: "2-digit", minute: "2-digit" }) });
    replies.push({ characterId: girl.id, name: girl.name, text: result.text });
    save();
  }
  return replies;
}

function closeVoiceCall() {
  state.voiceActive = false;
  state.voiceRecognition?.stop();
  state.voiceRecognition = null;
  window.speechSynthesis?.cancel();
  render();
}

function messageMarkup(message) {
  if (message.role === "user") return `<div class="user-message"><div class="bubble user-bubble">${escapeHtml(message.text)}</div><small class="message-time">Tú · ${escapeHtml(message.time || "Ahora")}</small></div>`;
  const girl = state.catalog.find((item) => item.id === message.characterId);
  if (!girl) return "";
  return `<div class="first-message"><div class="hello-avatar" style="--girl-color:${girl.color}"><img src="${portraitUrl(girl)}" alt="" onerror="this.hidden=true"></div><div><span class="message-name">${escapeHtml(girl.name)}</span><div class="bubble girl-bubble" style="white-space:pre-wrap">${escapeHtml(message.text)}</div><small class="message-time">${escapeHtml(message.time || "Ahora")}</small></div></div>`;
}

function connectDialog() {
  const connected = new Set(state.connectedIds);
  return `<div class="modal-backdrop" id="connect-modal"><section class="connect-modal"><div class="modal-heading"><div><span class="eyebrow">SALA COMPARTIDA</span><h3>Conectar ElemGirls</h3></div><button class="icon-button" id="close-connect" aria-label="Cerrar">×</button></div><p>Elige qué chicas podrán participar en esta conversación. Puedes conectar hasta 5 a la vez.</p><div class="connect-options">${state.catalog.filter((item) => item.id !== state.selectedId).map((item) => `<label class="connect-option"><input type="checkbox" value="${item.id}" ${connected.has(item.id) ? "checked" : ""}><span class="mini-avatar" style="--girl-color:${item.color}"><img src="${portraitUrl(item)}" alt="" onerror="this.hidden=true"></span><span><b>${escapeHtml(item.name)}</b><small>${escapeHtml(item.group)}</small></span></label>`).join("")}</div><div class="modal-actions"><span id="selected-count">${connected.size}/5 conectadas</span><button class="send-button" id="save-connections">Guardar conexiones <span>↗</span></button></div></section></div>`;
}

const RECOVERY_PHASES = [
  { title: "Diagnóstico del núcleo", task: "Analicen el núcleo de Hacki, identifiquen qué módulos fallan y expliquen un diagnóstico claro." },
  { title: "Reparación del código", task: "Diseñen una reparación segura para los módulos detectados. Expliquen cómo colaboran las especialistas." },
  { title: "Recuperación de memoria", task: "Ayuden a Hacki a reconstruir recuerdos importantes de Lumina sin inventar hechos del canon." },
  { title: "Verificación final", task: "Comprueben que los sistemas principales funcionan, hagan una prueba final y celebren el trabajo en equipo." }
];

function recoveryDialog() {
  const hacki = state.catalog.find((girl) => girl.id === "EG-007");
  const recovery = state.recovery;
  const roles = ["Analista de diagnóstico", "Especialista de reparación", "Verificadora del sistema"];
  const available = state.catalog.filter((girl) => girl.id !== "EG-007");
  const phase = RECOVERY_PHASES[Math.min(recovery.phase, 3)];
  return `<div class="modal-backdrop recovery-backdrop" id="recovery-modal"><section class="connect-modal recovery-modal">
    <div class="modal-heading"><div><span class="eyebrow">MISIÓN ESPECIAL · EG-007</span><h3>🤖 Hacki Recovery Protocol</h3></div><button class="icon-button" id="close-recovery" aria-label="Cerrar">×</button></div>
    <p>Hacki necesita ayuda. Reúne a tres ElemGirls expertas para diagnosticar sus fallos, reparar sus sistemas y recuperar su memoria.</p>
    <div class="recovery-hacki"><span class="recovery-robot">🤖</span><div><b>${escapeHtml(hacki?.name || "Hacki")}</b><small>Directora del protocolo · Tecnología</small></div><span class="recovery-status">${recovery.completed ? "SISTEMA RESTAURADO" : `FASE ${recovery.phase + 1}/4`}</span></div>
    <div class="recovery-team">${roles.map((role, index) => `<label class="recovery-role"><span>${index + 1}. ${role}</span><select data-recovery-team="${index}"><option value="">Seleccionar ElemGirl...</option>${available.map((girl) => `<option value="${girl.id}" ${recovery.team[index] === girl.id ? "selected" : ""}>${escapeHtml(girl.name)} · ${escapeHtml(girl.group)}</option>`).join("")}</select></label>`).join("")}</div>
    <div class="recovery-progress"><div class="recovery-progress-head"><b>Progreso de recuperación</b><span>${recovery.completed ? "4/4" : `${recovery.phase}/4`}</span></div><div class="recovery-progress-track"><i style="width:${(recovery.completed ? 4 : recovery.phase) * 25}%"></i></div>
      <div class="recovery-phases">${RECOVERY_PHASES.map((item, index) => `<span class="${index < recovery.phase || recovery.completed ? "done" : index === recovery.phase ? "current" : ""}">${index < recovery.phase || recovery.completed ? "✓" : index + 1} ${item.title}</span>`).join("")}</div>
    </div>
    <div class="recovery-current"><span class="eyebrow">SIGUIENTE OBJETIVO</span><b>${recovery.completed ? "¡Hacki está de vuelta!" : phase.title}</b><small>${recovery.completed ? "El equipo completó las cuatro fases." : phase.task}</small></div>
    ${recovery.log.length ? `<div class="recovery-log"><b>Último informe de Hacki</b><p>${escapeHtml(recovery.log[recovery.log.length - 1])}</p></div>` : ""}
    <div class="modal-actions"><button class="outline-button" id="reset-recovery">Reiniciar</button><button class="send-button" id="run-recovery" ${state.busy || recovery.completed ? "disabled" : ""}>${state.busy ? "Trabajando..." : recovery.completed ? "Protocolo completado ✓" : recovery.phase === 0 ? "Iniciar protocolo ↗" : "Ejecutar siguiente fase ↗"}</button></div>
  </section></div>`;
}

function bindEvents() {
  document.querySelectorAll("[data-starter]").forEach((button) => button.addEventListener("click", () => { const input = $("#message-input"); if (!input || state.busy) return; input.value = button.dataset.starter || ""; $("#message-form")?.requestSubmit(); }));
  document.querySelectorAll("[data-mobile-tab]").forEach((button) => button.addEventListener("click", () => { state.mobileTab = button.dataset.mobileTab; if (state.mobileTab === "profile") { state.showProfile = true; state.mobileTab = "chat"; } render(); }));
  $("#relationships-open")?.addEventListener("click", () => { state.showRelationships = true; state.relationshipQuery = ""; render(); });
  $("#relationships-close")?.addEventListener("click", () => { state.showRelationships = false; render(); });
  $("#relationships-modal")?.addEventListener("click", (event) => {
    if (event.target.id === "relationships-modal") { state.showRelationships = false; render(); return; }
    const entry = event.target.closest("[data-relationship-id]");
    if (entry) { state.encyclopediaSelectedId = entry.dataset.relationshipId; state.encyclopediaQuery = ""; state.encyclopediaGroup = "Todas"; state.showRelationships = false; state.showEncyclopedia = true; render(); }
  });
  $("#relationships-search")?.addEventListener("input", (event) => { state.relationshipQuery = event.target.value; const cursor = event.target.selectionStart; render(); $("#relationships-search")?.focus(); $("#relationships-search")?.setSelectionRange(cursor, cursor); });
  $("#encyclopedia-open")?.addEventListener("click", () => { state.encyclopediaSelectedId = state.selectedId; state.showEncyclopedia = true; render(); });
  $("#encyclopedia-close")?.addEventListener("click", () => { state.showEncyclopedia = false; render(); });
  $("#encyclopedia-modal")?.addEventListener("click", (event) => { if (event.target.id === "encyclopedia-modal") { state.showEncyclopedia = false; render(); } });
  $("#encyclopedia-search")?.addEventListener("input", (event) => { state.encyclopediaQuery = event.target.value; const cursor = event.target.selectionStart; render(); $("#encyclopedia-search")?.focus(); $("#encyclopedia-search")?.setSelectionRange(cursor, cursor); });
  $("#encyclopedia-group")?.addEventListener("change", (event) => { state.encyclopediaGroup = event.target.value; render(); });
  $("#encyclopedia-modal")?.addEventListener("click", (event) => {
    const entry = event.target.closest("[data-encyclopedia-id]");
    if (entry) { state.encyclopediaSelectedId = entry.dataset.encyclopediaId; render(); return; }
    const chat = event.target.closest("[data-chat-id]");
    if (chat) { state.selectedId = chat.dataset.chatId; state.connectedIds = state.connectedIds.filter((id) => id !== state.selectedId); state.activeRoomId = null; state.showEncyclopedia = false; state.mobileTab = "chat"; render(); }
  });
  $("#search")?.addEventListener("input", (event) => {
    state.query = event.target.value;
    const cursor = event.target.selectionStart;
    render();
    $("#search").focus();
    $("#search").setSelectionRange(cursor, cursor);
  });
  $("#group-filter")?.addEventListener("change", (event) => { state.filter = event.target.value; render(); });
  $("#room-search")?.addEventListener("input", (event) => {
    state.roomSearch = event.target.value;
    const cursor = event.target.selectionStart;
    render();
    $("#room-search")?.focus();
    $("#room-search")?.setSelectionRange(cursor, cursor);
  });
  $("#room-filter")?.addEventListener("change", (event) => { state.roomFilter = event.target.value; render(); });
  $("#recent-rooms-list")?.addEventListener("click", (event) => {
    const action = event.target.closest("[data-room-action]");
    if (action) {
      const key = action.dataset.roomId;
      const meta = state.roomMeta[key] || (state.roomMeta[key] = { title: "", favorite: false, pinned: false });
      if (action.dataset.roomAction === "favorite") meta.favorite = !meta.favorite;
      if (action.dataset.roomAction === "pin") meta.pinned = !meta.pinned;
      if (action.dataset.roomAction === "rename") {
        const next = prompt("Nombre para esta conversación:", roomTitle(key));
        if (next === null) return;
        meta.title = next.trim().slice(0, 60);
      }
      if (action.dataset.roomAction === "delete") {
        if (!confirm("¿Eliminar esta conversación y sus mensajes guardados en este dispositivo?")) return;
        delete state.conversations[key];
        delete state.rooms[key];
        delete state.roomMeta[key];
        if (state.activeRoomId === key) state.activeRoomId = null;
      }
      save();
      render();
      return;
    }
    const room = event.target.closest("[data-room-key]");
    if (!room) return;
    const roomId = room.dataset.roomKey;
    const savedRoom = state.rooms[roomId];
    const ids = roomId.split("::").filter(Boolean);
    state.mobileTab = "chat";
    state.activeRoomId = savedRoom ? roomId : null;
    state.selectedId = savedRoom?.selectedId || ids[0] || state.catalog[0]?.id;
    state.connectedIds = savedRoom?.connectedIds || ids.slice(1);
    state.showConnect = false;
    save();
    render();
  });
  $("#girl-list")?.addEventListener("click", (event) => {
    const button = event.target.closest("[data-girl]");
    if (!button) return;
    state.selectedId = button.dataset.girl;
    state.connectedIds = state.connectedIds.filter((id) => id !== state.selectedId);
    state.activeRoomId = null;
    state.showConnect = false;
    state.mobileTab = "chat";
    render();
  });
  $("#variant-select")?.addEventListener("change", (event) => {
    if (!state.selectedId) return;
    const next = event.target.value;
    if (!VARIANT_RARITIES.some((variant) => variant.id === next)) return;
    state.variantSelections[state.selectedId] = next;
    save();
    render();
  });
  $("#new-chat")?.addEventListener("click", () => {
    if (!state.selectedId) return;
    createRoom();
    render();
  });
  $("#voice-call")?.addEventListener("click", () => { state.voiceActive = true; render(); populateVoicePicker(); if (window.speechSynthesis) window.speechSynthesis.onvoiceschanged = populateVoicePicker; });
  $("#generate-portrait")?.addEventListener("click", generatePortrait);
  $("#voice-select")?.addEventListener("change", (event) => { state.voiceName = event.target.value; save(); });
  $("#voice-mic")?.addEventListener("click", startVoiceRecognition);
  $("#voice-close")?.addEventListener("click", closeVoiceCall);
  $("#voice-stop")?.addEventListener("click", closeVoiceCall);
  $("#voice-modal")?.addEventListener("click", (event) => { if (event.target.id === "voice-modal") closeVoiceCall(); });
  $("#connect-toggle")?.addEventListener("click", () => { state.showConnect = true; render(); });
  $("#memory-open")?.addEventListener("click", () => { state.showMemories = true; render(); });
  $("#profile-open")?.addEventListener("click", () => { state.showProfile = true; render(); });
  $("#profile-close")?.addEventListener("click", () => { state.showProfile = false; render(); });
  $("#profile-modal")?.addEventListener("click", (event) => { if (event.target.id === "profile-modal") { state.showProfile = false; render(); } });
  $("#profile-form")?.addEventListener("submit", (event) => {
    event.preventDefault();
    state.profile = {
      displayName: $("#profile-name")?.value.trim().slice(0, 40) || "",
      about: $("#profile-about")?.value.trim().slice(0, 280) || "",
      interests: $("#profile-interests")?.value.trim().slice(0, 240) || "",
      tone: $("#profile-tone")?.value || "natural",
      detail: $("#profile-detail")?.value || "balanced"
    };
    save();
    state.showProfile = false;
    render();
  });
  $("#profile-reset")?.addEventListener("click", () => {
    if (!confirm("¿Borrar todos los datos de tu perfil?")) return;
    state.profile = { displayName: "", about: "", interests: "", tone: "natural", detail: "balanced" };
    save(); render(); state.showProfile = true; render();
  });
  $("#memory-close")?.addEventListener("click", () => { state.showMemories = false; render(); });
  $("#memory-modal")?.addEventListener("click", (event) => { if (event.target.id === "memory-modal") { state.showMemories = false; render(); } });
  $("#memory-form")?.addEventListener("submit", (event) => {
    event.preventDefault();
    const value = $("#memory-input")?.value.trim();
    if (!value || !state.selectedId) return;
    const list = state.memories[state.selectedId] || (state.memories[state.selectedId] = []);
    if (list.length >= 20) { alert("Esta ElemGirl ya tiene el máximo de 20 recuerdos."); return; }
    if (!list.some((item) => item.toLocaleLowerCase("es") === value.toLocaleLowerCase("es"))) list.push(value);
    save(); render(); state.showMemories = true; render();
  });
  $("#memory-modal")?.addEventListener("click", (event) => {
    const remove = event.target.closest("[data-memory-remove]");
    if (!remove || !state.selectedId) return;
    state.memories[state.selectedId]?.splice(Number(remove.dataset.memoryRemove), 1);
    save(); render();
  });
  $("#recovery-open")?.addEventListener("click", () => { state.showRecovery = true; render(); });
  $("#close-recovery")?.addEventListener("click", () => { state.showRecovery = false; render(); });
  $("#recovery-modal")?.addEventListener("click", (event) => { if (event.target.id === "recovery-modal") { state.showRecovery = false; render(); } });
  $("#recovery-modal")?.addEventListener("change", (event) => {
    const select = event.target.closest("[data-recovery-team]");
    if (!select) return;
    const index = Number(select.dataset.recoveryTeam);
    const value = select.value;
    if (value && state.recovery.team.some((id, i) => i !== index && id === value)) { select.value = ""; return; }
    state.recovery.team[index] = value;
    save();
  });
  $("#run-recovery")?.addEventListener("click", runRecoveryPhase);
  $("#reset-recovery")?.addEventListener("click", () => {
    state.recovery = { team: ["", "", ""], phase: 0, completed: false, log: [] };
    save(); render();
  });
  $("#close-connect")?.addEventListener("click", () => { state.showConnect = false; render(); });
  $("#connect-modal")?.addEventListener("click", (event) => { if (event.target.id === "connect-modal") { state.showConnect = false; render(); } });
  $("#connect-modal")?.addEventListener("change", (event) => {
    if (event.target.matches('input[type="checkbox"]')) {
      const selected = [...$("#connect-modal").querySelectorAll('input[type="checkbox"]:checked')];
      $("#selected-count").textContent = `${selected.length}/5 conectadas`;
      if (selected.length > 5) { event.target.checked = false; $("#selected-count").textContent = "Máximo 5 conectadas"; }
    }
  });
  $("#save-connections")?.addEventListener("click", () => {
    state.connectedIds = [...$("#connect-modal").querySelectorAll('input[type="checkbox"]:checked')].map((input) => input.value);
    if (state.activeRoomId && state.rooms[state.activeRoomId]) state.rooms[state.activeRoomId].connectedIds = [...state.connectedIds];
    state.showConnect = false;
    save();
    render();
  });
  document.querySelectorAll("[data-remove]").forEach((button) => button.addEventListener("click", () => {
    state.connectedIds = state.connectedIds.filter((id) => id !== button.dataset.remove);
    if (state.activeRoomId && state.rooms[state.activeRoomId]) state.rooms[state.activeRoomId].connectedIds = [...state.connectedIds];
    save();
    render();
  }));
  $("#clear-chat")?.addEventListener("click", () => {
    if (!confirm("¿Limpiar esta conversación?")) return;
    delete state.conversations[conversationKey()];
    save();
    render();
  });
  $("#account-open")?.addEventListener("click", () => { state.showAccount = true; render(); });
  $("#account-close")?.addEventListener("click", () => { state.showAccount = false; render(); });
  $("#account-modal")?.addEventListener("click", (event) => { if (event.target.id === "account-modal") { state.showAccount = false; render(); } });
  $("#account-login")?.addEventListener("click", () => beginLinkLogin().catch((error) => { state.syncMessage = error.message; render(); }));
  $("#sync-now")?.addEventListener("click", async () => {
    state.syncMessage = "Sincronizando tus datos..."; render();
    try { await linkSyncNow(exportSyncPayload()); state.syncMessage = "¡Sincronización completada!"; }
    catch (error) { state.syncMessage = "No se pudo sincronizar: " + error.message; }
    render();
  });
  $("#account-logout")?.addEventListener("click", async () => { await linkLogout(); state.account = null; state.syncMessage = "Sesión de ElemGirls Link cerrada."; render(); });
  $("#message-form")?.addEventListener("submit", sendMessage);
}

async function runRecoveryPhase() {
  const recovery = state.recovery;
  if (state.busy || recovery.completed) return;
  const team = recovery.team.map((id) => state.catalog.find((girl) => girl.id === id)).filter(Boolean);
  if (team.length !== 3 || new Set(recovery.team).size !== 3) { alert("Selecciona tres ElemGirls diferentes para formar el equipo de recuperación."); return; }
  const hacki = state.catalog.find((girl) => girl.id === "EG-007");
  if (!hacki) { alert("No se encontró a Hacki (EG-007) en el catálogo oficial."); return; }
  const phase = RECOVERY_PHASES[recovery.phase];
  const prompt = `HACKI RECOVERY PROTOCOL — FASE ${recovery.phase + 1}/4: ${phase.title}. ${phase.task} Equipo: ${team.map((girl, i) => `${girl.name} (${["analista", "especialista", "verificadora"][i]})`).join("; ")}. Escribe una escena breve de colaboración en español: Hacki lidera y cada una de las tres expertas aporta una intervención diferenciada. Mantén el canon y termina con el resultado de esta fase. No afirmes que el protocolo completo terminó hasta la fase 4.`;
  state.busy = true; render();
  try {
    const transcript = recovery.log.map((content) => ({ role: "assistant", content }));
    const result = await getGirlReply(hacki, prompt, transcript, [hacki, ...team], "hacki-recovery", state.memories[hacki.id] || [], state.profile);
    recovery.log.push(result.text); recovery.phase += 1;
    if (recovery.phase >= RECOVERY_PHASES.length) recovery.completed = true;
    save();
  } catch (error) { recovery.log.push(`Error de fase: ${error.message}`); save(); }
  finally { state.busy = false; render(); }
}

async function sendMessage(event) {
  event.preventDefault();
  const input = $("#message-input");
  const text = input.value.trim();
  if (!text || state.busy) return;
  const key = conversationKey();
  const participants = [activeGirl(), ...state.connectedIds.map((id) => state.catalog.find((item) => item.id === id)).filter(Boolean)];
  const messages = state.conversations[key] || [];
  messages.push({ role: "user", text, time: new Date().toLocaleTimeString("es-CL", { hour: "2-digit", minute: "2-digit" }) });
  state.conversations[key] = messages;
  save();
  state.busy = true;
  render();
  try {
    for (const girl of participants) {
      // Cada personaje recibe también las respuestas anteriores de la sala,
      // para que las ElemGirls puedan reaccionar entre ellas y no solo al usuario.
      const transcript = messages.map(({ role, text: content, characterId }) => ({ role, content, characterId }));
      const result = await getGirlReply(girl, text, transcript, participants, "chat", state.memories[girl.id] || [], state.profile);
      messages.push({ role: "assistant", characterId: girl.id, text: result.text, time: new Date().toLocaleTimeString("es-CL", { hour: "2-digit", minute: "2-digit" }) });
      save();
      render();
    }
  } catch (error) {
    messages.push({ role: "assistant", characterId: participants[0].id, text: `No pude responder ahora: ${error.message}`, time: "Error" });
    save();
  } finally {
    state.busy = false;
    render();
    $("#messages")?.scrollTo({ top: $("#messages").scrollHeight, behavior: "smooth" });
    $("#message-input")?.focus();
  }
}

async function start() {
  loadSaved();
  app.innerHTML = '<div class="loading-screen"><div class="loading-logo">✦</div><b>ElemGirls Link</b><span>Conectando con Lumina...</span></div>';
  try {
    state.catalog = await loadCatalog();
    await loadPortraits();
    state.selectedId = state.catalog.some((girl) => girl.id === state.selectedId)
      ? state.selectedId
      : state.catalog[5]?.id || state.catalog[0].id;
    if (state.activeRoomId && state.rooms[state.activeRoomId]) {
      state.selectedId = state.rooms[state.activeRoomId].selectedId || state.selectedId;
      state.connectedIds = state.rooms[state.activeRoomId].connectedIds || [];
    }
    state.connectedIds = state.connectedIds.filter((id) => state.catalog.some((girl) => girl.id === id) && id !== state.selectedId).slice(0, 5);
    render();
    try {
      const callbackUser = await finishLinkLogin();
      state.account = callbackUser || getLinkSyncStatus().user || null;
      if (state.account) {
        const remote = await fetchLinkSync();
        if (remote?.payload) mergeSyncPayload(remote.payload);
        save();
        await linkSyncNow(exportSyncPayload());
        state.syncMessage = "Datos sincronizados con AtDev Accounts.";
        render();
      }
    } catch (syncError) { state.syncMessage = "Link Sync: " + syncError.message; render(); }
  } catch (error) {
    app.innerHTML = `<div class="error-screen"><div class="loading-logo">✦</div><h1>No pudimos cargar Lumina</h1><p>${escapeHtml(error.message)}</p><button class="send-button" id="retry">Intentar de nuevo ↗</button></div>`;
    $("#retry").addEventListener("click", start);
  }
}

start();
