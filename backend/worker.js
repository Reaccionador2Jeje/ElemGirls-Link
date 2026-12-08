const ORIGIN = "https://reaccionador2jeje.github.io";
const MODEL = "@cf/meta/llama-3.3-70b-instruct-fp8-fast";

function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "access-control-allow-origin": ORIGIN,
      "access-control-allow-methods": "POST, OPTIONS, GET",
      "access-control-allow-headers": "content-type",
      "vary": "Origin"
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

    if (origin && origin !== ORIGIN) return json({ error: "Origen no permitido." }, 403);

    if (request.method === "OPTIONS") {
      return new Response(null, {
        status: 204,
        headers: {
          "access-control-allow-origin": ORIGIN,
          "access-control-allow-methods": "POST, OPTIONS, GET",
          "access-control-allow-headers": "content-type",
          "access-control-max-age": "86400"
        }
      });
    }

    if (request.method === "GET" && url.pathname === "/health") {
      return json({ ok: true, service: "ElemGirls Link AI", model: MODEL, status: "ready" });
    }

    if (request.method !== "POST" || url.pathname !== "/api/chat") {
      return json({ error: "Ruta no encontrada." }, 404);
    }

    // Per-IP quota: 12 chat requests per minute.
    const clientIp = request.headers.get("CF-Connecting-IP") || "unknown";
    const quota = await env.CHAT_LIMITER.limit({ key: clientIp });
    if (!quota.success) {
      return json({ error: "Has enviado muchos mensajes muy rápido. Espera un minuto e inténtalo de nuevo.", code: "RATE_LIMITED" }, 429);
    }

    let body;
    try {
      body = await request.json();
    } catch {
      return json({ error: "JSON inválido." }, 400);
    }

    const character = body?.character;
    const message = clean(body?.message, 1200).trim();
    if (!character || !clean(character.id, 32) || !clean(character.name, 80) || !message) {
      return json({ error: "Faltan character o message." }, 400);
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
      "Habla en primera persona como el personaje actual. No escribas las acciones del usuario."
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
      if (!reply) return json({ error: "El modelo no devolvió texto." }, 502);
      return json({ reply, model: MODEL, mode: "ai" });
    } catch (error) {
      return json({
        error: "El motor de IA no pudo generar una respuesta.",
        detail: clean(error?.message, 300)
      }, 502);
    }
  }
};
