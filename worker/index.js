// Kimmiş? · Cloudflare Worker
// Site www/ klasöründeki statik dosyalardır. Bu dosya /kick/*, /rooms/* ve /turn isteklerini karşılar:
//   GET  /kick/ws?slug=kanal  → yayıncının tarayıcısı buraya WebSocket ile bağlanır
//   POST /kick/webhook        → Kick, sohbet mesajlarını (chat.message.sent) buraya gönderir
// Mesajlar kanal başına bir Durable Object (KickHub) üzerinden bağlı tarayıcılara iletilir.
// Gizli bilgi: KICK_CLIENT_SECRET (Cloudflare'de "secret" olarak tanımlanır, koda yazılmaz).

const API = "https://api.kick.com/public/v1";
const ID = "https://id.kick.com";
const SLUG_RE = /^[a-z0-9_-]{2,25}$/;

let appToken = null; // { token, exp }
let publicKey = null; // { key, at }

async function getAppToken(env) {
  if (appToken && appToken.exp > Date.now() + 60_000) return appToken.token;
  if (!env.KICK_CLIENT_SECRET) throw new Error("KICK_CLIENT_SECRET tanımlı değil");
  const r = await fetch(`${ID}/oauth/token`, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ grant_type: "client_credentials", client_id: env.KICK_CLIENT_ID, client_secret: env.KICK_CLIENT_SECRET }),
  });
  if (!r.ok) throw new Error(`giriş anahtarı alınamadı: ${r.status}`);
  const j = await r.json();
  appToken = { token: j.access_token, exp: Date.now() + (Number(j.expires_in) || 3600) * 1000 };
  return appToken.token;
}

async function kick(env, path, init = {}) {
  for (let i = 0; i < 2; i++) {
    const r = await fetch(API + path, {
      ...init,
      headers: { ...(init.headers || {}), Authorization: `Bearer ${await getAppToken(env)}`, Accept: "application/json" },
    });
    if (r.status === 401 && i === 0) { appToken = null; continue; }
    return r;
  }
}

async function channelId(env, slug) {
  const r = await kick(env, `/channels?slug=${encodeURIComponent(slug)}`);
  if (!r.ok) throw new Error(`kanal sorgusu: ${r.status}`);
  const j = await r.json();
  return j?.data?.[0]?.broadcaster_user_id || null;
}

