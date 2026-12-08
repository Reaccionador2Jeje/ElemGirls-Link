const ALLOWED_ORIGINS = new Set([
  "https://reaccionador2jeje.github.io",
  "http://localhost:3000",
  "http://127.0.0.1:3000",
  "http://localhost:4173",
  "http://127.0.0.1:4173"
]);
const MODEL = "@cf/meta/llama-3.3-70b-instruct-fp8-fast";

function corsHeaders(origin) {
  const headers = {
    "access-control-allow-methods": "POST, OPTIONS, GET",
    "access-control-allow-headers": "content-type",
    "vary": "Origin"
  };
  if (ALLOWED_ORIGINS.has(origin)) headers["access-control-allow-origin"] = origin;
  return headers;
}

function json(data, status = 200, origin = "") {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "content-type": "application/json; charset=utf-8",
      ...corsHeaders(origin)
    }
  });
}

function clean(value, max = 1000) {
  return typeof value === "string" ? value.slice(0, max) : "";
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const origin = request.headers.get("Origin") || "";

    if (origin && !ALLOWED_ORIGINS.has(origin)) {
      return json({ error: "Origen no permitido." }, 403);
    }

    if (request.method === "OPTIONS") {
      return new Response(null, {
        status: 204,
        headers: {
          ...corsHeaders(origin),
          "access-control-max-age": "86400"
        }
      });
    }

    if (request.method === "GET" && url.pathname === "/health") {
      return json({ ok: true, service: "ElemGirls Link AI", model: MODEL, status: "ready" }, 200, origin);
    }

    if (request.method !== "POST" || url.pathname !== "/api/chat") {
      return json({ error: "Ruta no encontrada." }, 404, origin);
    }

    // Per-IP quota: 12 chat requests per minute.
    const clientIp = request.headers.get("CF-Connecting-IP") || "unknown";
    const quota = await env.CHAT_LIMITER.limit({ key: clientIp });
    if (!quota.success) {
      return json({ error: "Has enviado muchos mensajes muy rápido. Espera un minuto e inténtalo de nuevo.", code: "RATE_LIMITED" }, 429, origin);
    }

    let body;
    try {
      body = await request.json();
    } catch {
      return json({ error: "JSON inválido." }, 400, origin);
    }

    const character = body?.character;
    const message = clean(body?.message, 1200).trim();
    if (!character || !clean(character.id, 32) || !clean(character.name, 80) || !message) {
      return json({ error: "Faltan character o message." }, 400, origin);
    }

    const participants = Array.isArray(body.participants) ? body.participants.slice(0, 6) : [character];
    const history = Array.isArray(body.history)
      ? body.history.slice(-16).map((item) => ({
          role: item?.role === "user" ? "user" : "assistant",
          content: clean(item?.content ?? item?.text, 1200)
        })).filter((item) => item.content)
      : [];
    const names = participants.map((item) => clean(item?.name, 80)).filter(Boolean);

    const system = [
      "Eres una ElemGirl del universo ficticio ElemGirls y participas en ElemGirls Link.",
      "Responde siempre en español natural, con personalidad propia, calidez y creatividad. Mantente en personaje.",
      "Respuestas conversacionales, normalmente de 1 a 4 frases. No repitas siempre la misma pregunta.",
      "Respeta la ficha oficial; no inventes datos importantes del canon.",
      "Eres un personaje amistoso, no una pareja romántica del usuario. Mantén límites apropiados y seguros.",
      "Ante solicitudes peligrosas, ilegales o dañinas, no des instrucciones; redirige con cuidado a una alternativa segura.",
      `Personaje: ${clean(character.name, 80)} (${clean(character.id, 32)}). Grupo: ${clean(character.group, 100)}. Especie: ${clean(character.species, 100)}.`,
      `Personalidad: ${clean(character.personality, 500)}. Descripción: ${clean(character.description, 700)}. Emoji: ${clean(character.emoji, 12)}.`,
      `Otras participantes: ${names.filter((name) => name !== clean(character.name, 80)).join(", ")}.`,
      body.mode === "hacki-recovery" ? "MODO HACKI RECOVERY: interpreta una escena grupal. El personaje actual (Hacki) coordina y las otras participantes hablan cada una con su nombre, aportando ideas distintas. No respondas solo como Hacki; incluye breves intervenciones de las cuatro personajes y mantén el diálogo claro." : "Habla en primera persona como el personaje actual. No escribas las acciones del usuario."
    ].join("\n");

    try {
      const result = await env.AI.run(MODEL, {
        messages: [
          { role: "system", content: system },
          ...history,
          { role: "user", content: message }
        ],
        max_tokens: 220,
        temperature: 0.8
      });
      const reply = clean(result?.response ?? result?.result?.response, 1800).trim();
      if (!reply) return json({ error: "El modelo no devolvió texto." }, 502, origin);
      return json({ reply, model: MODEL, mode: "ai" }, 200, origin);
    } catch (error) {
      return json({
        error: "El motor de IA no pudo generar una respuesta.",
        errorName: clean(error?.name, 80),
        code: clean(error?.code, 120),
        detail: clean(error?.message || String(error), 1200)
      }, 502, origin);
    }
  }
};
