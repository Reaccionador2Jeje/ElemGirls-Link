const ENDPOINT = import.meta.env.VITE_ELEMGIRLS_AI_ENDPOINT || "https://elemgirls-link-ai.cristopheriguaran-7.workers.dev/api/chat";
export const AI_ENABLED = Boolean(ENDPOINT);

const greetings = [
  (girl) => `¡Hola! Soy ${girl.name} ${girl.emoji}. Qué alegría que quieras conversar conmigo. ¿Qué te gustaría hacer hoy?`,
  (girl) => `¡Holaaa! 💫 Soy ${girl.name}. Podemos hablar de lo que quieras, ¿cómo va tu día?`,
  (girl) => `¡Buenas! Me alegra tener compañía. Soy ${girl.name}, ¿qué tienes en mente?`
];

const acknowledgements = [
  "¡Eso suena interesante! Cuéntame un poquito más.",
  "Me gusta que me lo cuentes. ¿Qué pasó después?",
  "¡Qué buena idea! ¿Cómo se te ocurrió?",
  "Te leo con atención. ¿Qué es lo que más te entusiasma de eso?",
  "¡Gracias por compartirlo conmigo! ¿Qué te gustaría hacer ahora?"
];

function localReply(girl, message, history) {
  const text = message.toLocaleLowerCase("es");
  if (history.length === 0 || /^(hola|holi|buenas|hey|hello)/.test(text)) {
    return greetings[(girl.id.charCodeAt(5) + history.length) % greetings.length](girl);
  }
  if (text.includes("quién eres") || text.includes("quien eres") || text.includes("presenta")) {
    return `Soy ${girl.name} (${girl.id}), del grupo ${girl.group}. Me describen como ${girl.personality}. Vivo en Lumina y me encanta conocer gente nueva.`;
  }
  if (text.includes("amiga") || text.includes("amistad")) {
    return `¡Me encantaría hacer amistad! En Lumina siempre hay espacio para conocer a alguien nuevo. 💗`;
  }
  if (text.includes("gracias")) return "¡De nada! Me alegra poder conversar contigo. ✨";
  if (text.includes("?")) return `Buena pregunta. Desde mi manera de ver las cosas, ${girl.personality}. ¿Tú qué piensas?`;
  const index = (girl.id.charCodeAt(4) + history.length + message.length) % acknowledgements.length;
  return `${acknowledgements[index]} Soy ${girl.name}, así que me da curiosidad conocer tu punto de vista.`;
}

function formatServerError(data, status) {
  return [
    data.error || `El servicio de IA respondió HTTP ${status}.`,
    data.code ? `Código: ${data.code}` : "",
    data.errorName ? `Tipo: ${data.errorName}` : "",
    data.detail ? `Detalle técnico: ${data.detail}` : ""
  ].filter(Boolean).join("\n");
}

export async function getGirlReply(girl, message, history, participants = [girl], mode = "chat", memory = [], userProfile = {}) {
  if (ENDPOINT) {
    let response;
    try {
      response = await fetch(ENDPOINT, {
        method: "POST",
        mode: "cors",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          character: girl,
          encyclopediaProfile: girl.encyclopediaProfile || null,
          participants,
          message,
          history: history.slice(-16),
          product: "ElemGirls Link",
          mode,
          memory: Array.isArray(memory) ? memory.slice(0, 20) : [],
          userProfile: userProfile && typeof userProfile === "object" ? userProfile : {}
        })
      });
    } catch (error) {
      throw new Error([
        "No se pudo completar la conexión con el servidor de IA.",
        `Error del navegador: ${error?.name || "Error"}: ${error?.message || String(error)}`,
        `Endpoint: ${ENDPOINT}`,
        "Si el navegador muestra «Failed to fetch», no expone la causa exacta a JavaScript. Puede ser conexión, CORS, DNS o falta de respuesta; revisa Consola/Network para ver el motivo concreto."
      ].join("\\n"));
    }

    const raw = await response.text();
    let data = {};
    try {
      data = raw ? JSON.parse(raw) : {};
    } catch {
      throw new Error([
        `El servidor respondió HTTP ${response.status}, pero no entregó JSON válido.`,
        `Respuesta recibida: ${raw.slice(0, 1200) || "(vacía)"}`,
        `Content-Type: ${response.headers.get("content-type") || "(no informado)"}`
      ].join("\\n"));
    }

    if (!response.ok) throw new Error(formatServerError(data, response.status));
    if (!data.reply || typeof data.reply !== "string") {
      throw new Error(`Respuesta inválida del servidor (HTTP ${response.status}). Cuerpo: ${JSON.stringify(data).slice(0, 1200)}`);
    }
    return { text: data.reply, mode: "ai", model: data.model };
  }
  return { text: localReply(girl, message, history), mode: "local" };
}