// ---------- İmza doğrulama (Kick webhook) ----------
async function kickKey() {
  if (publicKey && Date.now() - publicKey.at < 6 * 3600_000) return publicKey.key;
  const r = await fetch(`${API}/public-key`);
  const pem = (await r.json())?.data?.public_key || "";
  const der = Uint8Array.from(atob(pem.replace(/-----[^-]+-----/g, "").replace(/\s+/g, "")), (c) => c.charCodeAt(0));
  const key = await crypto.subtle.importKey("spki", der, { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, false, ["verify"]);
  publicKey = { key, at: Date.now() };
  return key;
}
async function verify(req, body) {
  const id = req.headers.get("Kick-Event-Message-Id"), ts = req.headers.get("Kick-Event-Message-Timestamp"), sig = req.headers.get("Kick-Event-Signature");
  if (!id || !ts || !sig) return false;
  // Eski mesajları (tekrar oynatma) reddet
  if (Math.abs(Date.now() - Date.parse(ts)) > 10 * 60_000) return false;
  const data = new TextEncoder().encode(`${id}.${ts}.${body}`);
  const s = Uint8Array.from(atob(sig), (c) => c.charCodeAt(0));
  try { return await crypto.subtle.verify("RSASSA-PKCS1-v1_5", await kickKey(), s, data); }
  catch { publicKey = null; return false; }
}

export default {
  async fetch(req, env) {
    const url = new URL(req.url);
    if (url.pathname === "/kick/ws") {
      if (req.headers.get("Upgrade") !== "websocket") return new Response("WebSocket bekleniyor", { status: 426 });
      const slug = (url.searchParams.get("slug") || "").toLowerCase();
      if (!SLUG_RE.test(slug)) return new Response("Geçersiz kanal", { status: 400 });
      // Sadece bizim site ve uygulamalardan; adres başına saatte 20 bağlantı
      const origin = req.headers.get("Origin") || "null";
      if (!TURN_ORIGINS.includes(origin)) return new Response("izin yok", { status: 403 });
      const ip = req.headers.get("CF-Connecting-IP") || "?";
      const rl = await env.ROOMS.get(env.ROOMS.idFromName("lobby")).fetch("https://dir/kickrl", { method: "POST", headers: { "x-ip": ip }, body: "{}" });
      if (rl.status === 429) return wsError("Çok fazla deneme yapıldı, biraz sonra tekrar dene.");
      let bid;
      try { bid = await channelId(env, slug); } catch (e) { return wsError(`Kick bağlantısı kurulamadı (${String(e.message || e).slice(0, 80)}).`); }
      if (!bid) return wsError("Bu adla bir Kick kanalı bulunamadı.");
      const stub = env.HUB.get(env.HUB.idFromName(String(bid)));
      const u = new URL("https://hub/connect"); u.searchParams.set("bid", String(bid));
      return stub.fetch(new Request(u, req));
    }
    if (url.pathname === "/kick/webhook" && req.method === "POST") {
      if (Number(req.headers.get("Content-Length") || 0) > 64_000) return new Response("çok büyük", { status: 413 });
      const body = await req.text();
      if (body.length > 64_000) return new Response("çok büyük", { status: 413 });
      if (!(await verify(req, body))) return new Response("imza geçersiz", { status: 401 });
      if (req.headers.get("Kick-Event-Type") !== "chat.message.sent") return new Response("ok");
      let ev; try { ev = JSON.parse(body); } catch { return new Response("ok"); }
      const bid = ev?.broadcaster?.user_id;
      const user = ev?.sender?.username, text = ev?.content;
      if (!bid || typeof user !== "string" || typeof text !== "string") return new Response("ok");
      const stub = env.HUB.get(env.HUB.idFromName(String(bid)));
      await stub.fetch("https://hub/msg", { method: "POST", headers: { "x-mid": String(req.headers.get("Kick-Event-Message-Id") || "").slice(0, 64) }, body: JSON.stringify({ u: user.slice(0, 40), t: text.slice(0, 300) }) });
      return new Response("ok");
    }
    // TURN: doğrudan bağlantı kurulamayan oyuncular için kısa ömürlü aktarma bilgisi
    if (url.pathname === "/turn") return turn(req, env);
    // Herkese açık odalar: oda sahipleri kendini duyurur, oyuncular listeyi okur
    if (url.pathname.startsWith("/rooms/")) {
      const cors = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Methods": "GET, POST, OPTIONS", "Access-Control-Allow-Headers": "Content-Type" };
      if (req.method === "OPTIONS") return new Response(null, { headers: cors });
      const op = url.pathname.slice(7);
      if (!["list", "announce", "remove", "stat", "stats"].includes(op)) return new Response("yok", { status: 404, headers: cors });
      if (!["list", "stats"].includes(op) && req.method !== "POST") return new Response("POST bekleniyor", { status: 405, headers: cors });
      const stub = env.ROOMS.get(env.ROOMS.idFromName("lobby"));
      const r = await stub.fetch(`https://dir/${op}`, {
        method: ["list", "stats"].includes(op) ? "GET" : "POST",
        headers: { "x-ip": req.headers.get("CF-Connecting-IP") || "?" },
        body: ["list", "stats"].includes(op) ? undefined : (await req.text()).slice(0, 2000),
      });
      return new Response(r.body, { status: r.status, headers: { ...cors, "Content-Type": "application/json", "Cache-Control": "no-store" } });
    }
    if (url.pathname === "/kick/callback") return Response.redirect(new URL("/", url).toString(), 302);
    return env.ASSETS.fetch(req);
  },
};

// Bağlanır bağlanmaz hata mesajı gönderip kapanan WebSocket
function wsError(msg) {
  const [client, server] = Object.values(new WebSocketPair());
  server.accept();
  server.send(JSON.stringify({ status: "error", msg }));
  server.close(1000, "error");
  return new Response(null, { status: 101, webSocket: client });
}

// ---------- Kanal başına bir hub: abonelik + yayıncı bağlantıları ----------
export class KickHub {
  constructor(state, env) { this.state = state; this.env = env; }

  async fetch(req) {
    const url = new URL(req.url);
    if (url.pathname === "/connect") {
      const bid = Number(url.searchParams.get("bid"));
      if (this.state.getWebSockets().length >= 20) return wsError("Bu kanala çok fazla bağlantı var.");
      const [client, server] = Object.values(new WebSocketPair());
      this.state.acceptWebSocket(server);
      await this.state.storage.put("bid", bid);
      await this.state.storage.deleteAlarm();
      try {
        await this.ensureSub(bid);
        server.send(JSON.stringify({ status: "live" }));
      } catch (e) {
        server.send(JSON.stringify({ status: "error", msg: "Kick sohbetine abone olunamadı." }));
      }
      return new Response(null, { status: 101, webSocket: client });
    }
    if (url.pathname === "/msg") {
      // Aynı mesaj (yeniden gönderim) iki kez sayılmasın
      const mid = req.headers.get("x-mid");
      const seen = this.seen || (this.seen = new Set());
      if (mid) { if (seen.has(mid)) return new Response("ok"); seen.add(mid); if (seen.size > 2000) this.seen = new Set([...seen].slice(-1000)); }
      const data = await req.text();
      for (const ws of this.state.getWebSockets()) { try { ws.send(data); } catch {} }
      return new Response("ok");
    }
    return new Response("yok", { status: 404 });
  }

  async ensureSub(bid) {
    if (await this.state.storage.get("sub")) return;
    const r = await kick(this.env, "/events/subscriptions", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ events: [{ name: "chat.message.sent", version: 1 }], method: "webhook", broadcaster_user_id: bid }),
    });
    if (!r.ok) throw new Error(`subscribe ${r.status}`);
    const j = await r.json();
    const sub = j?.data?.[0]?.subscription_id;
    if (sub) await this.state.storage.put("sub", sub);
  }

  // Son yayıncı da ayrılınca 10 dakika bekle, kimse dönmezse aboneliği sil (Kick'in kanal sınırı için)
  async webSocketClose(ws) { this.scheduleCleanup(); }
  async webSocketError(ws) { this.scheduleCleanup(); }
  async webSocketMessage(ws, msg) { if (msg === "ping") ws.send("pong"); }
  async scheduleCleanup() {
    if (this.state.getWebSockets().length <= 1) await this.state.storage.setAlarm(Date.now() + 10 * 60_000);
  }
  async alarm() {
    if (this.state.getWebSockets().length) return;
    const sub = await this.state.storage.get("sub");
    if (sub) {
      try { await kick(this.env, `/events/subscriptions?id=${encodeURIComponent(sub)}`, { method: "DELETE" }); } catch {}
    }
    await this.state.storage.deleteAll();
  }
}

// ---------- TURN (Cloudflare Realtime) ----------
const TURN_ORIGINS = ["https://kimmis.birileriuretiyor.com", "https://appassets.androidplatform.net", "null", "http://localhost:8765"];
let turnCache = null; // { body, exp }
async function turn(req, env) {
  const origin = req.headers.get("Origin") || "null";
  const allowed = TURN_ORIGINS.includes(origin);
  const headers = { "Content-Type": "application/json", "Cache-Control": "no-store", "Access-Control-Allow-Origin": allowed ? origin : "https://kimmis.birileriuretiyor.com", "Vary": "Origin" };
  if (!allowed) return new Response('{"iceServers":[]}', { status: 403, headers });
  if (!env.TURN_KEY_ID || !env.TURN_KEY_API_TOKEN) return new Response('{"iceServers":[]}', { status: 503, headers });
  // Adres başına saatte 30 istek
  const ip = req.headers.get("CF-Connecting-IP") || "?";
  const rl = await env.ROOMS.get(env.ROOMS.idFromName("lobby")).fetch("https://dir/turnrl", { method: "POST", headers: { "x-ip": ip }, body: "{}" });
  if (rl.status === 429) return new Response('{"iceServers":[]}', { status: 429, headers });
  const now = Date.now();
  if (!turnCache || turnCache.exp - now < 3600_000) {
    const r = await fetch(`https://rtc.live.cloudflare.com/v1/turn/keys/${env.TURN_KEY_ID}/credentials/generate-ice-servers`, {
      method: "POST",
      headers: { Authorization: `Bearer ${env.TURN_KEY_API_TOKEN}`, "Content-Type": "application/json" },
      body: JSON.stringify({ ttl: 10800 }),
    });
    if (!r.ok) return new Response(JSON.stringify({ iceServers: [], err: `turn ${r.status}` }), { status: 502, headers });
    const j = await r.json();
    // Tarayıcıların engellediği 53 numaralı portu çıkar
    const ice = (j.iceServers || []).map((s) => ({ ...s, urls: [].concat(s.urls).filter((u) => !/:53(\?|$)/.test(u)) })).filter((s) => s.urls.length);
    turnCache = { body: JSON.stringify({ iceServers: ice }), exp: now + 10800_000 };
  }
  return new Response(turnCache.body, { headers });
}

// ---------- Herkese açık oda listesi (tek örnek, bellekte) ----------
const ROOM_TTL = 45_000;
const SETS = ["pop", "kediler", "bayraklar", "kpop", "klasik"];
const PHASES = ["lobby", "teams", "leaders", "picking", "playing", "over"];
export class RoomDir {
  constructor(state, env) { this.state = state; this.rooms = new Map(); }
  async fetch(req) {
    const url = new URL(req.url), now = Date.now(), ip = req.headers.get("x-ip") || "?";
    for (const [k, r] of this.rooms) if (now - r.ts > ROOM_TTL) this.rooms.delete(k);
    const out = (o, status = 200) => new Response(JSON.stringify(o), { status });
    if (url.pathname === "/kickrl") {
      const h = this.kickHits || (this.kickHits = new Map());
      const cur = h.get(ip);
      if (!cur || now - cur.t > 3600_000) h.set(ip, { t: now, n: 1 });
      else if (++cur.n > 20) return new Response("{}", { status: 429 });
      if (h.size > 5000) h.clear();
      return new Response("{}");
    }
    if (url.pathname === "/turnrl") {
      const h = this.turnHits || (this.turnHits = new Map());
      const cur = h.get(ip);
      if (!cur || now - cur.t > 3600_000) h.set(ip, { t: now, n: 1 });
      else if (++cur.n > 30) return new Response("{}", { status: 429 });
      if (h.size > 5000) h.clear();
      return new Response("{}");
    }
    // Bağlantı sayacı (gün başına; kimlik bilgisi tutulmaz)
    if (url.pathname === "/stats") {
      const all = await this.state.storage.list({ prefix: "s:" });
      const days = {};
      for (const [k, v] of all) { const [, d, e] = k.split(":"); (days[d] = days[d] || {})[e] = v; }
      return out({ days });
    }
    if (url.pathname === "/stat") {
      let b2; try { b2 = await req.json(); } catch { return out({ ok: false }, 400); }
      const e = ["ok", "fail", "relay"].includes(b2?.e) ? b2.e : null;
      if (!e) return out({ ok: false }, 400);
      if (!this.statDay || this.statDay !== new Date().toISOString().slice(0, 10)) { this.statHits = new Map(); this.statDay = new Date().toISOString().slice(0, 10); }
      const h = this.statHits;
      const n = (h.get(ip) || 0) + 1; h.set(ip, n); if (h.size > 20000) h.clear();
      if (n > 20) return out({ ok: false }, 429);
      const key = `s:${new Date().toISOString().slice(0, 10)}:${e}`;
      await this.state.storage.put(key, ((await this.state.storage.get(key)) || 0) + 1);
      return out({ ok: true });
    }
    if (url.pathname === "/list") {
      return out({ rooms: [...this.rooms.values()].slice(0, 200).map(({ ip, ts, ...r }) => r) });
    }
    let b; try { b = await req.json(); } catch { return out({ ok: false }, 400); }
    const code = String(b?.code || "");
    if (!/^[A-Z0-9]{5}$/.test(code)) return out({ ok: false }, 400);
    if (url.pathname === "/remove") {
      const r = this.rooms.get(code);
      if (r && r.ip === ip) this.rooms.delete(code);
      return out({ ok: true });
    }
    // /announce: aynı adresten en fazla 3 açık oda, toplam 500
    const prev = this.rooms.get(code);
    if (prev && prev.ip !== ip) return out({ ok: false }, 409);
    if (!prev) {
      const mine = [...this.rooms.values()].filter((r) => r.ip === ip).length;
      if (mine >= 3 || this.rooms.size >= 500) return out({ ok: false }, 429);
    }
    const limit = Math.min(10, Math.max(2, Math.floor(Number(b.limit)) || 4));
    this.rooms.set(code, {
      code, ip, ts: now,
      set: SETS.includes(b.set) ? b.set : "pop",
      players: Math.min(limit, Math.max(1, Math.floor(Number(b.players)) || 1)),
      limit,
      phase: PHASES.includes(b.phase) ? b.phase : "lobby",
      lang: b.lang === "en" ? "en" : "tr",
    });
    return out({ ok: true });
  }
}
