/* Kimmiş? — takım halinde online tahmin oyunu
 * Bağlantı: PeerJS (WebRTC). Odayı kuran cihaz (host) oyunu yönetir; diğer oyuncular
 * (tarayıcı ya da telefon uygulaması) ona bağlanır. Host her oyuncuya sadece görmesi
 * gerekeni gönderir: rakip takımın gizli kartı ve takım sohbeti gizli kalır.
 */
(() => {
  "use strict";

  const PEER_PREFIX = "kimmis-v2-";
  // Oyunun web adresi.
  // Mobil uygulamalardaki davet bağlantıları bu adresi kullanır; boşsa sadece oda kodu paylaşılır.
  const PUBLIC_URL = "https://kimmis.birileriuretiyor.com/";
  if (window.KIMMIS_APP) document.documentElement.classList.add("in-app");
  const BASE_TITLE = (window.kimmisT || ((x) => x))(document.title); // arama motorları için index.html'deki başlık korunur
  const IS_WEB = /^https?:$/.test(location.protocol) && location.hostname !== "appassets.androidplatform.net"
    && location.hostname !== "localhost" && location.hostname !== "127.0.0.1";
  const CODE_CHARS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  const BOARD_SIZE = 24;
  const MAX_PLAYERS = 10;
  // Profil avatarları (giriş ekranında seçilir, oyuncu listelerinde görünür)
  const AVATARS = [
    { e: "🦊", c: "#fbbf24,#f97316" }, { e: "🦄", c: "#f472b6,#a855f7" }, { e: "🐼", c: "#475569,#0f172a" },
    { e: "🦁", c: "#facc15,#d97706" }, { e: "🐱", c: "#c084fc,#6366f1" }, { e: "🤖", c: "#22d3ee,#2563eb" },
    { e: "👽", c: "#34d399,#0d9488" }, { e: "🐸", c: "#a3e635,#16a34a" }, { e: "🐯", c: "#fb923c,#dc2626" },
    { e: "🐙", c: "#f9a8d4,#db2777" },
  ];
  const AV_EMOJIS = AVATARS.map((a) => a.e);
  const ROUND_OPTIONS = [1, 3, 5, 7, 9, 11, 13, 15];
  const RANDOM_NAMES = ["GizliDedektif", "ZekiKedi", "UstaTahminci", "GizemliTilki", "SoruKralı", "PopKraliçe", "KaptanBulmaca", "İdolAvcısı", "SahneYıldızı"];
  const SESSION_KEY = "kimmis-session-v2";
  const HOST_KEY = "kimmis-host-v2";
  const PEER_OPTS = {
    debug: 1,
    config: {
      iceServers: [
        { urls: "stun:stun.l.google.com:19302" },
        { urls: "stun:stun1.l.google.com:19302" },
        { urls: "stun:global.stun.twilio.com:3478" },
      ],
    },
  };
  const TEAMS = {
    A: { name: "Pembe Takım", color: "#ff3fa4", emoji: "🩷" },
    B: { name: "Mavi Takım", color: "#22d3ee", emoji: "💙" },
  };
  const otherTeam = (t) => (t === "A" ? "B" : "A");

  const BY_ID = Object.fromEntries(PEOPLE.map((p) => [p.id, p]));
  const $ = (s) => document.querySelector(s);
  // HTML'e basılan her metin için: tırnaklar da kaçışlanır, böylece özellik (alt="…", title="…") içinde de güvenli
  const esc = (t) => String(t == null ? "" : t)
    .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
  const clean = (t, n) => String(t == null ? "" : t).replace(/\s+/g, " ").trim().slice(0, n);
  const isMobile = () => window.matchMedia("(max-width: 720px)").matches;

  const randHex = (bytes) => Array.from(crypto.getRandomValues(new Uint8Array(bytes)), (b) => b.toString(16).padStart(2, "0")).join("");
  const ID_RE = /^[0-9a-f]{16}$/;   // oyuncu kimliği
  const HEX32_RE = /^[0-9a-f]{32}$/; // gizli anahtar ve tek kullanımlık sayılar
  // Her sekmenin/cihazın kalıcı oyuncu kimliği (yenilemede aynı kalır). Herkes görür.
  const PID = (() => {
    try {
      let p = sessionStorage.getItem("kimmis-pid");
      if (!p || !ID_RE.test(p)) { p = randHex(8); sessionStorage.setItem("kimmis-pid", p); }
      return p;
    } catch { return randHex(8); }
  })();
  // Gizli anahtar: sadece bu cihazda ve katıldığı odanın sahibinde bulunur, kimseye gösterilmez.
  // Odaya yeniden bağlanırken iki taraf da bu anahtarı bildiğini kanıtlar (anahtarın kendisi gönderilmez);
  // böylece kimse başka bir oyuncunun ya da oda sahibinin yerine geçemez.
  const KEY = (() => {
    try {
      let k = sessionStorage.getItem("kimmis-key");
      if (!k || !HEX32_RE.test(k)) { k = randHex(16); sessionStorage.setItem("kimmis-key", k); }
      return k;
    } catch { return randHex(16); }
  })();
  // Bu sekmenin daha önce katıldığı odalar: buralara yeniden bağlanırken oda sahibi kendini kanıtlamalı
  const JOINED_KEY = "kimmis-joined";
  const joinedRooms = () => { try { return JSON.parse(sessionStorage.getItem(JOINED_KEY) || "[]"); } catch { return []; } };
  const hasJoined = (code) => joinedRooms().includes(code);
  function setJoined(code, on) {
    try {
      const list = joinedRooms().filter((c) => c !== code);
      if (on) list.push(code);
      sessionStorage.setItem(JOINED_KEY, JSON.stringify(list.slice(-10)));
    } catch {}
  }

  // HMAC-SHA256 (eşzamanlı; telefon uygulamalarındaki WebView'lerde crypto.subtle her zaman bulunmuyor)
  const SHA_K = new Uint32Array([
    0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
    0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
    0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
    0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
    0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
    0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
    0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
    0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
  ]);
  function sha256(msg) { // msg: Uint8Array -> Uint8Array(32)
    const len = msg.length, total = ((len + 9 + 63) >> 6) << 6;
    const buf = new Uint8Array(total);
    buf.set(msg); buf[len] = 0x80;
    const dv = new DataView(buf.buffer);
    dv.setUint32(total - 8, Math.floor(len / 0x20000000)); dv.setUint32(total - 4, (len << 3) >>> 0);
    const h = new Uint32Array([0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19]);
    const w = new Uint32Array(64);
    const rotr = (x, n) => (x >>> n) | (x << (32 - n));
    for (let o = 0; o < total; o += 64) {
      for (let i = 0; i < 16; i++) w[i] = dv.getUint32(o + i * 4);
      for (let i = 16; i < 64; i++) {
        const s0 = rotr(w[i - 15], 7) ^ rotr(w[i - 15], 18) ^ (w[i - 15] >>> 3);
        const s1 = rotr(w[i - 2], 17) ^ rotr(w[i - 2], 19) ^ (w[i - 2] >>> 10);
        w[i] = (w[i - 16] + s0 + w[i - 7] + s1) >>> 0;
      }
      let [a, b, c, d, e, f, g, k] = h;
      for (let i = 0; i < 64; i++) {
        const t1 = (k + (rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25)) + ((e & f) ^ (~e & g)) + SHA_K[i] + w[i]) >>> 0;
        const t2 = ((rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22)) + ((a & b) ^ (a & c) ^ (b & c))) >>> 0;
        k = g; g = f; f = e; e = (d + t1) >>> 0; d = c; c = b; b = a; a = (t1 + t2) >>> 0;
      }
      h[0] += a; h[1] += b; h[2] += c; h[3] += d; h[4] += e; h[5] += f; h[6] += g; h[7] += k;
    }
    const out = new Uint8Array(32);
    for (let i = 0; i < 8; i++) new DataView(out.buffer).setUint32(i * 4, h[i]);
    return out;
  }
  function hmac(keyHex, text) { // -> hex
    const key = new Uint8Array(64);
    key.set(keyHex.match(/../g).map((x) => parseInt(x, 16)));
    const msg = new TextEncoder().encode(text);
    const pad = (v) => key.map((b) => b ^ v);
    const inner = new Uint8Array(64 + msg.length); inner.set(pad(0x36)); inner.set(msg, 64);
    const outer = new Uint8Array(96); outer.set(pad(0x5c)); outer.set(sha256(inner), 64);
    return Array.from(sha256(outer), (b) => b.toString(16).padStart(2, "0")).join("");
  }
  // Sabit zamanlı karşılaştırma (kanıtı harf harf tahmin etmeyi zorlaştırır)
  const sameHex = (a, b) => {
    if (typeof a !== "string" || typeof b !== "string" || a.length !== b.length) return false;
    let d = 0;
    for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
    return d === 0;
  };

  // ---------- İstemci durumu (her cihazda) ----------
  let C = { code: null, isHost: false, name: "", view: null, chat: [], scope: "all" };
  let peer = null, hostConn = null;            // misafir: host'a bağlantı
  const conns = new Map();                      // host: pid -> bağlantı
  let H = null;                                 // host: oyunun tamamı
  let guessing = false, everConnected = false, reconnectTimer = null, idRetries = 0;
  let unread = 0, activeTab = "board", lastCols = 0;

  const v = () => C.view;
  var S = null; // yayıncı modu durumu (aşağıda kurulur)
  const BOT = "__sohbet"; // yayıncı modunda sohbeti temsil eden oyuncu
  const ROOMS_API = "https://kimmis.birileriuretiyor.com/rooms";
  // TURN: doğrudan bağlantı kurulamazsa (mobil veri, bazı Wi-Fi'ler) Cloudflare üzerinden aktarılır.
  // Bilgi alınamazsa oyun eskisi gibi sadece doğrudan bağlantıyla çalışır.
  const BASE_ICE = PEER_OPTS.config.iceServers.slice();
  async function loadTurn() {
    try {
      const ctl = new AbortController(); setTimeout(() => ctl.abort(), 4000);
      const r = await fetch("https://kimmis.birileriuretiyor.com/turn", { signal: ctl.signal, cache: "no-store" });
      const j = await r.json();
      if (Array.isArray(j.iceServers) && j.iceServers.length) PEER_OPTS.config.iceServers = [...BASE_ICE, ...j.iceServers];
    } catch {}
  }
  loadTurn();
  setInterval(loadTurn, 3600_000);
  // Bağlantı sayacı: kimlik bilgisi yok, sadece "kuruldu / kurulamadı / aktarmayla kuruldu" sayılır
  let statDone = false;
  function connStat(e) {
    if (statDone || location.hostname === "localhost") return;
    statDone = true;
    fetch(`${ROOMS_API}/stat`, { method: "POST", headers: { "Content-Type": "text/plain" }, keepalive: true, body: JSON.stringify({ e }) }).catch(() => {});
  }
  // Herkese açık odalarda küfür gizlenir (basit kelime listesi)
  const BAD_ROOTS = ["orospu", "siktir", "sikerim", "sikeyim", "sikik", "yarrak", "amina", "amcik", "anani", "pezevenk", "kahpe", "yavsak", "serefsiz", "gavat", "kaltak",
    "fuck", "shit", "bitch", "cunt", "nigger", "nigga", "faggot", "whore", "slut", "asshole", "motherf", "pussy", "dickhead"];
  const BAD_WORDS = new Set(["amk", "aq", "amq", "oc", "pic", "sik", "got", "ibne", "pust", "mk", "dick", "cock"]);
  const badNorm = (t) => t.toLocaleLowerCase("tr").replace(/ç/g, "c").replace(/ğ/g, "g").replace(/ı/g, "i").replace(/ö/g, "o").replace(/ş/g, "s").replace(/ü/g, "u").replace(/[^a-z0-9]/g, "");
  function maskBad(text) {
    return String(text).split(/(\s+)/).map((w) => {
      const n = badNorm(w);
      if (!n) return w;
      // "got" İngilizcede yaygın: sadece "göt" yazımı sayılır
      if (n === "got" && !/ö/i.test(w)) return w;
      return BAD_WORDS.has(n) || BAD_ROOTS.some((r) => n.startsWith(r)) ? "★".repeat(Math.min(6, w.length)) : w;
    }).join("");
  }
  const myTurn = () => !!v() && v().phase === "playing" && v().turn === v().myTeam;
  const canSpeak = () => myTurn() && v().iAmNarrator; // soruyu/tahmini sadece anlatıcı yapar
  const nameOf = (pid) => v()?.players.find((p) => p.pid === pid)?.name || "?";

  function saveSession() {
    try {
      if (!C.code) { sessionStorage.removeItem(SESSION_KEY); sessionStorage.removeItem(HOST_KEY); return; }
      sessionStorage.setItem(SESSION_KEY, JSON.stringify({ code: C.code, isHost: C.isHost, name: C.name }));
      if (C.isHost && H) sessionStorage.setItem(HOST_KEY, JSON.stringify(H));
    } catch {}
  }

  // ---------- Yardımcılar ----------
  function genCode() {
    let c = "";
    for (const n of crypto.getRandomValues(new Uint32Array(5))) c += CODE_CHARS[n % CODE_CHARS.length];
    return c;
  }
  function shuffle(a) {
    a = a.slice();
    for (let i = a.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [a[i], a[j]] = [a[j], a[i]];
    }
    return a;
  }
  function pickBoard() {
    const rs = resolveSet(H.cardSet);
    if (rs && rs.cards.length) return shuffle(rs.cards).slice(0, BOARD_SIZE).map((c) => c.id);
    // Ana grupların hepsi + kalan yerler diğer gruplardan, mümkünse 12 kız 12 erkek
    const core = PEOPLE.filter((p) => CORE_GROUPS.includes(p.grp)).slice(0, BOARD_SIZE);
    const rest = shuffle(PEOPLE.filter((p) => !core.includes(p)));
    const half = BOARD_SIZE / 2;
    const picked = [...core];
    for (const g of ["k", "e"]) {
      const need = half - picked.filter((p) => p.g === g).length;
      picked.push(...rest.filter((p) => p.g === g).slice(0, Math.max(0, need)));
    }
    for (const p of rest) if (picked.length < BOARD_SIZE && !picked.includes(p)) picked.push(p);
    return shuffle(picked.slice(0, BOARD_SIZE)).map((p) => p.id);
  }
  function initials(name) {
    return name.split(/\s+/).map((w) => w[0]).slice(0, 2).join("").toLocaleUpperCase("tr");
  }
  function hue(id) {
    let h = 0;
    for (const ch of id) h = (h * 31 + ch.charCodeAt(0)) % 360;
    return h;
  }
  function toast(text, ms = 2600) {
    const t = $("#toast");
    t.textContent = text;
    t.hidden = false;
    clearTimeout(toast._t);
    toast._t = setTimeout(() => (t.hidden = true), ms);
  }
  // Uygulama içi onay penceresi (tarayıcının confirm/prompt pencereleri yerine)
  let dialogOpen = false;
  let dialogCancel = null; // geri tuşu açık pencereyi kapatabilsin
  function dialog({ title, text = "", ok = "Tamam", cancel = "Vazgeç", card = null, danger = false, input = null }) {
    return new Promise((resolve) => {
      const d = $("#dialog"), okBtn = $("#dlgOk"), cancelBtn = $("#dlgCancel"), inp = $("#dlgInput"), c = $("#dlgCard");
      $("#dlgTitle").textContent = title;
      $("#dlgText").textContent = text;
      $("#dlgText").hidden = !text;
      c.hidden = !card;
      if (card) setPhoto(c, card);
      inp.hidden = input == null;
      if (input != null) inp.value = input;
      okBtn.textContent = ok;
      okBtn.className = "btn " + (danger ? "danger" : "primary");
      cancelBtn.textContent = cancel || "";
      cancelBtn.hidden = !cancel;
      const done = (val) => {
        d.hidden = true; dialogOpen = false; dialogCancel = null;
        okBtn.onclick = cancelBtn.onclick = d.onclick = null;
        document.removeEventListener("keydown", onKey);
        resolve(val);
      };
      const onKey = (e) => {
        if (e.key === "Escape") done(false);
        else if (e.key === "Enter" && document.activeElement !== cancelBtn) { e.preventDefault(); done(true); }
      };
      okBtn.onclick = () => done(true);
      cancelBtn.onclick = () => done(false);
      d.onclick = (e) => { if (e.target === d) done(false); };
      document.addEventListener("keydown", onKey);
      dialogOpen = true;
      dialogCancel = () => done(false);
      d.hidden = false;
      if (input != null) { inp.focus(); inp.select(); } else okBtn.focus();
    });
  }
  function buzz(p = 60) {
    try {
      // iPhone uygulamasında dokunsal geri bildirim (Taptic Engine)
      const h = window.webkit?.messageHandlers?.haptic;
      if (h) { h.postMessage(Array.isArray(p) ? (p.reduce((a, b) => a + b, 0) > 400 ? "success" : "medium") : p > 150 ? "heavy" : "light"); return; }
      navigator.vibrate && navigator.vibrate(p);
    } catch {}
  }
  function setLobbyMsg(t) { const el = $("#lobbyMsg"); el.textContent = t || ""; delete el.dataset.connecting; }

  // ---------- Fotoğraflar ----------
  // Önce people.js'teki "img" adresi, yoksa foto/<id>/foto.jpg (.jpeg/.png/.webp) denenir;
  // hiçbiri yoksa grup renginde isim kartı görünür.
  const PHOTO = {};
  let photoTimer = null, photoVer = 0;
  const PHOTO_EXTS = ["jpg", "jpeg", "png", "webp", "JPG", "JPEG", "PNG"];
  function probePhotos() {
    for (const p of PEOPLE) {
      const candidates = p.img ? [p.img] : PHOTO_EXTS.map((ext) => `foto/${p.id}/foto.${ext}`);
      const tryNext = (i) => {
        if (i >= candidates.length) return;
        const im = new Image();
        im.referrerPolicy = "no-referrer";
        im.onload = () => {
          PHOTO[p.id] = candidates[i];
          clearTimeout(photoTimer);
          photoVer++;
          photoTimer = setTimeout(render, 100);
        };
        im.onerror = () => tryNext(i + 1);
        im.src = candidates[i];
      };
      tryNext(0);
    }
  }
  // ---------- Kart setleri ----------
  // Varsayılan set people.js'teki ünlüler. Oda sahibi kendi setini kurabilir;
  // özel kartların kimliği "u_" ile başlar ve sadece o odada geçerlidir.
  const SET_MIN = 12, SET_MAX = 40, MYSET_KEY = "kimmis-myset", MYSETS_KEY = "kimmis-mysets";
  const IMG_RE = /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/;
  let activeSet = null; // { id, rev, name, cards }
  function sanitizeSet(set) {
    if (!set || !Array.isArray(set.cards)) return null;
    const cards = [];
    for (const c of set.cards.slice(0, SET_MAX)) {
      const name = clean(c && c.name, 24);
      if (!name) continue;
      const img = typeof c.img === "string" && c.img.length < 260000 && IMG_RE.test(c.img) ? c.img : null;
      cards.push({ id: "u_" + cards.length, name, full: name, sub: clean(c.sub, 24), emoji: clean(c.emoji, 8), img, g: "x" });
    }
    return { id: clean(set.id, 40) || "set", rev: Number(set.rev) || 0, name: clean(set.name, 30) || "Kendi setim", cards };
  }
  // Eski sürümlerin (1.1 ve öncesi) tanıdığı hazır setler
  const LEGACY_SETS = ["kediler", "bayraklar", "kpop"];
  // Misafir bu hazır seti tanımıyorsa kartlar fotoğraflarıyla birlikte gönderilir (kendi seti gibi)
  const packCache = new Map();
  function packBuiltin(id) {
    if (packCache.has(id)) return packCache.get(id);
    const s = window.KIMMIS_SETS?.get(id);
    const pr = !s ? Promise.resolve(null) : Promise.all(s.cards.map((c) => new Promise((res) => {
      const im = new Image();
      im.onload = () => {
        try {
          const cv = document.createElement("canvas"); cv.width = 300; cv.height = 400;
          const k = Math.max(300 / im.naturalWidth, 400 / im.naturalHeight), w = im.naturalWidth * k, h = im.naturalHeight * k;
          cv.getContext("2d").drawImage(im, (300 - w) / 2, (400 - h) / 2, w, h);
          res({ name: c.name, sub: c.sub, img: cv.toDataURL("image/jpeg", 0.82) });
        } catch { res({ name: c.name, sub: c.sub }); }
      };
      im.onerror = () => res({ name: c.name, sub: c.sub });
      im.src = c.photo + ".jpg";
    }))).then((cards) => ({ id: "b_" + id, rev: 1, name: s.name, cards }));
    packCache.set(id, pr);
    return pr;
  }
  function sendCardSet(c) {
    const cs = H && H.cardSet;
    const send = (set) => { try { if (c.open) c.send({ t: "cardset", set }); } catch {} };
    if (!cs || !cs.builtin || (c._bs || LEGACY_SETS).includes(cs.builtin)) return send(cs || null);
    packBuiltin(cs.builtin).then((set) => { if (H && H.cardSet === cs) send(set || cs); });
  }
  // Hazır setler (sets.js) cihazda çizilir; ağ üzerinden sadece set adı gider
  function resolveSet(set) {
    if (!set) return null;
    if (set.builtin) return (window.KIMMIS_SETS && window.KIMMIS_SETS.get(String(set.builtin))) || null;
    return sanitizeSet(set);
  }
  function registerSet(set) {
    for (const id of Object.keys(BY_ID)) if (id.startsWith("u_")) { delete BY_ID[id]; delete PHOTO[id]; }
    activeSet = resolveSet(set);
    if (activeSet) for (const c of activeSet.cards) { BY_ID[c.id] = c; if (c.img) PHOTO[c.id] = c.img; }
    // Hazır setlerde foto-set/<set>/<kart>.jpg varsa çizim yerine o fotoğraf kullanılır
    if (activeSet && activeSet.builtin) {
      const key = setKey(activeSet);
      window.KIMMIS_SETS?.enhance?.(activeSet.builtin, activeSet.cards, (id, oldUrl, url) => {
        if (setKey(activeSet) !== key || PHOTO[id] !== oldUrl) return; // kullanıcı fotoğrafı varsa dokunma
        PHOTO[id] = url; photoVer++;
        clearTimeout(photoTimer); photoTimer = setTimeout(render, 100);
      });
      for (const c of activeSet.cards) {
        if (!c.photo) continue;
        const tryNext = (i) => {
          if (i >= PHOTO_EXTS.length) return;
          const url = `${c.photo}.${PHOTO_EXTS[i]}`, im = new Image();
          im.onload = () => {
            if (setKey(activeSet) !== key) return;
            PHOTO[c.id] = url; photoVer++;
            clearTimeout(photoTimer); photoTimer = setTimeout(render, 100);
          };
          im.onerror = () => tryNext(i + 1);
          im.src = url;
        };
        tryNext(0);
      }
    }
  }
  const setKey = (s) => (s ? s.id + "@" + s.rev : "");

  // TR Pop: köşeden taşan plaklı isim kartı (fotoğraf yerine)
  const POP_COLORS = { manifest: ["#FFC2DD", "#F06AA8"], crush: ["#BFE3FF", "#4A90E2"], perma: ["#B9F2D9", "#4FC3A1"],
    aura: ["#DCC8FF", "#9B6BF2"], karm6: ["#FFD0A8", "#F2864B"], mantra: ["#BDF0F5", "#3FB6C9"], radikal: ["#FFE3A3", "#E0A93B"] };
  function vinylHTML(p) {
    const [c1, c2] = POP_COLORS[p.grp];
    const n = p.name, fs = n.length <= 4 ? 19 : n.length === 5 ? 17 : n.length === 6 ? 15 : n.length === 7 ? 13.5 : 12;
    return `<div class="vin" style="--c1:${c1};--c2:${c2}"><b class="vin-n" style="font-size:min(${fs}cqw, ${(fs * 0.85).toFixed(1)}cqh)">${esc(n)}</b>` +
      `<span class="vin-g">${esc((GROUPS[p.grp]?.name || "").toLocaleUpperCase("tr"))}</span><i class="vin-disc"><i class="vin-lab"></i></i></div>`;
  }
  // K-pop: retro kaset kartı
  function tapeHTML(p) {
    const [c1, c2] = p.tape.colors, n = p.name, g = esc(p.tape.group);
    const fs = n.length <= 4 ? 15 : n.length <= 6 ? 13 : n.length <= 8 ? 11 : 9.5;
    return `<div class="tape" style="--c1:${c1};--c2:${c2}">` +
      `<div class="tape-body"><div class="tape-lab"><b>${g}</b></div><div class="tape-win"><i></i><i></i></div></div>` +
      `<b class="tape-n" style="font-size:min(${fs}cqw, ${(fs * 0.8).toFixed(1)}cqh)">${esc(n)}</b></div>`;
  }
  function photoHTML(id, badge = true) {
    const p = BY_ID[id];
    if (!p) return "";
    if (p.tape && (!PHOTO[id] || PHOTO[id] === p.img)) return tapeHTML(p);
    if (!PHOTO[id] && p.grp && POP_COLORS[p.grp]) return vinylHTML(p);
    const grp = GROUPS[p.grp] || { name: "", color: `hsl(${hue(id)} 55% 38%)` };
    return `<div class="initials g-${p.g || "x"}${p.emoji && !PHOTO[id] ? " has-emoji" : ""}" style="--gc:${grp.color}"><b>${initials(p.full || p.name)}</b>${p.emoji && !PHOTO[id] ? `<i class="emo">${esc(p.emoji)}</i>` : ""}</div>` +
      (PHOTO[id] ? `<img src="${PHOTO[id]}" alt="${esc(p.full || p.name)}" referrerpolicy="no-referrer">` : "") +
      (badge ? `<span class="grp" style="--gc:${grp.color}">${grp.name}</span>` : "");
  }
  // Kart altı: üstte ad (ikinci adla), altta soyad
  function nameHTML(id) {
    const parts = (BY_ID[id].full || BY_ID[id].name).split(/\s+/);
    const last = parts.length > 1 ? parts.pop() : "";
    const g = GROUPS[BY_ID[id].grp], sub = BY_ID[id].sub;
    return `<span class="fn">${esc(parts.join(" "))}</span>` + (last ? `<span class="ln">${esc(last)}</span>` : "") +
      (g ? `<span class="gn" style="--gc:${g.color}">${g.name}</span>` : sub ? `<span class="gn sub">${esc(sub)}</span>` : "");
  }
  function setPhoto(el, id) { el.innerHTML = id ? photoHTML(id) : ""; }

  // =====================================================================
  //  HOST: oyunun tek doğru kaynağı
  // =====================================================================
  const emptyTeam = () => ({ secret: null, pickedBy: null, down: [] });
  function freshHost(code) {
    return {
      code, hostPid: PID, round: 0, phase: "lobby",
      players: {}, order: [],
      board: [], layout: { A: [], B: [] }, first: null, turn: null,
      teams: { A: emptyTeam(), B: emptyTeam() },
      pending: null, lastAnswer: null, result: null,
      chat: [], chatSeq: 0,
      settings: { turnSec: 90, discussSec: 120, voiceMode: "all" }, deadline: null, stage: "ask",
      votes: { A: {}, B: {} }, pickDeadline: null,
      narrator: { A: null, B: null },
    };
  }
  const teamMembers = (t) => H.order.filter((pid) => H.players[pid].team === t);

  const roomLimit = () => Math.min(MAX_PLAYERS, Math.max(2, H.settings?.maxPlayers || MAX_PLAYERS));
  // Sadece gerçekten kayıtlı oyuncular ("__proto__" gibi devralınan adlar oyuncu sayılmaz)
  const hasPlayer = (pid) => typeof pid === "string" && Object.prototype.hasOwnProperty.call(H.players, pid);
  // Bir bağlantıdan gelen mesaj sağanağını sınırla: kısa süreli 30 mesaj, sonra saniyede 10
  function msgAllowed(c) {
    const now = Date.now();
    c._tok = Math.min(30, (c._tok ?? 30) + ((now - (c._ts || now)) / 1000) * 10);
    c._ts = now;
    if (c._tok < 1) return false;
    c._tok -= 1;
    return true;
  }
  function addPlayer(pid, name, avatar) {
    if (H.public && pid !== H.hostPid) { name = maskBad(name); if (/★/.test(name)) name = "Oyuncu"; }
    const p = hasPlayer(pid) ? H.players[pid] : null;
    const av = AV_EMOJIS.includes(avatar) ? avatar : null;
    if (p) { p.name = name; p.online = true; p.offlineSince = null; if (av) p.avatar = av; return true; }
    if (H.order.length >= roomLimit()) return false;
    // Maç sürerken gelen kişi izleyici olur: odadadır ama kartları görmez, tur bitince takıma girer
    if (["leaders", "picking", "playing", "over"].includes(H.phase)) {
      H.players[pid] = { name, team: null, online: true, waiting: true, avatar: av };
      H.order.push(pid);
      hostSys(`👀 ${name} odaya katıldı; bu tur bitince oyuna girecek.`);
      return true;
    }
    // Odada ya da takım seçiminde: takımsız başlar, takımını kendisi seçer
    H.players[pid] = { name, team: null, online: true, avatar: av };
    H.order.push(pid);
    hostSys(`${name} odaya katıldı.`);
    return true;
  }
  // Tur bitti: bekleyen izleyicileri az kişili takıma yerleştir
  function admitWaiting() {
    for (const pid of H.order) {
      const p = H.players[pid];
      if (!p.waiting) continue;
      const team = teamMembers("A").length <= teamMembers("B").length ? "A" : "B";
      p.team = team;
      p.waiting = false;
    }
  }

  function hostChat(entry) {
    const e = { ...entry, id: ++H.chatSeq, ts: Date.now() };
    H.chat.push(e);
    if (H.chat.length > 400) H.chat = H.chat.slice(-400);
    for (const pid of H.order) {
      const team = H.players[pid].team;
      if (e.scope !== "all" && e.scope !== team) continue;
      if (pid === PID) receiveChat(e);
      else { const c = conns.get(pid); if (c && c.open) c.send({ t: "chat", entry: e }); }
    }
  }
  const hostSys = (text, scope = "all") => hostChat({ from: null, kind: "sys", scope, text });

  function viewFor(pid) {
    const me = H.players[pid];
    const my = me ? me.team : null;
    const opp = my ? otherTeam(my) : null;
    return {
      code: H.code, hostPid: H.hostPid, you: pid,
      phase: H.phase, round: H.round,
      // İzleyici tur sırasında hiçbir kartı görmez
      board: !my && (H.phase === "picking" || H.phase === "playing") ? [] : (my && H.layout?.[my]?.length ? H.layout[my] : H.board),
      spectator: !my,
      first: H.first, turn: H.turn,
      players: H.order.map((id) => ({
        pid: id, name: H.players[id].name, team: H.players[id].team,
        online: id === H.hostPid || !!H.players[id].online,
        peerId: H.players[id].peerId || null, voice: !!H.players[id].voice, muted: !!H.players[id].muted,
        waiting: !H.players[id].team,
        avatar: H.players[id].avatar || null,
      })),
      myTeam: my,
      mySecret: my ? H.teams[my].secret : null,
      // Oylama: sadece kendi takımının oyları görünür
      myVotes: my && H.phase === "picking"
        ? Object.fromEntries(Object.entries(tally(my)).map(([id, pids]) => [id, pids.map((x) => H.players[x].name)]))
        : {},
      myVote: my ? (H.votes?.[my]?.[pid] || null) : null,
      narrator: { A: H.narrator?.A || null, B: H.narrator?.B || null },
      iAmNarrator: my ? isNarrator(pid, my) : false,

      myTeamSize: my ? onlineMembers(my).length : 0,
      pickVoters: my ? { voted: onlineMembers(my).filter((x) => H.votes?.[my]?.[x]).length, total: onlineMembers(my).length } : { voted: 0, total: 0 },
      oppPicked: opp ? !!H.teams[opp].secret : false,
      myDown: my ? [...H.teams[my].down] : [],
      // Rakip tahtası için sadece indirilen kartların konumu gider (kim olduğu gitmez)
      oppDownPos: opp ? oppPositions(opp) : [],
      pending: H.pending, lastAnswer: H.lastAnswer, result: H.result,
      stage: H.stage || "ask",
      match: matchState(),
      limit: roomLimit(),
      public: !!H.public,
      voiceMode: ["team", "off"].includes(H.settings?.voiceMode) ? H.settings.voiceMode : "all",
      cardSet: H.cardSet ? { id: H.cardSet.id, rev: H.cardSet.rev, name: H.cardSet.name, count: H.cardSet.count || H.cardSet.cards?.length || 0, builtin: H.cardSet.builtin || null } : null,
      leaderLeft: H.phase === "leaders" && H.leaderDeadline ? Math.max(0, H.leaderDeadline - Date.now()) : null,
      timer: H.phase === "picking"
        ? { sec: turnSec(), dsec: discussSec(), kind: "pick", total: PICK_SEC, left: H.pickDeadline ? Math.max(0, H.pickDeadline - Date.now()) : null }
        : {
          sec: turnSec(), dsec: discussSec(),
          kind: H.pending ? "answer" : H.stage === "discuss" ? "discuss" : "turn",
          total: H.pending ? ANSWER_SEC : H.stage === "discuss" ? discussSec() : turnSec(),
          left: H.phase === "playing" && H.deadline ? Math.max(0, H.deadline - Date.now()) : null,
        },
    };
  }

  function oppPositions(t) {
    const lay = H.layout?.[t]?.length ? H.layout[t] : H.board;
    const down = H.teams[t].down;
    const out = [];
    lay.forEach((id, i) => { if (down.includes(id)) out.push(i); });
    return out;
  }

  // ---------- Tur süresi (host tutar) ----------
  // Sıra bir takıma geçince süre başlar; soru sorulunca durur; süre biterse sıra karşıya geçer.
  const TIMER_OPTIONS = [60, 90, 120, 0];
  const DISCUSS_OPTIONS = [90, 120, 180, 0];
  // Cevap sonrası değerlendirme süresi: soran takım cevabı konuşur, kartları indirir
  const discussSec = () => (H.settings && DISCUSS_OPTIONS.includes(H.settings.discussSec) ? H.settings.discussSec : 120);
  let hostTimer = null;
  const turnSec = () => (H.settings && TIMER_OPTIONS.includes(H.settings.turnSec) ? H.settings.turnSec : 90);
  const timerLabel = (sec) => (sec ? `${String(sec / 60).replace(".", ",")} dk` : "Süresiz");
  function startTurnClock() { H.deadline = turnSec() > 0 ? Date.now() + turnSec() * 1000 : null; }
  // Soru sorulunca karşı takımın cevap süresi (oda "Süresiz" ise yok)
  const ANSWER_SEC = 30;
  function startAnswerClock() { H.deadline = turnSec() > 0 ? Date.now() + ANSWER_SEC * 1000 : null; }
  function stopTurnClock() { H.deadline = null; }

  // ---------- Anlatıcı ----------
  // Her takım sırası geldiğinde anlatıcı takımda sırayla değişir; gönüllü olan öne geçer.
  // Soruyu ve tahmini sadece anlatıcı yapar; diğerleri takım sohbetinden yardım eder.
  function ensureNarr() {
    if (!H.narrator) H.narrator = { A: null, B: null };

  }
  function assignNarrator(t, announce = true) {
    ensureNarr();
    const members = onlineMembers(t);
    if (!members.length) { H.narrator[t] = null; return; }
    const i = members.indexOf(H.narrator[t]);
    const pick = members[(i + 1) % members.length];
    H.narrator[t] = pick;
    if (announce) hostSys(`🎙 ${TEAMS[t].name}'ın anlatıcısının bağlantısı koptu; yeni anlatıcı: ${H.players[pick].name}`);
  }
  const isNarrator = (pid, t) => {
    ensureNarr();
    const n = H.narrator[t];
    // Anlatıcı yoksa ya da bağlantısı koptuysa takımdan herkes sorabilir
    return !n || n === pid || !onlineMembers(t).includes(n);
  };
  function beginTurn() {
    H.stage = "ask";
    // Anlatıcı tur boyunca aynı kalır; sadece bağlantısı koptuysa değişir
    const n = H.narrator?.[H.turn];
    if (!n || !onlineMembers(H.turn).includes(n)) assignNarrator(H.turn);
    startTurnClock();
  }
  // Cevap geldi: soran takım için değerlendirme süresi başlar (sıra henüz geçmez)
  function beginDiscuss() {
    H.stage = "discuss";
    H.deadline = discussSec() > 0 ? Date.now() + discussSec() * 1000 : null;
  }
  // Değerlendirme bitti: sıra rakip takıma geçer
  function passTurn(reason) {
    const t = H.turn;
    // Yayıncı modunda (sohbet kartı bulur) sıra hep sohbettedir
    H.turn = H.streamVs && H.players[BOT]?.team ? H.players[BOT].team : otherTeam(t);
    if (reason) hostSys(reason.replace("{from}", TEAMS[t].name).replace("{to}", TEAMS[H.turn].name));
    beginTurn();
  }
  function onTurnExpire() {
    if (!H || H.phase !== "playing" || !H.deadline || Date.now() < H.deadline - 150) return;
    if (H.pending) {
      // Cevap gelmedi: soru cevapsız sayılır, soran takım yeniden sorar
      const t = H.pending.team;
      H.pending = null; H.lastAnswer = null; H.stage = "ask";
      hostSys(`⏱ Cevap gelmedi, ${TEAMS[t].name} yeniden sorabilir.`);
      startTurnClock();
    } else if (H.stage === "discuss") {
      passTurn("⏱ Süre bitti, sıra {to}'da.");
    } else {
      H.lastAnswer = null;
      passTurn("⏱ Süre doldu, sıra {to}'da.");
    }
    broadcast();
  }

  // ---------- Gizli kart oylaması (host tutar) ----------
  // Her takım 30 sn içinde oy verir. Herkes aynı karta oy verirse hemen, yoksa süre bitince en çok oy alan kart seçilir.
  const PICK_SEC = 30;
  const onlineMembers = (t) => teamMembers(t).filter((pid) => pid === H.hostPid || H.players[pid].online);
  function startPickClock() { H.pickDeadline = Date.now() + PICK_SEC * 1000; }
  function tally(t) {
    const out = {};
    for (const [pid, id] of Object.entries(H.votes?.[t] || {})) {
      if (!H.players[pid] || H.players[pid].team !== t) continue;
      (out[id] = out[id] || []).push(pid);
    }
    return out;
  }
  function finalizePick(t, force) {
    const T = H.teams[t];
    if (H.phase !== "picking" || T.secret) return;
    const votes = H.votes?.[t] || {};
    const voters = onlineMembers(t);
    // Süre dolmadan bitirmek için herkesin aynı karta oy vermesi gerekir (oylar bölünmüşse süre beklenir)
    const unanimous = voters.length > 0 && voters.every((pid) => votes[pid] && votes[pid] === votes[voters[0]]);
    if (!unanimous && !force) return;
    const counts = tally(t);
    let best = [], max = 0;
    for (const [id, pids] of Object.entries(counts)) {
      if (pids.length > max) { max = pids.length; best = [id]; }
      else if (pids.length === max) best.push(id);
    }
    let id, how;
    if (!best.length) { id = H.board[Math.floor(Math.random() * H.board.length)]; how = "kimse oy vermedi, rastgele seçildi"; }
    else if (best.length > 1) { id = best[Math.floor(Math.random() * best.length)]; how = `oylar eşitti (${max}'er oy), kurayla seçildi`; }
    else { id = best[0]; how = `${max} oyla`; }
    T.secret = id; T.pickedBy = null;
    hostSys(`🗳 Gizli kartınız: ${BY_ID[id].full}`, t);
    if (H.teams.A.secret && H.teams.B.secret) {
      H.phase = "playing";
      H.pickDeadline = null;
      hostSys(`▶ Oyun başladı! İlk soru ${TEAMS[H.first].name}'dan.`);
      beginTurn();
    }
  }
  function onPickExpire() {
    if (!H || H.phase !== "picking" || !H.pickDeadline || Date.now() < H.pickDeadline - 150) return;
    finalizePick("A", true);
    finalizePick("B", true);
    broadcast();
  }

  function broadcast() {
    clearTimeout(hostTimer);
    if (H.phase === "playing" && H.deadline) {
      hostTimer = setTimeout(onTurnExpire, Math.max(0, H.deadline - Date.now()) + 50);
    } else if (H.phase === "picking" && H.pickDeadline) {
      hostTimer = setTimeout(onPickExpire, Math.max(0, H.pickDeadline - Date.now()) + 50);
    } else if (H.phase === "leaders" && H.leaderDeadline) {
      hostTimer = setTimeout(onLeaderExpire, Math.max(0, H.leaderDeadline - Date.now()) + 50);
    }
    for (const [pid, c] of conns) if (c.open) c.send({ t: "view", view: viewFor(pid) });
    applyView(viewFor(PID));
    streamHostSoon();
  }

  // ---------- Maç (tur sayısı) ----------
  // Oda sahibinin seçtiği tur sayısı kadar oynanır; turların çoğunluğunu alan takım maçı kazanır.
  const matchRounds = () => (ROUND_OPTIONS.includes(H.settings?.rounds) ? H.settings.rounds : 5);
  function matchState() {
    const sc = H.score || { A: 0, B: 0 }, n = matchRounds();
    const need = Math.floor(n / 2) + 1;
    const done = !!H.matchDone;
    return { score: { A: sc.A, B: sc.B }, rounds: n, round: H.round, over: done, need,
      champion: done ? (sc.A === sc.B ? null : sc.A > sc.B ? "A" : "B") : null };
  }

  // 1) Maç başı: herkes takımını seçer (kartlar henüz yok)
  const LEAD_SEC = 15;
  function beginTeams() {
    const newMatch = H.round > 0;
    H.phase = "teams";
    for (const pid of H.order) { H.players[pid].team = null; H.players[pid].waiting = false; }
    H.score = { A: 0, B: 0 }; H.round = 0; H.matchDone = false;
    H.board = []; H.layout = { A: [], B: [] }; H.teams = { A: emptyTeam(), B: emptyTeam() };
    H.pending = null; H.lastAnswer = null; H.result = null; H.narrator = { A: null, B: null };
    stopTurnClock(); H.pickDeadline = null; H.leaderDeadline = null;
    // Takımlar yeniden kuruluyor: eski takım sohbetleri yeni takım arkadaşlarına gitmesin
    H.chat = H.chat.filter((e) => e.scope === "all");
    if (newMatch) hostSys("🏁 Yeni maç!");
    // Yayıncı modu (sohbet kartı bulur): herkes Pembe, sohbet Mavi takım
    if (H.streamVs && H.players[BOT]) {
      for (const pid of H.order) H.players[pid].team = pid === BOT ? "B" : "A";
      beginLeaders();
    }
  }
  // 2) Her tur başı: takımlar anlatıcısını seçer (gönüllü olan; süre bitince rastgele)
  function beginLeaders() {
    admitWaiting(); // takım seçmeyenler ve sonradan gelenler az kişili takıma
    if (!teamMembers("A").length || !teamMembers("B").length) {
      toast("İki takımda da en az bir oyuncu olmalı.");
      H.phase = "teams";
      return false;
    }
    H.round += 1;
    H.phase = "leaders";
    H.board = []; H.layout = { A: [], B: [] }; H.teams = { A: emptyTeam(), B: emptyTeam() };
    H.pending = null; H.lastAnswer = null; H.result = null;
    H.narrator = { A: null, B: null };
    stopTurnClock(); H.pickDeadline = null;
    H.leaderDeadline = Date.now() + LEAD_SEC * 1000;
    hostSys(`🔔 ${H.round}. tur`);
    // Tek kişilik takımın anlatıcısı kendisidir
    for (const t of ["A", "B"]) {
      const on = onlineMembers(t);
      if (teamMembers(t).length === 1 && on.length) H.narrator[t] = on[0];
    }
    if (H.narrator.A && H.narrator.B) dealCards();
    return true;
  }
  function setLeader(t, pid) {
    H.narrator[t] = pid;
    if (H.narrator.A && H.narrator.B) dealCards();
  }
  function onLeaderExpire() {
    if (!H || H.phase !== "leaders" || !H.leaderDeadline || Date.now() < H.leaderDeadline - 150) return;
    for (const t of ["A", "B"]) {
      if (H.narrator[t]) continue;
      const pool = onlineMembers(t).length ? onlineMembers(t) : teamMembers(t);
      const pid = pool[Math.floor(Math.random() * pool.length)];
      H.narrator[t] = pid;
    }
    dealCards();
    broadcast();
  }
  // 3) Kartlar dağıtılır, gizli kart oylaması başlar
  function dealCards() {
    H.leaderDeadline = null;
    H.board = pickBoard();
    // Aynı 24 kişi, her takımın tahtasında farklı sırada
    H.layout = { A: shuffle(H.board), B: shuffle(H.board) };
    H.first = H.round === 1 || !H.first ? (Math.random() < 0.5 ? "A" : "B") : otherTeam(H.first);
    H.turn = H.first;
    H.teams = { A: emptyTeam(), B: emptyTeam() };
    H.pending = null; H.lastAnswer = null; H.result = null;
    H.phase = "picking";
    H.votes = { A: {}, B: {} };
    stopTurnClock();
    startPickClock();
    if (H.streamVs && H.players[BOT]?.team === "B") {
      H.teams.B.secret = H.board[Math.floor(Math.random() * H.board.length)];
      H.first = "B"; H.turn = "B";
    }
    return true;
  }

  // Oda sahibi bir oyuncuyu odadan çıkarır; aynı kimlikle geri giremez
  function kickPlayer(target) {
    if (!hasPlayer(target) || target === H.hostPid) return;
    const c = conns.get(target);
    if (c) { try { c.send({ t: "kicked" }); } catch {} setTimeout(() => { try { c.close(); } catch {} }, 250); }
    H.banned = [...(H.banned || []), target];
    removePlayer(target, `🚫 ${H.players[target].name} oda sahibi tarafından odadan çıkarıldı.`);
  }
  // Oyuncuyu odadan tamamen çıkarır (listeden ve kişi sayısından düşer); oyun gerekiyorsa kendini toparlar
  function removePlayer(target, msg) {
    if (!hasPlayer(target) || target === H.hostPid) return;
    const p = H.players[target];
    conns.delete(target);
    const team = p.team;
    delete H.players[target];
    H.order = H.order.filter((x) => x !== target);
    for (const t of ["A", "B"]) if (H.votes?.[t]) delete H.votes[t][target];
    if (msg) hostSys(msg);
    if (!team || !["leaders", "picking", "playing"].includes(H.phase)) return;
    if (!teamMembers(team).length) {
      hostSys(`${TEAMS[team].name}'da kimse kalmadı; takımlar yeniden seçilecek.`);
      beginTeams();
      return;
    }
    if (H.narrator?.[team] === target) {
      H.narrator[team] = null;
      if (H.phase !== "leaders") assignNarrator(team, false), hostSys(`🎙 ${TEAMS[team].name}'ın yeni anlatıcısı: ${H.players[H.narrator[team]].name}`);
    }
    if (H.phase === "picking") finalizePick(team, false);
  }

  function hostHandle(pid, m) {
    if (!hasPlayer(pid) || !m || typeof m !== "object") return;
    const p = H.players[pid];
    if (!p.team) {
      // Takımı olmayan (izleyici / henüz takım seçmemiş) oyunu etkileyemez
      if (["vote", "toggle", "resetDown", "ask", "answer", "guess", "endDiscuss", "lead"].includes(m.t)) return;
      if (m.t === "chat") m = { ...m, scope: "all" };
    }
    const team = p.team, opp = otherTeam(team);
    switch (m.t) {
      case "setTeam": {
        // Sadece maç başındaki takım seçiminde; null = ortaya dön
        if (H.phase !== "teams") return;
        const t = m.team === "A" || m.team === "B" ? m.team : null;
        if (p.team === t) return;
        p.team = t; p.waiting = false;
        break;
      }
      case "start":
        if (pid !== H.hostPid || H.phase !== "lobby") return;
        if (H.order.filter((x) => x === H.hostPid || H.players[x].online).length < 2) { toast("Başlamak için en az 2 kişi gerekli."); return; }
        beginTeams();
        break;
      case "teamsDone":
        if (pid !== H.hostPid || H.phase !== "teams") return;
        // Takım seçmeyenler az kişili takıma yerleştirilir
        for (const x of H.order) if (!H.players[x].team) H.players[x].waiting = true;
        beginLeaders();
        break;
      case "lead":
        if (H.phase !== "leaders" || !p.team || H.narrator[p.team]) return;
        setLeader(p.team, pid);
        break;
      case "newRound":
        if (pid !== H.hostPid || H.phase !== "over") return;
        if (H.matchDone) beginTeams(); else beginLeaders();
        break;
      case "toLobby":
        if (pid !== H.hostPid || H.phase !== "over") return;
        H.phase = "lobby"; H.pending = null; H.result = null;
        stopTurnClock();
        admitWaiting();
        hostSys("Oda sahibi takımları düzenliyor…");
        break;
      case "setTimer": {
        if (pid !== H.hostPid || (H.phase !== "lobby" && H.phase !== "over")) return;
        const sec = Number(m.sec);
        if (m.kind === "discuss") {
          if (!DISCUSS_OPTIONS.includes(sec) || sec === discussSec()) return;
          H.settings = { ...(H.settings || {}), discussSec: sec };
          hostSys(`💬 Cevap sonrası süre: ${timerLabel(sec)}`);
        } else {
          if (!TIMER_OPTIONS.includes(sec) || sec === turnSec()) return;
          H.settings = { ...(H.settings || {}), turnSec: sec };
          hostSys(`⏱ Soru süresi: ${timerLabel(sec)}`);
        }
        break;
      }
      case "voice": {
        const on = !!m.on && H.settings?.voiceMode !== "off"; // kapalıysa kimse katılamaz
        p.voice = on;
        p.muted = on && !!m.muted;
        break;
      }
      case "setPublic": {
        if (pid !== H.hostPid || (H.phase !== "lobby" && H.phase !== "over")) return;
        const on = !!m.on;
        if (!!H.public === on) return;
        H.public = on;
        if (on) {
          H.settings = { ...(H.settings || {}), voiceMode: "off" };
          for (const x of H.order) { H.players[x].voice = false; H.players[x].muted = false; }
          if (H.cardSet && !H.cardSet.builtin) { H.cardSet = null; registerSet(null); for (const c of conns.values()) if (c.open) { try { c.send({ t: "cardset", set: null }); } catch {} } }
          hostSys("🌍 Oda herkese açıldı: sesli sohbet kapalı, sadece hazır setler.");
        } else {
          hostSys("🔒 Oda artık sadece kodu bilenlere açık.");
          unannounce();
        }
        setTimeout(announce, 300);
        break;
      }
      case "setVoiceMode": {
        if (pid !== H.hostPid || (H.phase !== "lobby" && H.phase !== "over")) return;
        const mode = ["team", "off"].includes(m.mode) ? m.mode : "all";
        if (H.public && mode !== "off") return;
        if ((H.settings?.voiceMode || "all") === mode) return;
        H.settings = { ...(H.settings || {}), voiceMode: mode };
        if (mode === "off") for (const x of H.order) { H.players[x].voice = false; H.players[x].muted = false; }
        hostSys(mode === "off" ? "🔇 Sesli sohbet kapatıldı." : `🎧 Sesli sohbet: ${mode === "team" ? "sadece takım arkadaşları birbirini duyar" : "herkes birbirini duyar"}`);
        break;
      }
      case "vote": {
        if (H.phase !== "picking" || !H.board.includes(m.id) || H.teams[team].secret) return;
        if (!H.votes) H.votes = { A: {}, B: {} };
        H.votes[team][pid] = m.id;
        finalizePick(team, false);
        break;
      }
      case "toggle": {
        if ((H.phase !== "playing" && H.phase !== "over") || !H.board.includes(m.id)) return;
        const d = H.teams[team].down;
        const i = d.indexOf(m.id);
        if (i >= 0) d.splice(i, 1); else d.push(m.id);
        break;
      }
      case "resetDown":
        if (H.phase !== "playing" && H.phase !== "over") return;
        H.teams[team].down = [];
        break;
      case "ask": {
        // Sesli soru: anlatıcı soruyu sesli sohbette söyler, yazı gerekmez
        const voice = !!m.voice && !clean(m.text, 200) && !H.public && H.settings?.voiceMode !== "off";
        const text = voice ? "🎙 Sesli soru" : H.public ? maskBad(clean(m.text, 200)) : clean(m.text, 200);
        if (!text || H.phase !== "playing" || H.turn !== team || H.pending || (H.stage || "ask") !== "ask" || !isNarrator(pid, team)) return;
        H.pending = { team, by: pid, name: p.name, text, voice };
        H.lastAnswer = null;
        startAnswerClock();
        hostChat({ from: pid, name: p.name, team, scope: "all", kind: "q", text: voice ? "🎙 Sorusunu sesli sordu" : text });
        break;
      }
      case "answer": {
        if (!H.pending || H.phase !== "playing" || team === H.pending.team) return;
        const yes = !!m.yes;
        hostChat({ from: pid, name: p.name, team, scope: "all", kind: yes ? "a-yes" : "a-no", text: yes ? "Evet ✅" : "Hayır ❌" });
        H.lastAnswer = { team: H.pending.team, q: H.pending.text, yes, name: p.name };
        H.pending = null;
        beginDiscuss();
        break;
      }
      case "endDiscuss": {
        if (H.phase !== "playing" || H.stage !== "discuss" || H.turn !== team || !isNarrator(pid, team)) return;
        passTurn("➡️ Sıra {to}'da.");
        break;
      }
      case "guess": {
        if (H.phase !== "playing" || H.turn !== team || H.pending || !H.board.includes(m.id) || !isNarrator(pid, team)) return;
        const correct = m.id === H.teams[opp].secret;
        H.phase = "over";
        stopTurnClock();
        H.result = {
          winner: correct ? team : opp, guessTeam: team, guessBy: p.name, guessId: m.id,
          secrets: { A: H.teams.A.secret, B: H.teams.B.secret },
          played: H.order.filter((x) => H.players[x].team), // bu turu oynayanlar
        };
        hostSys(`${p.name} (${TEAMS[team].name}) “${BY_ID[m.id].full}” dedi — ${correct ? "doğru!" : `yanlış! Doğrusu: ${BY_ID[H.teams[opp].secret]?.full || "?"}.`} Kazanan: ${TEAMS[H.result.winner].name}`);
        hostChat({ from: null, kind: "sys", scope: "all", reveal: { A: H.teams.A.secret, B: H.teams.B.secret, guess: correct ? null : m.id, guessTeam: team },
          text: `🃏 Gizli kartlar: ${TEAMS.A.name} ${BY_ID[H.teams.A.secret]?.full || "?"} · ${TEAMS.B.name} ${BY_ID[H.teams.B.secret]?.full || "?"}` });
        if (!H.score) H.score = { A: 0, B: 0 };
        H.score[H.result.winner] += 1;
        // Tur bitti: anlatıcılar takımlarına döner, yeni turda yeniden seçilir
        H.narrator = { A: null, B: null };
        {
          const need = Math.floor(matchRounds() / 2) + 1;
          H.matchDone = H.score.A >= need || H.score.B >= need || H.round >= matchRounds();
          const ms = matchState();
          hostSys(ms.over
            ? (ms.champion ? `🏆 Maç bitti! ${TEAMS[ms.champion].name} ${ms.score[ms.champion]}–${ms.score[otherTeam(ms.champion)]} kazandı!` : `🏁 Maç berabere bitti (${ms.score.A}–${ms.score.B}).`)
            : `Skor: ${TEAMS.A.name} ${ms.score.A} – ${ms.score.B} ${TEAMS.B.name} (${ms.round}/${ms.rounds}. tur)`);
        }
        admitWaiting();
        break;
      }
      case "chat": {
        const text = H.public ? maskBad(clean(m.text, 200)) : clean(m.text, 200);
        if (!text) return;
        hostChat({ from: pid, name: p.name, team, scope: m.scope === "team" ? team : "all", kind: "chat", text });
        break;
      }
      case "kick":
        if (pid !== H.hostPid) return;
        kickPlayer(clean(m.target, 40));
        break;
      case "leave": {
        if (pid === H.hostPid) return;
        const c = conns.get(pid);
        removePlayer(pid, `👋 ${p.name} odadan ayrıldı.`);
        if (c) setTimeout(() => { try { c.close(); } catch {} }, 200);
        break;
      }
      default:
        return;
    }
    broadcast();
  }

  function startHost(code, resuming = false) {
    destroyPeer();
    C.code = code; C.isHost = true;
    if (!resuming || !H || H.code !== code) {
      H = freshHost(code);
      H.settings = { ...H.settings, ...(C.roomSettings || {}) };
      // Varsayılan kart seti: Klasik
      const dflt = (window.KIMMIS_SETS?.list || []).find((x) => x.id === "klasik");
      if (dflt) { H.cardSet = { builtin: dflt.id, id: "b_" + dflt.id, rev: 1, name: dflt.name, count: dflt.count }; registerSet(H.cardSet); }
      if (H.settings.public) { H.public = true; H.settings.voiceMode = "off"; }
      delete H.settings.public;
      addPlayer(PID, C.name, C.avatar);
    } else {
      for (const pid of H.order) if (pid !== PID) H.players[pid].online = false;
    }
    peer = new Peer(PEER_PREFIX + code, PEER_OPTS);
    peer.on("open", () => { idRetries = 0; if (H.players[PID]) H.players[PID].peerId = peer.id; broadcast(); saveSession(); setTimeout(announce, 500); });
    peer.on("call", onIncomingCall);
    peer.on("connection", (c) => {
      const refuse = (msg) => { try { c.send(msg); } catch {} setTimeout(() => { try { c.close(); } catch {} }, 300); };
      c.on("data", (m) => {
        try {
          if (!m || typeof m !== "object" || !msgAllowed(c)) return;
          if (m.t === "hello") {
            // 1. adım: oyuncu kimliğini bildirir. Her bağlantıda bir kez.
            if (c._hello) return;
            c._hello = true;
            const pid = String(m.pid || ""), gn = String(m.gn || "");
            if (!ID_RE.test(pid) || !HEX32_RE.test(gn) || pid === H.hostPid) { refuse({ t: "denied" }); return; }
            if ((H.banned || []).includes(pid)) { refuse({ t: "kicked" }); return; }
            const known = hasPlayer(pid) ? H.players[pid] : null;
            if (!known && H.order.length >= roomLimit()) { refuse({ t: "full", limit: roomLimit() }); return; }
            const hn = randHex(16);
            c._pending = { pid, gn, hn, known: !!(known && known.key), name: clean(m.name, 16) || "Oyuncu", avatar: m.avatar, peerId: clean(m.peerId, 80) || null,
              bs: Array.isArray(m.bs) ? m.bs.slice(0, 50).map((x) => clean(x, 20)) : null };
            // Kayıtlı oyuncuya önce oda sahibi kendini kanıtlar; yeni oyuncudan anahtarını ister
            c.send(c._pending.known ? { t: "auth", hn, hp: hmac(known.key, `h|${gn}|${hn}`) } : { t: "auth", hn, new: true });
          } else if (m.t === "join") {
            // 2. adım: oyuncu kimliğin sahibi olduğunu kanıtlar (yeni oyuncu anahtarını bir kez verir)
            const q = c._pending;
            if (!q || c._pid) return;
            c._pending = null;
            const known = hasPlayer(q.pid) ? H.players[q.pid] : null;
            if (known && known.key) {
              if (!q.known || !sameHex(m.gp, hmac(known.key, `g|${q.gn}|${q.hn}`))) { refuse({ t: "denied" }); return; }
              addPlayer(q.pid, q.name, q.avatar);
            } else {
              const key = String(m.key || "");
              if (!HEX32_RE.test(key)) { refuse({ t: "denied" }); return; }
              if (!addPlayer(q.pid, q.name, q.avatar)) { refuse({ t: "full", limit: roomLimit() }); return; }
              H.players[q.pid].key = key;
            }
            const pid = q.pid;
            // Sesli sohbet için oyuncunun bağlantı kimliği; yeniden bağlanınca sesliye tekrar katılması gerekir
            H.players[pid].peerId = q.peerId;
            H.players[pid].voice = false; H.players[pid].muted = false;
            const old = conns.get(pid);
            if (old && old !== c) { try { old.close(); } catch {} }
            c._pid = pid;
            c._bs = q.bs || LEGACY_SETS; // eski sürümler listeyi göndermez
            conns.set(pid, c);
            const t = H.players[pid].team;
            if (H.cardSet) sendCardSet(c);
            c.send({ t: "chatHist", entries: H.chat.filter((e) => e.scope === "all" || e.scope === t) });
            broadcast();
          } else if (c._pid && conns.get(c._pid) === c) {
            hostHandle(c._pid, m);
          }
        } catch (e) { console.error(e); }
      });
      c.on("close", () => {
        if (c._pid && conns.get(c._pid) === c) {
          conns.delete(c._pid);
          const gone = H.players[c._pid];
          if (gone) {
            gone.online = false;
            gone.offlineSince = Date.now();
            if (H.phase === "picking") finalizePick(gone.team, false);
            if (H.phase === "playing" && H.turn === gone.team && H.narrator?.[gone.team] === c._pid && !H.pending) assignNarrator(gone.team);
          }
          broadcast();
        }
      });
      c.on("error", (e) => console.warn("conn error", e));
    });
    peer.on("disconnected", () => { try { peer.reconnect(); } catch {} });
    peer.on("error", (err) => {
      console.warn("peer error", err.type, err);
      if (err.type === "unavailable-id") {
        if (resuming && idRetries++ < 8) setTimeout(() => startHost(code, true), 2500);
        else if (!resuming) { H = null; startHost(genCode()); }
        else { toast("Oda yeniden açılamadı."); leaveLocal(); }
      } else if (["network", "server-error", "socket-error"].includes(err.type)) {
        toast("Sunucuya bağlanılamadı, tekrar deneniyor…");
      } else if (err.type === "browser-incompatible") {
        setLobbyMsg("Tarayıcın WebRTC desteklemiyor. Chrome, Safari veya Firefox dene.");
      }
    });
    broadcast();
    saveSession();
  }

  // =====================================================================
  //  MİSAFİR: host'a bağlanır, gelen görünümü çizer
  // =====================================================================
  function startGuest(code, resuming = false) {
    destroyPeer();
    if (!resuming) statDone = false;
    C.code = code; C.isHost = false;
    peer = new Peer(PEER_OPTS);
    peer.on("open", connectToHost);
    peer.on("call", onIncomingCall);
    peer.on("disconnected", () => { try { peer.reconnect(); } catch {} });
    peer.on("error", (err) => {
      console.warn("peer error", err.type, err);
      if (err.type === "peer-unavailable") {
        if (!everConnected && !resuming) { setLobbyMsg("Bu kodla bir oda bulunamadı. Kodu kontrol et."); leaveLocal(true); }
        else scheduleReconnect();
      } else if (["network", "server-error", "socket-error"].includes(err.type)) {
        scheduleReconnect();
      }
    });
    saveSession();
    render();
  }
  function connectToHost() {
    if (!peer || peer.destroyed || !C.code || C.isHost) return;
    if (peer.disconnected) { try { peer.reconnect(); } catch {} }
    const c = peer.connect(PEER_PREFIX + C.code, { reliable: true });
    const failT = statDone ? null : setTimeout(() => { if (!c.open && C.code && !C.isHost) connStat("fail"); }, 20000);
    c.on("open", () => {
      clearTimeout(failT);
      if (!statDone) {
        // Aktarma (TURN) üzerinden mi bağlandı?
        setTimeout(async () => {
          let relay = false;
          try {
            const st = await c.peerConnection.getStats();
            let local = null;
            st.forEach((r) => { if (r.type === "transport" && r.selectedCandidatePairId) local = st.get(r.selectedCandidatePairId)?.localCandidateId; });
            if (!local) st.forEach((r) => { if (r.type === "candidate-pair" && r.nominated && r.state === "succeeded") local = r.localCandidateId; });
            relay = st.get(local)?.candidateType === "relay";
          } catch {}
          connStat(relay ? "relay" : "ok");
        }, 1500);
      }
      hostConn = c;
      everConnected = true;
      clearTimeout(reconnectTimer);
      c._gn = randHex(16);
      c.send({ t: "hello", pid: PID, name: C.name, peerId: peer.id, avatar: C.avatar, gn: c._gn, bs: (window.KIMMIS_SETS?.list || []).map((x) => x.id) });
      if (V.on) voiceStopLocal(); // yeniden bağlanınca sesliye tekrar katılınır
      render();
    });
    c.on("data", (m) => { try { onHostMsg(m, c); } catch (e) { console.error(e); } });
    c.on("close", () => {
      if (hostConn !== c) return;
      hostConn = null;
      render();
      if (C.code) { toast("Bağlantı koptu. Yeniden bağlanılıyor…"); scheduleReconnect(); }
    });
    c.on("error", (e) => console.warn("conn error", e));
  }
  function scheduleReconnect() {
    if (C.isHost || !C.code) return;
    clearTimeout(reconnectTimer);
    reconnectTimer = setTimeout(connectToHost, 3000);
  }
  // Oda sahibi kendini kanıtlayamadı: başkası onun yerine geçmeye çalışıyor olabilir
  function hostNotVerified() {
    setJoined(C.code, false);
    leaveLocal(true);
    setLobbyMsg("⚠️ Oda sahibi doğrulanamadı; güvenliğin için bağlantı kesildi. Oda sahibinden yeni kod iste.");
    sfx("error");
  }
  function onHostMsg(m, c) {
    if (!m || typeof m !== "object" || c !== hostConn) return;
    // Oda sahibi doğrulanana kadar oyun mesajları kabul edilmez
    if (!c._authed && !["auth", "full", "kicked", "denied"].includes(m.t)) return;
    switch (m.t) {
      case "auth": {
        if (c._authed || !HEX32_RE.test(String(m.hn || ""))) return;
        if (m.new) {
          // Bu odaya daha önce katıldıysak oda sahibi bizi tanımalı; tanımıyorsa gerçek oda sahibi değildir
          if (hasJoined(C.code)) { hostNotVerified(); return; }
          c.send({ t: "join", key: KEY });
        } else {
          if (!sameHex(m.hp, hmac(KEY, `h|${c._gn}|${m.hn}`))) { hostNotVerified(); return; }
          c.send({ t: "join", gp: hmac(KEY, `g|${c._gn}|${m.hn}`) });
        }
        c._authed = true;
        setJoined(C.code, true);
        break;
      }
      case "denied": setLobbyMsg("Bu odaya bağlanılamadı (oyuncu kimliği doğrulanamadı)."); sfx("error"); leaveLocal(true); break;
      case "cardset": registerSet(m.set); C.view && (C.view = { ...C.view }); render(); break;
      case "view":
        if (m.view && typeof m.view === "object") {
          // Odaya girildi: "bağlanılıyor" yazısı kalmasın
          if ($("#lobbyMsg").dataset.connecting) setLobbyMsg("");
          applyView(m.view);
        }
        break;
      case "chat": if (m.entry && typeof m.entry === "object") receiveChat(m.entry); break;
      case "chatHist": C.chat = Array.isArray(m.entries) ? m.entries.slice(-400) : []; lastChatLen = -1; render(); break;
      case "full": setLobbyMsg(`Oda dolu (en fazla ${m.limit || MAX_PLAYERS} kişi).`); sfx("error"); leaveLocal(true); break;
      case "closed": toast("Oda sahibi odayı kapattı."); leaveLocal(); break;
      case "kicked": leaveLocal(true); setLobbyMsg("🚫 Oda sahibi seni bu odadan çıkardı."); toast("🚫 Oda sahibi seni bu odadan çıkardı."); sfx("error"); break;
    }
  }

  function destroyPeer() {
    clearTimeout(reconnectTimer);
    // Önce referansları bırak: kapanış olayları "bağlantı koptu" sanıp yeniden bağlanmaya çalışmasın
    const hc = hostConn, cs = [...conns.values()], pr = peer;
    hostConn = null; peer = null; conns.clear();
    try { hc && hc.close(); } catch {}
    for (const c of cs) { try { c.close(); } catch {} }
    try { pr && pr.destroy(); } catch {}
  }

  // Bir eylemi host'a ilet (host kendisi ise doğrudan işler)
  function intent(m) {
    if (C.isHost) { if (H) hostHandle(PID, m); return true; }
    if (hostConn && hostConn.open) { hostConn.send(m); return true; }
    toast("Bağlantı yok, tekrar deneniyor…");
    return false;
  }

  // ---------- Gelen görünüm / sohbet ----------
  let dealing = false, dealTimer = null;
  function applyView(nv) {
    const prev = C.view;
    if (!C.isHost && !nv.cardSet && activeSet) registerSet(null);
    // Kartlar ilk geldiğinde dağıtım animasyonu
    if (nv.phase === "picking" && nv.board.length && (!prev || prev.phase === "leaders" || prev.round !== nv.round)) {
      dealing = true; clearTimeout(dealTimer);
      dealTimer = setTimeout(() => { dealing = false; renderBoard(); }, 2200);
      sfx("deal");
    }
    C.view = nv;
    C.deadline = nv.timer && nv.timer.left != null ? Date.now() + nv.timer.left : null;
    C.leadDeadline = nv.leaderLeft != null ? Date.now() + nv.leaderLeft : null;
    if (!prev || prev.round !== nv.round) {
      if (nv.phase === "picking") { guessing = false; $("#modal").hidden = true; activeTab = "board"; buzz([40, 40, 40]); }
    }
    if (prev && prev.phase !== "over" && nv.phase === "over") { guessing = false; showResult(); buzz(nv.result?.winner === nv.myTeam ? [80, 60, 80, 60, 200] : 300); sfx(nv.result?.winner === nv.myTeam ? "win" : "lose"); }
    if (nv.pending && nv.pending.team !== nv.myTeam && (!prev || !prev.pending)) { buzz([60, 40, 60]); sfx("question"); }
    if (prev && !nv.pending && prev.pending && nv.lastAnswer && nv.lastAnswer.team === nv.myTeam) sfx(nv.lastAnswer.yes ? "yes" : "no");
    if (nv.phase === "playing" && nv.turn === nv.myTeam && (nv.stage || "ask") === "ask" && !nv.pending &&
      (!prev || prev.turn !== nv.turn || prev.phase !== "playing")) sfx("turn");
    if (nv.phase === "picking" && (!prev || prev.round !== nv.round)) sfx("go");
    if (prev && prev.phase === "over" && nv.phase !== "over") $("#modal").hidden = true;
    if (!myTurn() || nv.pending) guessing = false;
    saveSession();
    // Oda sahibi sesli sohbeti kapattıysa bağlantıyı kes
    if (nv.voiceMode === "off" && V.on) { voiceStopLocal(); toast("🔇 Oda sahibi sesli sohbeti kapattı."); }
    syncVoice();
    render();
    streamOnView(prev, nv);
    // Biri odaya geldi: ses + (başka sekmedeyse) yanıp sönen başlık
    if (prev && Array.isArray(prev.players) && Array.isArray(nv.players)) {
      const had = new Set(prev.players.map((p) => p.pid));
      const fresh = nv.players.filter((p) => !had.has(p.pid) && p.pid !== PID && p.pid !== BOT);
      if (fresh.length) notifyArrival(fresh[0].name);
    }
  }
  function receiveChat(e) {
    C.chat.push(e);
    if (C.chat.length > 400) C.chat = C.chat.slice(-400);
    if (e.from && e.from !== PID && activeTab !== "chat" && isMobile()) unread++;
    render();
  }

  // ---------- Oyuncu eylemleri ----------
  function readName() {
    const n = clean($("#nameInput").value, 16);
    if (!n) { setLobbyMsg("Önce adını yaz 🙂"); sfx("error"); $("#nameInput").focus(); return null; }
    try { localStorage.setItem("kimmis-name", n); } catch {}
    return n;
  }
  function createRoom() {
    const name = readName(); if (!name) return;
    setLobbyMsg("");
    sfx("go");
    C = { code: null, isHost: true, name, avatar: PROFILE.avatar, view: null, chat: [], scope: "all",
      roomSettings: { rounds: PROFILE.rounds, maxPlayers: PROFILE.players, public: !!$("#publicChk")?.checked } };
    H = null; everConnected = false;
    startHost(genCode()); // kod oda oluşturulunca belirlenir ve oda ekranında görünür
  }
  function joinRoom() {
    const name = readName(); if (!name) return;
    const code = $("#codeInput").value.trim().toUpperCase();
    if (code.length !== 5) { setLobbyMsg("Oda kodu 5 karakter olmalı."); sfx("error"); return; }
    setLobbyMsg("Odaya bağlanılıyor…"); $("#lobbyMsg").dataset.connecting = "1";
    sfx("go");
    C = { code: null, isHost: false, name, avatar: PROFILE.avatar, view: null, chat: [], scope: "all" };
    H = null; everConnected = false;
    startGuest(code);
  }
  async function confirmLeave(alwaysAsk = false) {
    const ph = v()?.phase;
    const text = C.isHost ? "Odayı kapatırsan herkesin oyunu biter." : "Takımın sensiz devam eder.";
    if ((alwaysAsk || ["playing", "picking", "teams", "leaders"].includes(ph) || C.isHost) &&
      !(await dialog({ title: C.isHost ? "Oda kapatılsın mı?" : "Odadan çıkılsın mı?", text, ok: "Çık", danger: true }))) return;
    leaveRoom();
  }
  function leaveRoom() {
    if (C.isHost && H?.public) unannounce();
    if (C.isHost) { for (const c of conns.values()) { try { c.send({ t: "closed" }); } catch {} } }
    else if (hostConn && hostConn.open) { try { hostConn.send({ t: "leave" }); } catch {} }
    setTimeout(() => leaveLocal(), 200);
  }
  function leaveLocal(keepMsg = false) {
    if (C.code) setJoined(C.code, false); // odadan çıktık: bir dahaki girişte yeni oyuncu gibi katılınır
    voiceStopLocal();
    destroyPeer();
    C = { code: null, isHost: false, name: C.name, avatar: PROFILE.avatar, view: null, chat: [], scope: "all" };
    H = null; guessing = false; unread = 0;
    $("#modal").hidden = true;
    saveSession();
    if (backGuard) { backGuard = false; history.back(); } // geri tuşu korumasını geçmişten çıkar
    else history.replaceState(null, "", location.pathname);
    if (!keepMsg) setLobbyMsg("");
    render();
  }

  function sendChat(e) {
    e.preventDefault();
    const inp = $("#chatInput");
    const text = inp.value.trim();
    if (!text) return;
    // Sıra takımındayken herkese giden "?" ile biten mesaj soru sayılır
    if (C.scope === "all" && canSpeak() && v().stage !== "discuss" && !v().pending && /[?？]\s*$/.test(text)) {
      ask(inp);
      toast("Soru olarak gönderildi. Cevaptan sonra sıra rakip takıma geçer.");
      return;
    }
    if (intent({ t: "chat", text, scope: C.scope })) inp.value = "";
  }
  function ask(inp = $("#chatInput")) {
    const text = inp.value.trim();
    if (!myTurn()) { toast(v()?.phase === "playing" ? "Sıra takımında değil." : "Oyun şu an aktif değil."); return; }
    if (!v().iAmNarrator) { toast("Bu sırada soruyu anlatıcı soruyor. Takımına 🔒 sohbetten öner!"); return; }
    if (v().stage === "discuss") { toast("Şu an cevabı değerlendirme zamanı. Yeni soru bir sonraki sıranızda."); return; }
    if (v().pending) { toast("Önce sorunun cevaplanmasını bekle."); return; }
    if (!text) { toast("Önce sorunu yaz. Örn: “Kız mı?”"); inp.focus(); return; }
    if (intent({ t: "ask", text })) inp.value = "";
  }
  function voiceAsk() {
    if (!myTurn() || !v().iAmNarrator || v().stage === "discuss" || v().pending) return ask({ value: "" });
    intent({ t: "ask", voice: true });
  }
  // 🎲 Soru önerisi: kişi setlerinde (TR Pop, K-pop, kendi setler) rastgele eğlenceli bir soru yazar
  const diceOk = () => !!window.KIMMIS_QUESTIONS && !(activeSet && ["kediler", "bayraklar"].includes(activeSet.builtin));
  let qBag = [];
  function suggestQuestion() {
    const list = window.KIMMIS_QUESTIONS[window.KIMMIS_LANG === "en" ? "en" : "tr"];
    const inp = $("#askInput");
    if (!list || !inp) return;
    if (!qBag.length) qBag = list.map((_, i) => i).sort(() => Math.random() - 0.5);
    inp.value = list[qBag.pop()];
    inp.dispatchEvent(new Event("input", { bubbles: true }));
    sfx("click");
  }
  // Söyle, yazsın: tarayıcının konuşma tanıma özelliğiyle soruyu yazıya çevirip gönderir
  const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
  let rec = null;
  function dictate() {
    if (!SR) return;
    if (rec) { rec.stop(); return; }
    const inp = $("#askInput");
    rec = new SR();
    rec.lang = window.KIMMIS_LANG === "en" ? "en-US" : "tr-TR"; rec.interimResults = true; rec.maxAlternatives = 1;
    let final = "";
    rec.onresult = (e) => {
      let t = "";
      for (const r of e.results) { t += r[0].transcript; if (r.isFinal) final = t; }
      if (inp) inp.value = t;
    };
    rec.onerror = (e) => { if (e.error === "not-allowed") toast("Mikrofon izni verilmedi."); else if (e.error !== "aborted" && e.error !== "no-speech") toast("Ses anlaşılamadı, tekrar dene."); };
    rec.onend = () => {
      rec = null; document.querySelectorAll("[data-act=dictate]").forEach((b) => b.classList.remove("rec"));
      const q = (final || (inp && inp.value) || "").trim();
      if (inp && q) { inp.value = /[?？]$/.test(q) ? q : q + "?"; ask(inp); }
    };
    document.querySelectorAll("[data-act=dictate]").forEach((b) => b.classList.add("rec"));
    try { rec.start(); toast("🎤 Dinliyorum… sorunu söyle."); } catch { rec = null; }
  }
  function answer(yes) {
    const p = v()?.pending;
    if (!p || p.team === v().myTeam) return;
    intent({ t: "answer", yes });
  }
  function toggleGuess() {
    if (!myTurn()) { toast("Tahmin için sıranın takımına gelmesini bekle."); return; }
    if (!v().iAmNarrator) { toast("Tahmini anlatıcı yapar."); return; }
    if (v().pending) { toast("Önce sorunun cevaplanmasını bekle."); return; }
    guessing = !guessing;
    if (guessing) toast("Tahmin ettiğin kişinin kartına dokun.");
    render();
  }
  async function cardClick(id) {
    const vw = v();
    if (dialogOpen || !vw) return;
    if (vw.phase === "picking") {
      if (vw.mySecret) { toast("Takımınızın kartı seçildi, rakip takım bekleniyor."); return; }
      if (vw.myVote === id) { toast("Oyun zaten bu kartta."); return; }
      // Tek kişilik takımda oy = seçim, o yüzden onay iste; takımda oy değiştirilebilir
      if (vw.pickVoters.total <= 1) {
        const ok = await dialog({
          title: "Gizli kartın bu olsun mu?",
          text: `${BY_ID[id].full} — rakip takım bu kişiyi bulmaya çalışacak.`,
          card: id, ok: "✅ Evet, seç",
        });
        if (!ok || v().phase !== "picking" || v().mySecret) return;
      } else {
        toast(`🗳 Oyun: ${BY_ID[id].full} (süre bitene kadar değiştirebilirsin)`);
      }
      intent({ t: "vote", id });
      return;
    }
    if (vw.phase !== "playing" && vw.phase !== "over") return;
    if (guessing) {
      if (!myTurn() || vw.pending) { guessing = false; render(); return; }
      const ok = await dialog({
        title: "Tahmininiz bu mu?",
        text: `Rakip takımın kartı ${BY_ID[id].full} mı? Yanlışsa takımınız kaybeder!`,
        card: id, ok: "🎯 Tahmin et", danger: true,
      });
      if (!ok || !guessing || !myTurn() || v().pending) return;
      if (intent({ t: "guess", id })) { guessing = false; toast("Tahmin gönderildi…"); render(); }
      return;
    }
    // Ortak tahta: hemen göster, host onaylayınca kesinleşir
    const d = vw.myDown;
    const i = d.indexOf(id);
    if (i >= 0) d.splice(i, 1); else d.push(id);
    renderBoard();
    buzz(15); intent({ t: "toggle", id });
  }

  // ---------- Çizim ----------
  // ---------- Geri tuşu ----------
  // Odadayken geçmişe bir "koruma" kaydı eklenir. Geri tuşu siteden çıkmak yerine
  // önce açık pencereyi kapatır, sohbetten tahtaya döner, en son odadan çıkmayı sorar.
  let backGuard = false;
  function ensureBackGuard() {
    if (C.code && !backGuard) {
      history.pushState({ kimmisGuard: true }, "", location.href);
      backGuard = true;
    }
  }
  window.addEventListener("popstate", () => {
    if (!backGuard) return;
    backGuard = false;
    if (!C.code) return;
    ensureBackGuard(); // hâlâ odadayız: korumayı hemen geri koy
    if (dialogOpen && dialogCancel) dialogCancel();
    else if (!$("#secretModal").hidden) $("#secretModal").hidden = true;
    else if (!$("#modal").hidden) $("#modal").hidden = true;
    else if (activeTab === "chat" && isMobile() && !$("#game").hidden) { activeTab = "board"; render(); }
    else confirmLeave(true);
  });

  function render() {
    ensureBackGuard();
    const vw = v();
    const ph = vw ? vw.phase : "lobby";
    const onStage = ph === "teams" || ph === "leaders";
    const inGame = !!vw && ph !== "lobby" && !onStage;
    $("#lobby").hidden = inGame || onStage;
    $("#stage").hidden = !onStage;
    $("#game").hidden = !inGame;
    renderVoice();
    if (onStage) renderStage(); else if (inGame) renderGame(); else renderLobby();
  }

  function renderLobby() {
    const vw = v();
    const inRoom = !!C.code && !!vw;
    $("#lobbyMain").hidden = inRoom;
    $("#lobbyWaiting").hidden = !inRoom;
    if (!inRoom) return;
    $("#roomCodeBig").textContent = C.isHost && !(peer && peer.open) ? "·····" : C.code;
    $("#roomPeople").innerHTML = vw.players.map((p) =>
      `<li class="${p.online ? "" : "off"} ${V.speaking.has(p.pid) ? "speaking" : ""} ${isBlocked(p.pid) ? "blocked" : ""}"${playerAttr(p)}>${p.pid === vw.hostPid ? "👑 " : ""}${avHTML(p)}${esc(p.name)}${p.pid === PID ? " <i>(sen)</i>" : ""}${isBlocked(p.pid) ? " 🔇" : ""} ${voiceIcon(p)}${kickBtn(p)}</li>`).join("");
    const ready = vw.players.filter((p) => p.online).length >= 2;
    const sec = vw.timer ? vw.timer.sec : 90;
    const dsec = vw.timer && vw.timer.dsec != null ? vw.timer.dsec : 120;
    document.querySelectorAll("#voiceSeg button").forEach((b) => {
      b.classList.toggle("on", b.dataset.mode === (vw.voiceMode || "all"));
      b.disabled = !C.isHost;
    });
    for (const [sel, val] of [["#timerSeg", sec], ["#discussSeg", dsec]]) {
      document.querySelectorAll(`${sel} button`).forEach((b) => {
        b.classList.toggle("on", Number(b.dataset.sec) === val);
        b.disabled = !C.isHost;
      });
    }
    renderSetRow(vw);
    {
      const lab = (v2) => (v2 ? `${String(v2 / 60).replace(".", ",")} dk` : "∞");
      $("#advSum").textContent = `⏱ ${tt(lab(sec))} · 💬 ${tt(lab(dsec))}`;
    }
    document.querySelectorAll("#publicSeg button").forEach((b) => { b.classList.toggle("on", (b.dataset.pub === "1") === !!vw.public); b.disabled = !C.isHost || !["lobby", "over"].includes(vw.phase); });
    $("#publicHint").hidden = !vw.public;
    if (vw.public) document.querySelectorAll("#voiceSeg button").forEach((b) => (b.disabled = true));
    $("#startBtn").hidden = !C.isHost;
    $("#startBtn").disabled = !ready;
    const lim = Math.floor(Number(vw.limit)) || MAX_PLAYERS, rounds = Math.floor(Number(vw.match?.rounds)) || 0;
    $("#roomHint").innerHTML = `<b>${vw.players.length}/${lim} oyuncu</b>${rounds > 1 ? ` · ${rounds} turluk maç` : ""}<br>` + (C.isHost
      ? (ready ? "Herkes geldiyse başlat; takımlar bir sonraki adımda seçilecek." : "Oyuncular bekleniyor<span>.</span><span>.</span><span>.</span> (en az 2 kişi)")
      : "Oda sahibinin oyunu başlatması bekleniyor<span>.</span><span>.</span><span>.</span>");
    $("#cancelBtn").textContent = C.isHost ? "Odayı kapat" : "Odadan çık";
  }

  // Oda sahibine, kendisi dışındakileri odadan çıkarma butonu
  const kickBtn = (p) => (C.isHost && p.pid !== PID
    ? `<button type="button" class="kick" data-kick="${esc(p.pid)}" title="${esc(p.name)} odadan çıkar" aria-label="${esc(p.name)} odadan çıkar">✕</button>` : "");
  document.addEventListener("click", async (e) => {
    const k = e.target.closest("[data-kick]");
    if (!k || !C.isHost) return;
    e.stopPropagation(); e.preventDefault();
    const target = k.dataset.kick, who = v()?.players.find((p) => p.pid === target);
    if (!who) return;
    const ok = await dialog({ title: `${who.name} odadan çıkarılsın mı?`, text: "Bu kişi odadan atılır ve aynı cihazdan bu odaya geri giremez.", ok: "🚫 Odadan çıkar", danger: true });
    if (ok) intent({ t: "kick", target });
  }, true);
  // Klavye: isim etiketinde Enter/Boşluk da çıkarma penceresini açar
  document.addEventListener("keydown", (e) => {
    if ((e.key === "Enter" || e.key === " ") && e.target.matches?.("[data-player][role=button]")) { e.preventDefault(); e.target.click(); }
  });

  // ---------- Şikâyet et / Engelle (her oyuncu, başka bir oyuncu için) ----------
  const BLOCK_KEY = "kimmis-blocked";
  let blocked = new Set();
  try { blocked = new Set(JSON.parse(localStorage.getItem(BLOCK_KEY) || "[]")); } catch {}
  const isBlocked = (pid) => !!pid && blocked.has(pid);
  function setBlocked(pid, on) {
    if (on) blocked.add(pid); else blocked.delete(pid);
    try { localStorage.setItem(BLOCK_KEY, JSON.stringify([...blocked].slice(-200))); } catch {}
    const e = V.calls.get(pid); if (e && e.audio) e.audio.muted = on;
    lastChatLen = -1; render();
  }
  const playerAttr = (p) => (p.pid === PID ? "" : ` data-player="${esc(p.pid)}" role="button" tabindex="0" title="${esc(p.name)}: şikâyet et / engelle"`);
  const REPORT_TO = "info@birileriuretiyor.com";
  function reportPlayer(pid, name) {
    const msgs = (C.chat || []).filter((c) => c.from === pid).slice(-10).map((c) => `- ${c.text}`).join("\n") || "- (sohbet mesajı yok)";
    const set = v()?.cardSet;
    const body = `Şikâyet edilen oyuncu: ${name}\nOda kodu: ${C.code || "-"}\nKart seti: ${set ? set.name : "TR Pop"}\nZaman: ${new Date().toLocaleString("tr-TR")}\n\nSon mesajları:\n${msgs}\n\nŞikâyet sebebi (lütfen yaz):\n`;
    const url = `mailto:${REPORT_TO}?subject=${encodeURIComponent("Kimmiş? şikâyet: " + name)}&body=${encodeURIComponent(body)}`;
    location.href = url;
    toast(`📮 Şikâyetin ${REPORT_TO} adresine e-postayla gönderilecek.`, 4200);
  }
  let menuPid = null;
  function openPlayerMenu(pid) {
    const who = v()?.players.find((p) => p.pid === pid);
    if (!who || pid === PID) return;
    menuPid = pid;
    $("#pmName").textContent = who.name;
    $("#pmBlock").textContent = isBlocked(pid) ? "🔊 Engeli kaldır" : "🔇 Engelle";
    $("#pmKick").hidden = !C.isHost;
    $("#playerModal").hidden = false;
  }
  $("#playerModal").addEventListener("click", async (e) => {
    const b = e.target.closest("[data-pm]");
    if (!b && e.target !== $("#playerModal")) return;
    const pid = menuPid, who = v()?.players.find((p) => p.pid === pid) || { name: "Oyuncu" };
    $("#playerModal").hidden = true;
    if (!b || !pid) return;
    if (b.dataset.pm === "report") reportPlayer(pid, who.name);
    else if (b.dataset.pm === "block") {
      const on = !isBlocked(pid);
      setBlocked(pid, on);
      toast(on ? `🔇 ${who.name} engellendi: mesajlarını görmeyecek, sesini duymayacaksın.` : `🔊 ${who.name} engeli kaldırıldı.`);
    } else if (b.dataset.pm === "kick" && C.isHost) {
      const ok = await dialog({ title: `${who.name} odadan çıkarılsın mı?`, text: "Bu kişi odadan atılır ve aynı cihazdan bu odaya geri giremez.", ok: "🚫 Odadan çıkar", danger: true });
      if (ok) intent({ t: "kick", target: pid });
    }
  });
  document.addEventListener("click", (e) => {
    const el = e.target.closest("[data-player]");
    if (!el || e.target.closest("[data-kick]")) return;
    openPlayerMenu(el.dataset.player);
  });

  // Kişi satırı (avatar, isim, oda sahibi, sen, ses)
  const personLI = (vw, p) =>
    `<li class="${p.online ? "" : "off"} ${V.speaking.has(p.pid) ? "speaking" : ""} ${p.pid === PID ? "me" : ""} ${isBlocked(p.pid) ? "blocked" : ""}"${playerAttr(p)}>` +
    `${p.pid === vw.hostPid ? "👑 " : ""}${avHTML(p)}${esc(p.name)}${p.pid === PID ? " <i>(sen)</i>" : ""}${isBlocked(p.pid) ? " 🔇" : ""} ${voiceIcon(p)}${kickBtn(p)}</li>`;

  // Takım ve anlatıcı seçimi ekranı (kartlar gelmeden önce)
  function renderStage() {
    const vw = v();
    const teams = vw.phase === "teams";
    const mine = vw.players.find((p) => p.pid === PID);
    const myT = mine ? mine.team : null;
    $("#stageStep").textContent = teams ? "1. ADIM · TAKIM SEÇİMİ" : `${vw.match ? vw.match.round : ""}. TUR · ANLATICI SEÇİMİ`;
    $("#stageTitle").textContent = teams ? "Takımını seç!" : "Anlatıcılar seçiliyor";
    $("#stageSub").textContent = teams
      ? "Sola ya da sağa dokunarak takımına geç. İsmin o takımın altında görünecek."
      : (myT ? "Soruları tur boyunca anlatıcı soracak. Gönüllü olan ilk kişi anlatıcı olur." : "Takımlar anlatıcısını seçiyor; kartlar birazdan gelecek.");
    for (const t of ["A", "B"]) {
      const list = vw.players.filter((p) => p.team === t);
      $(`#st${t}`).innerHTML = list.length ? list.map((p) => personLI(vw, p)).join("") : `<li class="empty">Henüz kimse yok</li>`;
      const col = document.querySelector(`.sc-team[data-team="${t}"]`);
      col.classList.toggle("mine", myT === t);
      const n = vw.narrator && vw.narrator[t];
      $(`#stNarr${t}`).innerHTML = teams ? "" : (n ? `🎙 Anlatıcı: <b>${esc(nameOf(n))}</b>` : "🎙 Anlatıcı bekleniyor…");
      $(`#stNarr${t}`).hidden = teams;
      col.querySelector("[data-pick-team]").hidden = !teams || myT === t;
      col.querySelector("[data-lead]").hidden = teams || myT !== t || !!n;
    }
    const mid = vw.players.filter((p) => !p.team);
    $("#stMidTitle").textContent = teams ? "Takım seçmeyenler" : "İzleyiciler";
    $("#stMid").innerHTML = mid.length ? mid.map((p) => personLI(vw, p)).join("") : `<li class="empty">${teams ? "Herkes takımını seçti 🎉" : "—"}</li>`;
    document.querySelector(".sc-mid [data-pick-team]").hidden = !teams || !myT;
    const ok = vw.players.some((p) => p.team === "A") && vw.players.some((p) => p.team === "B");
    $("#stageGo").hidden = !(teams && C.isHost);
    $("#stageGo").disabled = !ok;
    $("#stageHint").textContent = teams
      ? (C.isHost ? (ok ? (mid.length ? `${mid.length} kişi takım seçmedi; devam edersen az kişili takıma yerleşecek.` : "Herkes hazır!") : "İki takımda da en az 1 kişi olmalı.") : "Oda sahibi takımlar hazır olunca devam edecek.")
      : "Kartlar, iki takım da anlatıcısını seçince gelecek.";
    document.title = BASE_TITLE;
  }
  document.addEventListener("click", (e) => {
    const pick = e.target.closest("[data-pick-team]");
    if (pick && !$("#stage").hidden) { intent({ t: "setTeam", team: pick.dataset.pickTeam || null }); sfx("select"); return; }
    const col = e.target.closest(".sc-team");
    if (col && v()?.phase === "teams" && !e.target.closest("button")) { intent({ t: "setTeam", team: col.dataset.team }); sfx("select"); return; }
    if (e.target.closest("[data-lead]")) { intent({ t: "lead" }); sfx("go"); return; }
    if (e.target.closest("[data-exit]")) confirmLeave(true);
  });

  // Oyun ekranında solda Pembe, sağda Mavi takım: üyeler ve anlatıcı
  function teamBlocksHTML(vw) {
    return ["A", "B"].map((t) => {
      const list = vw.players.filter((p) => p.team === t);
      const n = vw.narrator && vw.narrator[t];
      return `<div class="tb t${t} ${vw.myTeam === t ? "mine" : ""}"><b class="tb-name">${TEAMS[t].emoji} ${TEAMS[t].name}</b>` +
        `<div class="tb-m">${list.map((p) => `<span class="chip t${t} ${p.online ? "" : "off"} ${p.pid === PID ? "me" : ""} ${n === p.pid ? "narr" : ""} ${V.speaking.has(p.pid) ? "speaking" : ""} ${p.pid !== PID ? "kickable" : ""} ${isBlocked(p.pid) ? "blocked" : ""}"${playerAttr(p)}>${p.pid === vw.hostPid ? "👑" : ""}${avHTML(p)}${esc(p.name)}${isBlocked(p.pid) ? " 🔇" : ""}${voiceIcon(p)}</span>`).join("")}</div>` +
        `<small class="tb-narr">${n ? `🎙 Anlatıcı: ${esc(nameOf(n))}` : (vw.phase === "over" ? "🎙 Yeni anlatıcı bekleniyor…" : "🎙 Anlatıcı: —")}</small></div>`;
    }).join("") + (vw.players.some((p) => !p.team) ? `<div class="tb tW"><small>👀 İzleyiciler: ${vw.players.filter((p) => !p.team).map((p) => esc(p.name)).join(", ")}</small></div>` : "");
  }

  // İzleyici ekranı: kart yok, sadece oyuncular, sohbet ve sesli sohbet
  function renderSpectator() {
    const vw = v();
    document.body.classList.add("spectating");
    $("#meName").textContent = TEAMS.A.name; $("#meName").style.color = TEAMS.A.color;
    $("#oppName").textContent = TEAMS.B.name; $("#oppName").style.color = TEAMS.B.color;
    $("#oppDot").classList.remove("on");
    const rosterHTML = teamBlocksHTML(vw);
    if ($("#roster").dataset.sig !== rosterHTML) { $("#roster").innerHTML = rosterHTML; $("#roster").dataset.sig = rosterHTML; }
    const st = $("#status");
    const html = `<span>👀 İzleyicisin. ${vw.phase === "picking" ? "Takımlar gizli kartını seçiyor." : `Sıra ${TEAMS[vw.turn].name}'da.`} Tur bitince oyuna katılacaksın.</span>`;
    if (st.dataset.sig !== html) { st.className = "status"; st.innerHTML = html; st.dataset.sig = html; }
    C.scope = "all";
    document.querySelectorAll(".tab").forEach((b) => b.classList.toggle("active", b.dataset.tab === activeTab));
    $(".main").dataset.tab = activeTab;
    $("#unread").hidden = unread === 0;
    $("#unread").textContent = unread;
    $("#askBtn").disabled = true;
    $("#chatInput").placeholder = "Herkese mesaj…";
    renderChat();
    document.title = BASE_TITLE;
  }

  function renderGame() {
    const vw = v();
    if (vw.spectator) return renderSpectator();
    document.body.classList.remove("spectating");
    const my = vw.myTeam, opp = otherTeam(my);
    const online = C.isHost || !!(hostConn && hostConn.open);
    const oppOnline = vw.players.some((p) => p.team === opp && p.online);

    // Maç skoru (tur sayısı 1'den fazlaysa)
    const mt = vw.match;
    const vx = document.querySelector(".vs-x");
    if (mt && mt.rounds > 1) {
      vx.textContent = `${mt.score[my]} – ${mt.score[opp]}`;
      vx.title = `Tur ${Math.max(1, mt.round)}/${mt.rounds} · ${mt.need} tur alan maçı kazanır`;
      vx.classList.add("score");
    } else { vx.textContent = "vs"; vx.classList.remove("score"); vx.title = ""; }
    const shortT = (t) => (isMobile() ? TEAMS[t].name.replace(" Takım", "") : TEAMS[t].name);
    $("#meName").textContent = shortT(my);
    $("#meName").dataset.team = my;
    $("#meName").dataset.short = TEAMS[my].name.split(" ")[0];
    $("#oppName").dataset.short = TEAMS[opp].name.split(" ")[0];
    $("#oppName").textContent = shortT(opp);
    $("#oppName").dataset.team = opp;
    $(".table").dataset.team = opp;
    $("#game").dataset.team = my;
    // Salon ışığı: sıra hangi takımdaysa arka plan o takımın ışık çubuğu rengine döner
    document.body.dataset.turn = vw.phase === "playing" && vw.turn ? vw.turn : "";
    $("#oppDot").classList.toggle("on", online && oppOnline);
    $("#oppDot").title = online && oppOnline ? "Rakip takım bağlı" : "Rakip takımdan bağlı kimse yok";
    const ms = $("#mySecretPh");
    const mk = (vw.mySecret || "") + "|" + (PHOTO[vw.mySecret] || "").length + "|" + photoVer;
    if (ms.dataset.id !== mk) { setPhoto(ms, vw.mySecret); ms.dataset.id = mk; }
    // Takım kartında seçilen kişinin adı da yazsın
    const lbl = $("#mySecretLbl"), who = vw.mySecret && BY_ID[vw.mySecret];
    const lk = who ? who.id : "";
    if (lbl && lbl.dataset.id !== lk) {
      lbl.dataset.id = lk;
      lbl.innerHTML = who ? `<small>Takım kartı</small><b>${esc(who.name)}</b>` : "Takım<br>kartı";
      $("#mySecretBtn").title = who ? `Takımınızın gizli kartı: ${who.full}` : "Takımınızın gizli kartı";
    }

    // Oyuncu listesi
    const rosterHTML = teamBlocksHTML(vw);
    if ($("#roster").dataset.sig !== rosterHTML) { $("#roster").innerHTML = rosterHTML; $("#roster").dataset.sig = rosterHTML; }

    // Durum çubuğu
    const st = $("#status");
    let cls = "status", html = "";
    const add = (h) => { html += h; };
    const P = vw.pending;
    if (!online) {
      add(`<span>⏳ Bağlantı kuruluyor…</span>`);
    } else if (vw.phase === "picking") {
      if (!vw.mySecret) {
        cls += " my-turn";
        const pv = vw.pickVoters;
        if (pv.total > 1) {
          add(`<span>🗳 Takımınızın gizli kartını oylayın: bir karta dokunun` +
            ` <small>(${Number(pv.voted) || 0}/${Number(pv.total) || 0} oy verdi${vw.myVote ? ` · senin oyun: ${esc(BY_ID[vw.myVote].name)}` : ""})</small></span>`);
          add(`<button class="btn small accent" data-act="random">🎲 Rastgele oy</button>`);
        } else {
          add(`<span>🃏 Gizli kartını seç: tahtadan bir kişiye dokun</span>`);
          add(`<button class="btn small accent" data-act="random">🎲 Rastgele</button>`);
        }
      } else {
        add(`<span>✅ Takımınızın kartı seçildi: <b>${esc(BY_ID[vw.mySecret].full)}</b>. ${TEAMS[opp].name} bekleniyor…</span>`);
      }
    } else if (vw.phase === "over") {
      const r = vw.result;
      const played = !r || !r.played || r.played.includes(PID);
      const mt2 = vw.match;
      add(r ? `<span>${!played ? `🏁 Tur bitti! Kazanan: ${TEAMS[r.winner].name}. Yeni turda sen de oynayacaksın.` : r.winner === my ? "🏆 Turu kazandınız!" : "😢 Turu kaybettiniz."}</span>` : `<span>Tur bitti.</span>`);
      if (r && r.secrets && my) {
        const os = r.secrets[otherTeam(my)];
        const wrongGuess = r.guessId && r.guessId !== r.secrets[otherTeam(r.guessTeam)] && BY_ID[r.guessId];
        if (wrongGuess) add(`<span class="opp-reveal bad"><span class="mini-ph">${photoHTML(r.guessId, false)}</span>❌ Tahmin: <b>${esc(BY_ID[r.guessId].full)}</b></span>`);
        if (os && BY_ID[os]) add(`<span class="opp-reveal"><span class="mini-ph">${photoHTML(os, false)}</span>Rakibin kartı: <b>${esc(BY_ID[os].full)}</b></span>`);
      }
      if (mt2 && mt2.rounds > 1) add(`<span class="lastans ${mt2.over ? (mt2.champion === my ? "y" : "n") : ""}">${mt2.over ? (mt2.champion ? (mt2.champion === my ? "🏆 Maçı kazandınız!" : `Maçı ${TEAMS[mt2.champion].name} kazandı.`) : "Maç berabere!") : "Skor"} ${mt2.score[my]} – ${mt2.score[otherTeam(my)]} · ${mt2.round}/${mt2.rounds}. tur</span>`);
      if (C.isHost) {
        add(`<button class="btn small primary" data-act="newRound">${mt2 && mt2.over && mt2.rounds > 1 ? "🔁 Yeni maç" : "🔁 Sonraki tur"}</button>`);
        add(`<button class="btn small" data-act="toLobby">👥 Takımlar</button>`);
      } else {
        add(`<span class="muted small">Oda sahibi yeni turu başlatacak.</span>`);
      }
      if (r) add(`<button class="btn small ghost" data-act="result">Sonuç</button>`);
      add(`<button class="btn small ghost" data-act="leave">Çık</button>`);
    } else if (P && P.team !== my) {
      cls += " attn";
      add(P.voice
        ? `<span>🎙 ${esc(P.name)} (${TEAMS[P.team].name}) sorusunu sesli sordu. Dinleyip cevapla:</span>`
        : `<span>${esc(P.name)} (${TEAMS[P.team].name}) soruyor: <span class="q">“${esc(P.text)}”</span></span>`);
      add(`<span class="ans"><button class="btn yes" data-act="yes">Evet</button><button class="btn no" data-act="no">Hayır</button></span>`);
    } else if (P && P.team === my) {
      add(`<span>⏳ ${P.by === PID ? "Sorunu sordun" : `${esc(P.name)} sordu`}, ${TEAMS[opp].name} cevaplıyor…</span>`);
    } else if (vw.stage === "discuss" && myTurn()) {
      cls += " my-turn";
      const la = vw.lastAnswer;
      if (la) add(`<span class="lastans ${la.yes ? "y" : "n"}">“${esc(la.q)}” → <b>${la.yes ? "Evet ✅" : "Hayır ❌"}</b> <small>(${esc(la.name)})</small></span>`);
      if (guessing) {
        add(`<span>🎯 Tahmin modundasın — bir karta dokun</span>`);
      } else if (vw.iAmNarrator) {
        add(`<span>💬 Cevabı ${vw.myTeamSize > 1 ? "takımınla " : ""}değerlendir, kartları indir. İstersen 🎯 tahmin et.</span>`);
        add(`<button class="btn small primary" data-act="endDiscuss">✅ Sırayı geçir</button>`);
      } else {
        add(`<span>💬 Cevabı 🔒 takım sohbetinde konuşun, kartları indirin. Sırayı anlatıcı (${esc(nameOf(vw.narrator[my]))}) geçirecek.</span>`);
      }
    } else if (vw.stage === "discuss") {
      add(`<span>⏳ ${TEAMS[vw.turn].name} cevabı değerlendiriyor…</span>`);
    } else if (myTurn() && !vw.iAmNarrator) {
      cls += " my-turn";
      add(`<span>🎙 Anlatıcı: <b>${esc(nameOf(vw.narrator[my]))}</b> — soruyu o soracak. Takımınla 🔒 sohbetten konuş, kartları birlikte indirin.</span>`);
    } else if (myTurn()) {
      cls += " my-turn";
      if (guessing) {
        add(`<span>🎯 Tahmin modundasın — bir karta dokun</span>`);
      } else {
        add(`<span>${vw.myTeamSize > 1 ? "🎙 Anlatıcı sensin! " : "✨ Sıra sende! "}Soru sor ya da 🎯 tahmin et.</span>`);
        add(`<form class="askbar" data-askform><textarea id="askInput" rows="1" maxlength="200" placeholder="Evet/hayır sorusu yaz… (ör. Kız mı?)" enterkeyhint="send" autocomplete="off"></textarea>` +
          (diceOk() ? `<button class="btn mic-btn dice-btn" type="button" data-act="dice" title="Rastgele soru öner" aria-label="Rastgele soru öner">🎲</button>` : "") +
          (SR ? `<button class="btn mic-btn" type="button" data-act="dictate" title="Söyle, yazsın" aria-label="Soruyu sesle yaz">🎤</button>` : "") +
          `<button class="btn accent" type="submit">❓ Sor</button></form>`);
        // Sesli soru sadece sesli sohbet açıkken (herkese açık odalarda sesli sohbet hep kapalı)
        if (vw.voiceMode !== "off" && !vw.public) add(`<button class="btn small voice-ask" type="button" data-act="voiceAsk" title="Soruyu sesli sohbette söyledikten sonra bas">🎙 Sesli sordum</button>`);
      }
    } else {
      const la = vw.lastAnswer;
      if (la && la.team === my) {
        add(`<span class="lastans ${la.yes ? "y" : "n"}">“${esc(la.q)}” → <b>${la.yes ? "Evet ✅" : "Hayır ❌"}</b> <small>(${esc(la.name)})</small></span>`);
      }
      add(`<span>⏳ Sıra ${TEAMS[opp].name}'da — sorusunu bekleyin.</span>`);
    }
    // Sadece içerik değişince yeniden çiz (yazılan soru kaybolmasın)
    if (st.dataset.sig !== cls + html) {
      st.className = cls;
      st.innerHTML = html;
      st.dataset.sig = cls + html;
    }

    // Sekmeler
    document.querySelectorAll(".tab").forEach((b) => b.classList.toggle("active", b.dataset.tab === activeTab));
    $(".main").dataset.tab = activeTab;
    $("#unread").hidden = unread === 0;
    $("#unread").textContent = unread;

    // Butonlar
    const canAct = canSpeak() && !P && online;
    // Sıradaki anlatıcı olma butonu (takımda birden fazla kişi varsa)
    $("#narrBtn").hidden = true; // anlatıcı tur boyunca sabit
    $("#guessBtn").disabled = !canAct;
    $("#guessBtn").classList.toggle("on", guessing);
    setIco($("#guessBtn"), guessing ? "x" : "target", guessing ? "Vazgeç" : "Tahmin Et");
    $("#askBtn").disabled = !canAct || vw.stage === "discuss";
    setIco($("#scopeBtn"), C.scope === "team" ? "lock" : "users");
    $("#scopeBtn").classList.toggle("on", C.scope === "team");
    $("#chatInput").placeholder = C.scope === "team" ? "Sadece takımına mesaj…" : "Herkese mesaj…";

    renderBoard();
    renderChat();
    document.title = (P && P.team !== my) || myTurn() ? "● Kimmiş?" : BASE_TITLE;
  }

  function renderBoard() {
    const vw = v();
    if (!vw) return;
    const b = $("#board");
    b.classList.toggle("guessing", guessing);
    b.classList.toggle("deal", dealing);
    b.classList.toggle("picking", vw.phase === "picking" && !vw.mySecret);
    const sig = vw.board.join() + "|" + Object.keys(PHOTO).length + "|" + photoVer + "|" + setKey(activeSet);
    if (b.dataset.sig !== sig) {
      b.innerHTML = vw.board.map((id, i) =>
        `<button class="card" data-id="${esc(id)}" style="--i:${i}"><div class="ph">${photoHTML(id, false)}</div><div class="nm">${nameHTML(id)}</div><span class="vb" hidden></span></button>`
      ).join("");
      b.dataset.sig = sig;
      const cols = getComputedStyle(b).gridTemplateColumns.split(" ").length || 8;
      b.style.gridTemplateRows = innerWidth > 720 && vw.board.length ? `repeat(${Math.ceil(vw.board.length / cols)}, minmax(0, 1fr))` : "";
    }
    b.querySelectorAll(".card").forEach((el) => {
      el.classList.toggle("out", vw.myDown.includes(el.dataset.id));
      el.classList.toggle("mine", el.dataset.id === vw.mySecret);
      // Oylama rozetleri (sadece kendi takımının oyları)
      const voters = vw.phase === "picking" && !vw.mySecret ? (vw.myVotes?.[el.dataset.id] || []) : [];
      const vb = el.querySelector(".vb");
      vb.hidden = !voters.length;
      vb.textContent = voters.length ? `🗳 ${voters.length}` : "";
      vb.title = voters.join(", ");
      el.classList.toggle("myvote", vw.phase === "picking" && !vw.mySecret && vw.myVote === el.dataset.id);
    });
    const left = vw.board.length - vw.myDown.length;
    $("#remaining").textContent = vw.board.length ? `Kalan: ${left}/${vw.board.length}` : "";
    renderOppBoard();
    requestAnimationFrame(fitBoard);
  }

  // Rakip takımın tahtası: kartların arkası görünür, karşıdan bakıldığı için ayna görüntüsü
  function oppCols() { return 8; } // 24 kart: 3 satır × 8 sütun
  function renderOppBoard() {
    const vw = v();
    if (!vw) return;
    const ob = $("#oppBoard");
    const cols = oppCols();
    lastCols = cols;
    ob.style.setProperty("--cols", cols);
    const n = vw.board.length;
    const sig = n + "|" + cols + "|" + vw.round;
    if (ob.dataset.sig !== sig) {
      const cells = [];
      for (let r = 0; r < n; r += cols) {
        const row = [];
        for (let i = r; i < Math.min(r + cols, n); i++) row.push(i);
        cells.push(...row.reverse()); // karşıdan bakıldığı için ayna
      }
      ob.innerHTML = cells.map((i) => `<div class="otile" data-pos="${i}" style="--i:${i}"><span>?</span></div>`).join("");
      ob.dataset.sig = sig;
    }
    ob.classList.toggle("deal", dealing);
    const downPos = vw.oppDownPos || [];
    ob.querySelectorAll(".otile").forEach((el) => el.classList.toggle("down", downPos.includes(+el.dataset.pos)));
    const left = n - downPos.length;
    $("#oppRemaining").textContent = vw.board.length ? `${left} kart ayakta` : "";
    $("#oppBoardName").textContent = vw.myTeam ? TEAMS[otherTeam(vw.myTeam)].name : "Rakip";
  }

  // Masaüstünde fotoğraflı tahta tek ekrana boşluksuz sığsın: tahta sütun/satırlara bölünür,
  // fotoğraf oranı en doğal (kareye yakın, 2:3'ten uzun değil) olan sütun sayısı seçilir.
  function fitBoard() {
    const b = $("#board");
    if (!b) return;
    const c = b.querySelector(".card"), nm = c && c.querySelector(".nm");
    const off = () => { b.classList.remove("fit"); };
    if (innerWidth < 721 || !c || !c.querySelector("img")) return off();
    const cs = getComputedStyle(b), gap = parseFloat(cs.columnGap) || 10, rgap = parseFloat(cs.rowGap) || 10;
    const W = b.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);
    const H = b.clientHeight - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom);
    const n = b.querySelectorAll(".card").length;
    const extra = (nm ? nm.getBoundingClientRect().height : 30) + 16; // isim alanı + kart çerçevesi
    let best = null;
    // Kart sayısını tam bölen sütunlar tercih edilir (son sıra yarım kalmasın)
    const even = [5, 6, 7, 8].filter((k) => n % k === 0);
    for (const cols of even.length ? even : [5, 6, 7, 8]) {
      const rows = Math.ceil(n / cols);
      const cw = (W - (cols - 1) * gap) / cols - 12, ph = (H - (rows - 1) * rgap) / rows - extra;
      if (cw <= 0 || ph <= 0) continue;
      // Uzun-ince fotoğraf çirkin durur; geniş fotoğrafta sadece gövde kırpılır, yüz ve şapka görünür
      const ar = cw / ph, ok = ar >= 0.7 && ar <= 1.4;
      const score = ok ? cw * ph : -(ar < 0.7 ? 2 * Math.log(0.7 / ar) : Math.log(ar / 1.4));
      if (!best || (ok && !best.ok) || (ok === best.ok && score > best.score)) best = { cols, rows, ok, score, ph };
    }
    if (!best || best.ph < 60) return off(); // çok kısa ekran: normal düzen, kaydırılır
    b.classList.add("fit");
    if (b.style.getPropertyValue("--cols") !== String(best.cols)) b.style.setProperty("--cols", best.cols);
    if (b.style.getPropertyValue("--rows") !== String(best.rows)) b.style.setProperty("--rows", best.rows);
  }
  try { new ResizeObserver(() => fitBoard()).observe($("#board")); } catch {}
  addEventListener("resize", fitBoard);
  let lastChatLen = -1, lastChatId = null;
  // Sohbet gizliyken (tur arası, telefon sekmesi) gelen mesajlar: görünür olunca en alta in
  try {
    let wasH = 0;
    new ResizeObserver(() => { const b = $("#messages"), h = b.clientHeight; if (h > 0 && wasH === 0) b.scrollTop = b.scrollHeight; wasH = h; }).observe($("#messages"));
  } catch {}
  function renderChat() {
    const box = $("#messages");
    const lastId = C.chat.at(-1)?.id ?? null;
    if (C.chat.length === lastChatLen && lastId === lastChatId) return;
    const nearBottom = box.scrollHeight - box.scrollTop - box.clientHeight < 160;
    const newest = C.chat.at(-1), gameEvent = newest && newest.kind !== "chat" && C.chat.length !== lastChatLen;
    box.innerHTML = "";
    for (const c of C.chat) {
      if (c.from && c.from !== PID && isBlocked(c.from)) continue;
      const d = document.createElement("div");
      if (c.kind === "sys" && c.reveal && BY_ID[c.reveal.A] && BY_ID[c.reveal.B]) {
        d.className = "msg sys reveal-msg";
        const fig = (id, label, col) => `<figure><div class="big-ph">${photoHTML(id, false)}</div><figcaption style="--tc:${col}"><small>${label}</small>${esc(BY_ID[id].full)}</figcaption></figure>`;
        const rv = c.reveal, gt = rv.guessTeam, ot = gt === "A" ? "B" : "A";
        d.innerHTML = rv.guess && BY_ID[rv.guess] && gt
          ? `<b>🎯 ${esc(TEAMS[gt].name)} yanlış tahmin etti</b><div class="reveal-row">` +
            fig(rv.guess, "❌ Tahmin edilen", "#e11d48") + fig(rv[ot], `✅ Doğrusu (${esc(TEAMS[ot].name)})`, "#15803d") + `</div>`
          : `<b>🃏 Gizli kartlar</b><div class="reveal-row">` + ["A", "B"].map((t) => fig(rv[t], esc(TEAMS[t].name), TEAMS[t].color)).join("") + `</div>`;
      } else if (c.kind === "sys") {
        d.className = `msg sys ${c.scope !== "all" ? "teamonly" : ""}`;
        d.textContent = (c.scope !== "all" ? "🔒 " : "") + c.text;
      } else {
        const mine = c.from === PID;
        d.className = `msg ${mine ? "me" : "opp"} ${c.kind !== "chat" ? c.kind : ""} ${c.scope !== "all" ? "teamonly" : ""}`;
        const w = document.createElement("span");
        w.className = "who";
        w.style.color = TEAMS[c.team]?.color || "";
        const av = v()?.players.find((x) => x.pid === c.from)?.avatar;
        w.textContent = (c.scope !== "all" ? "🔒 " : "") + (av ? av + " " : "") + (mine ? "Sen" : c.name) + (TEAMS[c.team] ? ` · ${TEAMS[c.team].name}` : "");
        if (!mine && c.from) { w.dataset.player = c.from; w.setAttribute("role", "button"); w.title = "Şikâyet et / engelle"; w.classList.add("who-btn"); }
        d.appendChild(w);
        const body = document.createElement("span");
        if (c.kind === "chat" || (c.kind === "q" && c.text !== "🎙 Sorusunu sesli sordu")) body.dataset.noI18n = ""; // oyuncunun yazdığı metin çevrilmez
        body.textContent = c.text;
        d.appendChild(body);
      }
      box.appendChild(d);
    }
    if (nearBottom || gameEvent || lastChatLen === -1 || newest?.from === PID) box.scrollTop = box.scrollHeight;
    lastChatLen = C.chat.length;
    lastChatId = lastId;
  }

  // Yanlış tahminde, tahmin edilen kişinin kartı da gösterilir
  function showGuessFig(r) {
    const wrong = r.guessId && r.secrets && r.guessId !== r.secrets[otherTeam(r.guessTeam)] && BY_ID[r.guessId];
    $("#revealGuessFig").hidden = !wrong;
    if (wrong) { setPhoto($("#revealGuess"), r.guessId); $("#revealGuessName").textContent = BY_ID[r.guessId].full; }
  }
  function showResult() {
    const vw = v(), r = vw?.result;
    if (!r) return;
    const my = vw.myTeam, opp = otherTeam(my);
    const win = r.winner === my;
    if (r.played && !r.played.includes(PID)) {
      // Bu turu izleyerek geçirdi: kazandın/kaybettin denmez, sadece sonuç gösterilir
      $("#modalTitle").textContent = `🏁 Kazanan: ${TEAMS[r.winner].name}`;
      $("#modalText").textContent = `${r.guessBy} “${BY_ID[r.guessId]?.full || "?"}” dedi. Yeni turda sen de ${TEAMS[my].name}'dasın!`;
      setPhoto($("#revealMine"), r.secrets.A); setPhoto($("#revealOpp"), r.secrets.B);
      $("#revealMineName").textContent = `${TEAMS.A.name}: ${BY_ID[r.secrets.A]?.full || "?"}`;
      $("#revealOppName").textContent = `${TEAMS.B.name}: ${BY_ID[r.secrets.B]?.full || "?"}`;
      showGuessFig(r);
      $("#rematchBtn").hidden = !C.isHost;
      $("#teamsBtn").hidden = !C.isHost;
      $("#modal").hidden = false;
      return;
    }
    const mt = vw.match, multi = mt && mt.rounds > 1;
    $("#modalTitle").textContent = multi && mt.over
      ? (mt.champion ? (mt.champion === my ? "🏆 Maçı kazandınız!" : "😢 Maçı kaybettiniz") : "🤝 Maç berabere!")
      : (win ? "🏆 Takımınız kazandı!" : "😢 Takımınız kaybetti");
    const g = BY_ID[r.guessId]?.full || "?";
    $("#modalText").textContent = (r.guessTeam === my
      ? (win ? `${r.guessBy} doğru tahmin etti: ${g}` : `${r.guessBy} “${g}” dedi ama yanlıştı.`)
      : (win ? `${TEAMS[opp].name} “${g}” dedi ama yanıldı!` : `${TEAMS[opp].name} kartınızı buldu: ${g}`)) +
      (multi ? ` · Skor ${mt.score[my]} – ${mt.score[opp]} (${mt.round}/${mt.rounds}. tur)` : "");
    $("#rematchBtn").textContent = multi && mt.over ? "🔁 Yeni maç" : "🔁 Sonraki tur";
    setPhoto($("#revealMine"), r.secrets[my]);
    setPhoto($("#revealOpp"), r.secrets[opp]);
    $("#revealMineName").textContent = BY_ID[r.secrets[my]]?.full || "";
    $("#revealOppName").textContent = BY_ID[r.secrets[opp]]?.full || "?";
    showGuessFig(r);
    $("#rematchBtn").hidden = !C.isHost;
    $("#teamsBtn").hidden = !C.isHost;
    $("#modal").hidden = false;
  }

  // ---------- Sesli sohbet ----------
  // Sesliye katılan her oyuncu çifti doğrudan bağlanır (kimliği küçük olan arar).
  // Oda sahibi "Herkes" ya da "Sadece takım" seçer.
  const V = { stream: null, on: false, muted: false, calls: new Map(), ctx: null, localAn: null, speaking: new Set(), spKey: "" };
  async function voiceJoin() {
    if (V.on) return;
    if (v()?.voiceMode === "off") { toast("🔇 Oda sahibi sesli sohbeti kapattı."); return; }
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      toast("Bu cihaz ya da tarayıcı mikrofonu desteklemiyor.");
      return;
    }
    try {
      V.stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true }, video: false,
      });
    } catch (e) {
      toast(e && e.name === "NotAllowedError" ? "Mikrofon izni verilmedi. Ayarlardan izin verip tekrar dene." : "Mikrofon açılamadı.");
      return;
    }
    V.on = true; V.muted = false;
    try { V.ctx = V.ctx || new (window.AudioContext || window.webkitAudioContext)(); V.ctx.resume(); } catch {}
    V.localAn = makeAnalyser(V.stream);
    intent({ t: "voice", on: true, muted: false });
    toast("🎧 Sesli sohbete katıldın. Kulaklık kullanman yankıyı önler.");
    syncVoice();
    render();
  }
  function voiceStopLocal() {
    for (const pid of [...V.calls.keys()]) dropCall(pid);
    if (V.stream) V.stream.getTracks().forEach((t) => t.stop());
    V.stream = null; V.on = false; V.muted = false; V.localAn = null; V.speaking = new Set(); V.spKey = "";
  }
  function voiceLeave() {
    voiceStopLocal();
    intent({ t: "voice", on: false });
    render();
  }
  function voiceToggleMute() {
    if (!V.on) return;
    V.muted = !V.muted;
    V.stream.getAudioTracks().forEach((t) => (t.enabled = !V.muted));
    intent({ t: "voice", on: true, muted: V.muted });
    render();
  }
  // Kimlerle sesli bağlantı olmalı?
  function voicePeers() {
    const vw = v();
    const want = new Map();
    if (!V.on || !vw || vw.voiceMode === "off") return want;
    const me = vw.players.find((p) => p.pid === PID);
    for (const p of vw.players) {
      if (p.pid === PID || !p.voice || !p.online || !p.peerId) continue;
      if (vw.voiceMode === "team" && me && p.team !== me.team) continue;
      want.set(p.pid, p);
    }
    return want;
  }
  function syncVoice() {
    if (!peer || peer.destroyed) return;
    const want = voicePeers();
    for (const [pid, e] of [...V.calls]) {
      if (!want.has(pid) || want.get(pid).peerId !== e.peerId) dropCall(pid);
    }
    for (const [pid, p] of want) {
      if (V.calls.has(pid) || !(PID < pid)) continue;
      try {
        const call = peer.call(p.peerId, V.stream, { metadata: { pid: PID } });
        if (call) attachCall(pid, p.peerId, call);
      } catch (e) { console.warn("call failed", e); }
    }
  }
  function onIncomingCall(call) {
    const from = call.metadata && call.metadata.pid;
    // Arayan, oda sahibinin bu oyuncu için bildirdiği bağlantı kimliğinden gelmeli (metadata'ya güvenilmez)
    const want = typeof from === "string" ? voicePeers().get(from) : null;
    if (!V.on || !want || want.peerId !== call.peer) { try { call.close(); } catch {} return; }
    if (V.calls.has(from)) dropCall(from);
    call.answer(V.stream);
    attachCall(from, call.peer, call);
  }
  function attachCall(pid, peerId, call) {
    const entry = { call, peerId, audio: null, an: null };
    V.calls.set(pid, entry);
    call.on("stream", (remote) => {
      if (V.calls.get(pid) !== entry) return;
      if (!entry.audio) {
        entry.audio = document.createElement("audio");
        entry.audio.autoplay = true;
        entry.audio.setAttribute("playsinline", "");
        document.body.appendChild(entry.audio);
      }
      entry.audio.srcObject = remote;
      entry.audio.muted = isBlocked(pid);
      entry.audio.play().catch(() => toast("Sesi duymak için ekrana bir kez dokun."));
      entry.an = makeAnalyser(remote);
    });
    const end = () => { if (V.calls.get(pid) === entry) { dropCall(pid); setTimeout(syncVoice, 2000); } };
    call.on("close", end);
    call.on("error", end);
  }
  function dropCall(pid) {
    const e = V.calls.get(pid);
    if (!e) return;
    V.calls.delete(pid);
    try { e.call.close(); } catch {}
    if (e.audio) { e.audio.srcObject = null; e.audio.remove(); }
  }
  function makeAnalyser(stream) {
    try {
      V.ctx = V.ctx || new (window.AudioContext || window.webkitAudioContext)();
      const an = V.ctx.createAnalyser();
      an.fftSize = 512;
      V.ctx.createMediaStreamSource(stream).connect(an);
      return { an, buf: new Uint8Array(an.fftSize) };
    } catch { return null; }
  }
  function level(a) {
    if (!a) return 0;
    a.an.getByteTimeDomainData(a.buf);
    let m = 0;
    for (const x of a.buf) { const d = Math.abs(x - 128); if (d > m) m = d; }
    return m;
  }
  function tickSpeaking() {
    const sp = new Set();
    if (V.on && !V.muted && level(V.localAn) > 14) sp.add(PID);
    for (const [pid, e] of V.calls) if (level(e.an) > 14) sp.add(pid);
    const key = [...sp].sort().join();
    if (key !== V.spKey) { V.spKey = key; V.speaking = sp; render(); }
  }
  setInterval(tickSpeaking, 300);
  // Çizgi ikonlu butonlar: içerik sadece değişince yeniden yazılır
  function setIco(el, name, label) {
    if (!el) return;
    const key = name + "|" + (label || "");
    if (el.dataset.ico === key) return;
    el.dataset.ico = key;
    el.innerHTML = `<svg class="ico" aria-hidden="true"><use href="#i-${name}"/></svg>` + (label ? `<span>${label}</span>` : "");
  }
  // Sesli sohbet butonları (oyun üst çubuğu ve oda ekranı)
  function renderVoice() {
    const off = v()?.voiceMode === "off";
    document.querySelectorAll(".vjoin").forEach((b) => {
      b.hidden = V.on;
      b.disabled = off;
      b.classList.toggle("voff", off);
      b.title = off ? "Sesli sohbet bu odada kapalı" : "Sesli sohbete katıl";
    });
    document.querySelectorAll(".vmute").forEach((b) => {
      b.hidden = !V.on;
      setIco(b, V.muted ? "mic-off" : "mic");
      b.classList.toggle("off", V.muted);
      b.title = V.muted ? "Mikrofonu aç" : "Mikrofonu kapat";
    });
    document.querySelectorAll(".vleave").forEach((b) => (b.hidden = !V.on));
    if (window.kimmisMusicVol) window.kimmisMusicVol();
  }
  const voiceIcon = (p) => (p.voice ? (p.muted ? "🔇" : "🔊") : "");
  document.addEventListener("click", (e) => {
    if (e.target.closest(".vjoin")) voiceJoin();
    else if (e.target.closest(".vmute")) voiceToggleMute();
    else if (e.target.closest(".vleave")) voiceLeave();
  });

  // ---------- Geri sayım ----------
  let buzzedDeadline = null;
  function updateTimer() {
    const el = $("#turnTimer");
    const vw = v();
    // Anlatıcı seçimi geri sayımı (seçim ekranında)
    const stt = $("#stageTimer");
    if (vw && vw.phase === "leaders" && C.leadDeadline && !$("#stage").hidden) {
      const left = Math.max(0, C.leadDeadline - Date.now());
      stt.hidden = false;
      stt.style.setProperty("--p", (left / 15000).toFixed(3));
      stt.querySelector("b").textContent = `⏱ ${Math.ceil(left / 1000)} sn`;
    } else stt.hidden = true;
    const picking = vw && vw.phase === "picking" && !vw.spectator;
    if (!vw || (vw.phase !== "playing" && !(picking && !vw.mySecret)) || !C.deadline || $("#game").hidden || (vw.spectator && vw.phase !== "playing")) { el.hidden = true; return; }
    const total = (vw.timer?.total || vw.timer?.sec || 90) * 1000;
    const left = Math.max(0, C.deadline - Date.now());
    const s = Math.ceil(left / 1000);
    const answering = vw.timer?.kind === "answer";
    const mine = picking || (answering ? vw.turn !== vw.myTeam : vw.turn === vw.myTeam);
    el.hidden = false;
    el.classList.toggle("mine", mine);
    el.classList.toggle("low", s <= 15);
    el.style.setProperty("--p", Math.min(1, left / total).toFixed(3));
    el.querySelector(".txt").textContent =
      `${picking ? "🗳" : answering ? "❓" : vw.stage === "discuss" ? "💬" : "⏱"} ${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")} · ` +
      (picking ? "Gizli kart oylaması"
        : answering ? (mine ? "Cevap süreniz" : `${TEAMS[vw.turn === "A" ? "B" : "A"].name} cevaplıyor`)
        : vw.stage === "discuss" ? (mine ? "Değerlendirme süreniz" : `${TEAMS[vw.turn].name} değerlendiriyor`)
        : mine ? "Soru süreniz" : `${TEAMS[vw.turn].name}'ın soru süresi`);
    if (mine && s <= 10 && s > 0 && buzzedDeadline !== C.deadline) { buzzedDeadline = C.deadline; buzz([120, 80, 120]); }
  }
  setInterval(updateTimer, 250);
  // Oda sahibi: bağlantısı kopup 60 saniye içinde geri gelmeyen oyuncu odadan düşer
  const DROP_MS = 60000;
  setInterval(() => {
    if (!C.isHost || !H) return;
    const now = Date.now(); let changed = false;
    for (const pid of [...H.order]) {
      const p = H.players[pid];
      if (pid !== H.hostPid && p && !p.online && p.offlineSince && now - p.offlineSince > DROP_MS) {
        removePlayer(pid, `👋 ${p.name} bağlantısı koptuğu için odadan çıktı.`); changed = true;
      }
    }
    if (changed) { broadcast(); saveSession(); }
  }, 5000);

  // ---------- Paylaşım ----------
  function shareLink() {
    if (PUBLIC_URL) return `${PUBLIC_URL}?oda=${C.code}`;
    return IS_WEB ? `${location.origin}${location.pathname}?oda=${C.code}` : "";
  }
  function inviteText() {
    const link = shareLink();
    return (window.kimmisT || ((x) => x))(`Kimmiş? oynayalım! Oda kodu: ${C.code}`) + (link ? `\n${link}` : "");
  }
  // Uygulama içindeyken yerel paylaşım menüsünü aç (iOS / Android köprüsü)
  function nativeShare(text) {
    try {
      if (window.webkit?.messageHandlers?.share) { window.webkit.messageHandlers.share.postMessage(text); return true; }
      if (window.KimmisShare?.postMessage) { window.KimmisShare.postMessage(String(text)); return true; }
    } catch {}
    return false;
  }

  // ---------- Olaylar ----------
  $("#createBtn").onclick = createRoom;
  $("#joinBtn").onclick = joinRoom;
  $("#codeInput").addEventListener("keydown", (e) => { if (e.key === "Enter") joinRoom(); });
  $("#nameInput").addEventListener("keydown", (e) => {
    if (e.key === "Enter") ($("#codeInput").value.trim() ? joinRoom() : createRoom());
  });
  $("#cancelBtn").onclick = confirmLeave;
  $("#startBtn").onclick = () => intent({ t: "start" });
  $("#stageGo").onclick = () => intent({ t: "teamsDone" });
  // ---------- Kart seti: seçim ve düzenleyici (sadece oda sahibi) ----------
  function hostUseSet(set) {
    if (!C.isHost || !H || (H.phase !== "lobby" && H.phase !== "over")) return;
    if (H.public && set && !set.builtin) { toast("Herkese açık odalarda sadece hazır setler oynanır."); return; }
    const s2 = !set ? null : set.builtin
      ? { builtin: set.builtin, id: "b_" + set.builtin, rev: 1, name: set.name, count: set.count }
      : sanitizeSet(set);
    if (s2 && !s2.builtin) s2.count = s2.cards.length;
    if (setKey(s2) === setKey(H.cardSet)) return;
    H.cardSet = s2;
    registerSet(s2);
    for (const c of conns.values()) if (c.open) sendCardSet(c);
    hostSys(s2 ? `🃏 Kart seti: ${s2.name} (${s2.count} kart)` : "🃏 Kart seti: TR Pop");
    broadcast(); saveSession(); render();
  }
  // Kendi setlerim: bu cihazda birden fazla set saklanır (eski tek set listeye taşınır)
  function loadMySets() {
    let list = [];
    try { list = JSON.parse(localStorage.getItem(MYSETS_KEY) || "[]"); } catch {}
    if (!Array.isArray(list)) list = [];
    try {
      const old = JSON.parse(localStorage.getItem(MYSET_KEY) || "null");
      if (old && old.cards && !list.some((x) => x && x.id === old.id)) { list.unshift(old); saveMySets(list); }
      localStorage.removeItem(MYSET_KEY);
    } catch {}
    return list.map(sanitizeSet).filter((x) => x && x.cards.length);
  }
  function saveMySets(list) {
    try { localStorage.setItem(MYSETS_KEY, JSON.stringify(list)); return true; }
    catch { toast("Bu cihazda yer kalmadı; set kaydedilemedi. Eski bir seti silip tekrar dene."); return false; }
  }
  const findMySet = (id) => loadMySets().find((x) => x.id === id) || null;
  // Ücretsiz sürümde en fazla bu kadar kendi set (ileride ücretli olabilir)
  const MAX_MY_SETS = 1;
  const BUILTINS = (window.KIMMIS_SETS && window.KIMMIS_SETS.list) || [];
  // Hazır setler (TR Pop dahil) görünen adlarına göre alfabetik
  {
    const T = window.kimmisT || ((x) => x), loc = window.KIMMIS_LANG === "en" ? "en" : "tr";
    const all = [{ key: "pop", name: "TR Pop", desc: "Türk pop grupları" }, ...BUILTINS.map((b) => ({ key: "b:" + b.id, name: b.name, desc: b.desc }))];
    all.sort((a, b) => T(a.name).localeCompare(T(b.name), loc));
    $("#setDDMenu [data-set=pop]")?.remove();
    $("#setDDBuiltins").innerHTML = `<span class="dd-head">Hazır setler</span>` +
      all.map((b) => `<button type="button" role="option" data-set="${b.key}"><b>${esc(b.name)}</b><small>${esc(b.desc)}</small></button>`).join("");
  }
  function renderSetRow(vw) {
    const cs = vw.cardSet, mine = C.isHost ? loadMySets() : [];
    const canEdit = C.isHost && (vw.phase === "lobby" || vw.phase === "over");
    $("#setDDLabel").textContent = cs ? `${cs.name} · ${cs.count} kart` : "TR Pop";
    $("#setDDBtn").disabled = !canEdit;
    if (!canEdit) closeSetMenu();
    const sig = mine.map((m) => setKey(m) + m.name).join("|");
    if ($("#setDDMine").dataset.sig !== sig) {
      $("#setDDMine").dataset.sig = sig;
      $("#setDDMine").innerHTML = `<span class="dd-head">Kendi setlerim</span>` + (mine.length
        ? mine.map((m) => `<div class="dd-row"><button type="button" role="option" data-set="c:${esc(m.id)}"><b>${esc(m.name)}</b><small>${m.cards.length} kart</small></button>` +
            `<button type="button" class="dd-mini" data-edit="${esc(m.id)}" aria-label="${esc(m.name)} setini düzenle">Düzenle</button></div>`).join("")
        : `<span class="dd-empty">Henüz kendi setin yok.</span>`);
    }
    const full = mine.length >= MAX_MY_SETS, nb = document.querySelector('#setDDMenu [data-set="new"]');
    nb.disabled = full; nb.textContent = full ? "Şimdilik 1 kendi set oluşturabilirsin" : "＋ Yeni set oluştur";
    const cur = !cs ? "pop" : cs.builtin ? "b:" + cs.builtin : "c:" + cs.id;
    document.querySelectorAll("#setDDMenu [role=option]").forEach((o) => o.setAttribute("aria-selected", String(o.dataset.set === cur)));
  }
  function closeSetMenu() { $("#setDDMenu").hidden = true; $("#setDDBtn").setAttribute("aria-expanded", "false"); }
  $("#setDDBtn").onclick = (e) => {
    e.stopPropagation();
    const open = $("#setDDMenu").hidden;
    $("#setDDMenu").hidden = !open;
    $("#setDDBtn").setAttribute("aria-expanded", String(open));
    if (open) $("#setDDMenu [aria-selected=true]")?.focus();
  };
  $("#setDDMenu").addEventListener("click", (e) => {
    const ed = e.target.closest("[data-edit]");
    if (ed && C.isHost) { closeSetMenu(); return openSetEditor(ed.dataset.edit); }
    const b = e.target.closest("[data-set]");
    if (!b || !C.isHost) return;
    closeSetMenu();
    if (b.dataset.set === "pop") return hostUseSet(null);
    if (b.dataset.set === "new") return loadMySets().length >= MAX_MY_SETS ? toast("Şimdilik 1 kendi set oluşturabilirsin. Mevcut setini düzenleyebilirsin.") : openSetEditor();
    if (b.dataset.set.startsWith("b:")) { const bs = BUILTINS.find((x) => "b:" + x.id === b.dataset.set); return bs && hostUseSet({ builtin: bs.id, name: bs.name, count: bs.count }); }
    if (b.dataset.set.startsWith("c:")) {
      const m = findMySet(b.dataset.set.slice(2));
      if (m && m.cards.length >= SET_MIN) hostUseSet(m); else if (m) openSetEditor(m.id);
    }
  });
  document.addEventListener("click", (e) => { if (!e.target.closest("#setDD")) closeSetMenu(); });
  document.addEventListener("keydown", (e) => {
    if ($("#setDDMenu").hidden) return;
    if (e.key === "Escape") { closeSetMenu(); $("#setDDBtn").focus(); }
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      const items = [...$("#setDDMenu").querySelectorAll("button")], i = items.indexOf(document.activeElement);
      items[(i + (e.key === "ArrowDown" ? 1 : -1) + items.length) % items.length].focus();
      e.preventDefault();
    }
  });

  let draft = null;
  const newSetId = () => "s" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  function openSetEditor(id) {
    const mine = id ? findMySet(id) : null;
    draft = mine ? { ...mine, cards: mine.cards.map((c) => ({ ...c })), saved: true } : { id: newSetId(), rev: 0, name: "", cards: [] };
    $("#setTitle").textContent = mine ? "Seti düzenle" : "Yeni set";
    $("#setDelete").hidden = !mine;
    $("#setName").value = draft.name === "Kendi setim" ? "" : draft.name;
    renderDraft();
    $("#setModal").hidden = false;
  }
  function closeSetEditor() { $("#setModal").hidden = true; draft = null; }
  function renderDraft() {
    const n = draft.cards.length;
    $("#setCards").innerHTML = draft.cards.map((c, i) =>
      `<li class="set-item" data-i="${i}">` +
      `<div class="set-thumb">${c.img ? `<img src="${c.img}" alt="">` : `<span>${esc(c.emoji || "🙂")}</span>`}</div>` +
      `<div class="set-fields"><input class="set-in" data-f="name" maxlength="24" placeholder="İsim" value="${esc(c.name)}" aria-label="Kart ${i + 1} ismi">` +
      `<input class="set-in sub" data-f="sub" maxlength="24" placeholder="İpucu (isteğe bağlı)" value="${esc(c.sub || "")}" aria-label="Kart ${i + 1} ipucu">` +
      (c.img ? "" : `<input class="set-in emo" data-f="emoji" maxlength="8" placeholder="Emoji" value="${esc(c.emoji || "")}" aria-label="Kart ${i + 1} emojisi">`) + `</div>` +
      `<button type="button" class="set-del" data-del="${i}" aria-label="Kartı sil">✕</button></li>`).join("") ||
      `<li class="set-empty">Henüz kart yok. Fotoğraf ekleyerek ya da isimle başla.</li>`;
    $("#setCount").textContent = `${n} kart` + (n < SET_MIN ? ` · en az ${SET_MIN} gerekli` : n > SET_MAX ? ` · en fazla ${SET_MAX}` : "");
    $("#setCount").classList.toggle("bad", n < SET_MIN);
    $("#setSave").disabled = n < SET_MIN;
  }
  // Fotoğrafı 3:4 kırpıp küçült (kart başına ~20 KB)
  function fileToImg(file) {
    return new Promise((res) => {
      const url = URL.createObjectURL(file), im = new Image();
      im.onload = () => {
        const W = 240, Hh = 320, cv = document.createElement("canvas"); cv.width = W; cv.height = Hh;
        const sc = Math.max(W / im.width, Hh / im.height), w = im.width * sc, h = im.height * sc;
        cv.getContext("2d").drawImage(im, (W - w) / 2, (Hh - h) / 2.6, w, h);
        URL.revokeObjectURL(url); res(cv.toDataURL("image/jpeg", 0.72));
      };
      im.onerror = () => { URL.revokeObjectURL(url); res(null); };
      im.src = url;
    });
  }
  $("#setFiles").addEventListener("change", async (e) => {
    const files = [...e.target.files]; e.target.value = "";
    let skipped = 0;
    for (const f of files) {
      if (draft.cards.length >= SET_MAX) { skipped++; continue; }
      const img = await fileToImg(f);
      if (!img) { skipped++; continue; }
      const name = clean(f.name.replace(/\.[^.]+$/, "").replace(/[_-]+/g, " "), 24);
      draft.cards.push({ name: /^(img|image|photo|dsc|whatsapp)/i.test(name) ? "" : name, sub: "", img });
      renderDraft();
    }
    if (skipped) toast(`${skipped} fotoğraf eklenemedi (en fazla ${SET_MAX} kart, HEIC açılmayabilir).`);
  });
  $("#setAddText").onclick = () => {
    if (draft.cards.length >= SET_MAX) return toast(`En fazla ${SET_MAX} kart.`);
    draft.cards.push({ name: "", sub: "", emoji: "" });
    renderDraft();
    $("#setCards").lastElementChild?.querySelector("input")?.focus();
  };
  $("#setCards").addEventListener("input", (e) => {
    const inp = e.target.closest(".set-in"), li = e.target.closest("[data-i]");
    if (!inp || !li) return;
    draft.cards[Number(li.dataset.i)][inp.dataset.f] = inp.value;
    if (inp.dataset.f === "emoji") li.querySelector(".set-thumb span").textContent = inp.value || "🙂";
  });
  $("#setCards").addEventListener("click", (e) => {
    const d = e.target.closest("[data-del]");
    if (!d) return;
    draft.cards.splice(Number(d.dataset.del), 1);
    renderDraft();
  });
  $("#setModal").addEventListener("click", (e) => { if (e.target.closest("[data-close-set]") || e.target === $("#setModal")) closeSetEditor(); });
  $("#setSave").onclick = () => {
    const unnamed = draft.cards.findIndex((c) => !clean(c.name, 24));
    if (unnamed >= 0) {
      toast("Her kartın bir ismi olmalı.");
      $("#setCards").children[unnamed]?.querySelector("input")?.focus();
      return;
    }
    const set = sanitizeSet({ ...draft, name: $("#setName").value || "Kendi setim", rev: Date.now() });
    if (!set || set.cards.length < SET_MIN) return toast(`En az ${SET_MIN} kart gerekli.`);
    const list = loadMySets(), i = list.findIndex((x) => x.id === set.id);
    if (i < 0 && list.length >= MAX_MY_SETS) return toast("Şimdilik 1 kendi set oluşturabilirsin. Mevcut setini düzenleyebilirsin.");
    if (i >= 0) list[i] = set; else list.push(set);
    if (!saveMySets(list)) toast("Set bu cihaza kaydedilemedi, ama bu odada kullanılacak.");
    $("#setDDMine").dataset.sig = "";
    closeSetEditor();
    hostUseSet(set);
  };
  $("#setDelete").onclick = async () => {
    if (!draft || !draft.saved) return;
    const name = draft.name, id = draft.id;
    const ok = await dialog({ title: `“${name}” silinsin mi?`, text: "Bu set bu cihazdan kalıcı olarak silinir. İstersen önce “Dosyaya kaydet” ile yedek alabilirsin.", ok: "Sil", danger: true });
    if (!ok) return;
    saveMySets(loadMySets().filter((x) => x.id !== id));
    $("#setDDMine").dataset.sig = "";
    closeSetEditor();
    if (H && H.cardSet && !H.cardSet.builtin && H.cardSet.id === id) hostUseSet(null);
    else render();
    toast(`🗑 “${name}” silindi.`);
  };
  $("#setExport").onclick = () => {
    const set = sanitizeSet({ ...draft, name: $("#setName").value || "Kendi setim" });
    if (!set || !set.cards.length) return toast("Kaydedilecek kart yok.");
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([JSON.stringify(set)], { type: "application/json" }));
    a.download = `kimmis-set-${set.name.toLocaleLowerCase("tr").replace(/[^a-z0-9çğıöşü]+/g, "-")}.json`;
    a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  };
  $("#setImport").addEventListener("change", async (e) => {
    const f = e.target.files[0]; e.target.value = "";
    if (!f) return;
    try {
      const set = sanitizeSet(JSON.parse(await f.text()));
      if (!set || !set.cards.length) throw 0;
      // Dosyadan yüklenen set her zaman yeni bir set olarak eklenir
      const keep = draft && draft.saved && loadMySets().length >= MAX_MY_SETS;
      draft = { ...set, id: keep ? draft.id : newSetId(), rev: 0, saved: keep, cards: set.cards.map((c) => ({ ...c })) };
      $("#setName").value = set.name;
      if (!keep) { $("#setTitle").textContent = "Yeni set"; $("#setDelete").hidden = true; }
      renderDraft();
      toast(`📥 ${set.cards.length} kart yüklendi.`);
    } catch { toast("Bu dosya bir Kimmiş? kart seti değil."); }
  });

  $("#timerSeg").addEventListener("click", (e) => {
    const b = e.target.closest("[data-sec]");
    if (b && C.isHost) intent({ t: "setTimer", sec: Number(b.dataset.sec) });
  });
  $("#voiceSeg").addEventListener("click", (e) => {
    const b = e.target.closest("[data-mode]");
    if (b && C.isHost) intent({ t: "setVoiceMode", mode: b.dataset.mode });
  });
  $("#discussSeg").addEventListener("click", (e) => {
    const b = e.target.closest("[data-sec]");
    if (b && C.isHost) intent({ t: "setTimer", kind: "discuss", sec: Number(b.dataset.sec) });
  });
  $("#lobbyWaiting").addEventListener("click", (e) => {
    const t = e.target.closest("[data-join]")?.dataset.join;
    if (t) intent({ t: "setTeam", team: t });
  });
  $("#copyBtn").onclick = async () => {
    // Sadece oda kodu kopyalanır; bağlantı "Daveti Paylaş"ta gönderilir
    const t = C.code;
    try { await navigator.clipboard.writeText(t); toast(`Oda kodu kopyalandı: ${t}`); }
    catch { await dialog({ title: "Oda kodu", text: "Kodu kopyalayıp arkadaşlarına gönder.", input: t, ok: "Tamam", cancel: null }); }
  };
  $("#shareBtn").onclick = async () => {
    if (nativeShare(inviteText())) return;
    if (navigator.share) { try { await navigator.share({ title: "Kimmiş?", text: inviteText() }); } catch {} }
    else {
      // Paylaşım menüsü yoksa daveti (bağlantıyla birlikte) panoya kopyala
      const t = inviteText();
      try { await navigator.clipboard.writeText(t); toast("Davet kopyalandı!"); }
      catch { await dialog({ title: "Davet", text: "Aşağıdakini kopyalayıp arkadaşlarına gönder.", input: t, ok: "Tamam", cancel: null }); }
    }
  };

  $("#chatForm").addEventListener("submit", sendChat);
  $("#askBtn").onclick = () => ask();
  $("#scopeBtn").onclick = () => {
    C.scope = C.scope === "team" ? "all" : "team";
    toast(C.scope === "team" ? "🔒 Mesajların sadece takımına gidecek." : "👥 Mesajların herkese gidecek.");
    render();
  };
  // Soru kutusu: uzun soru 3 satıra kadar büyür, Enter gönderir
  const fitAsk = (el) => { el.style.height = "auto"; el.style.height = Math.min(el.scrollHeight + 2, 92) + "px"; };
  $("#status").addEventListener("input", (e) => { if (e.target.id === "askInput") fitAsk(e.target); });
  $("#status").addEventListener("keydown", (e) => {
    if (e.target.id !== "askInput" || e.key !== "Enter" || e.shiftKey || e.isComposing) return;
    e.preventDefault();
    e.target.form?.requestSubmit();
  });
  $("#status").addEventListener("submit", (e) => {
    if (!e.target.matches("[data-askform]")) return;
    e.preventDefault();
    ask($("#askInput"));
  });
  $("#guessBtn").onclick = toggleGuess;

  $("#resetBtn").onclick = () => { if (v()) { v().myDown.length = 0; renderBoard(); intent({ t: "resetDown" }); } };
  window.addEventListener("resize", () => { if (oppCols() !== lastCols && v()?.board.length) renderOppBoard(); });
  $("#board").addEventListener("click", (e) => {
    const c = e.target.closest(".card");
    if (c) cardClick(c.dataset.id);
  });
  $("#status").addEventListener("click", (e) => {
    const a = e.target.closest("[data-act]")?.dataset.act;
    if (a === "yes") answer(true);
    else if (a === "no") answer(false);
    else if (a === "newRound") intent({ t: "newRound" });
    else if (a === "toLobby") intent({ t: "toLobby" });

    else if (a === "endDiscuss") intent({ t: "endDiscuss" });
    else if (a === "voiceAsk") voiceAsk();
    else if (a === "dictate") dictate();
    else if (a === "dice") suggestQuestion();
    else if (a === "random") { const b = v().board; intent({ t: "vote", id: b[Math.floor(Math.random() * b.length)] }); }
    else if (a === "result") showResult();
    else if (a === "leave") confirmLeave();
  });
  document.querySelectorAll(".tab").forEach((b) => (b.onclick = () => {
    activeTab = b.dataset.tab;
    if (activeTab === "chat") unread = 0;
    render();
    if (activeTab === "chat") $("#messages").scrollTop = $("#messages").scrollHeight;
  }));
  $("#rematchBtn").onclick = () => intent({ t: "newRound" });
  $("#teamsBtn").onclick = () => intent({ t: "toLobby" });
  $("#closeModalBtn").onclick = () => ($("#modal").hidden = true);
  $("#leaveBtn").onclick = confirmLeave;
  $("#exitBtn").onclick = () => confirmLeave(true);
  // Telefonda oyuncular paneli açılır/kapanır (yer kazanmak için varsayılan kapalı)
  $("#hudToggle").onclick = () => {
    const hud = $(".hud"), open = !hud.classList.contains("open");
    hud.classList.toggle("open", open);
    $("#hudToggle").setAttribute("aria-expanded", String(open));
    $("#hudToggle").title = open ? "Oyuncuları gizle" : "Oyuncuları göster";
  };
  $("#mySecretBtn").onclick = () => {
    const id = v()?.mySecret;
    if (!id) return;
    setPhoto($("#secretBig"), id);
    $("#secretBigName").textContent = BY_ID[id].full;
    $("#secretModal").hidden = false;
  };
  $("#secretModal").addEventListener("click", (e) => {
    if (e.target === e.currentTarget || e.target.matches("[data-close]")) e.currentTarget.hidden = true;
  });

  // Telefon arka plandan dönünce bağlantıyı tazele
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState !== "visible" || !peer) return;
    if (peer.disconnected && !peer.destroyed) { try { peer.reconnect(); } catch {} }
    if (!C.isHost && C.code && (!hostConn || !hostConn.open)) connectToHost();
  });
  window.addEventListener("beforeunload", saveSession);

  // ---------- Giriş ekranı: profil, sekmeler, ayarlar, tema, ses ----------
  const store = {
    get(k, d) { try { const v = localStorage.getItem(k); return v == null ? d : v; } catch { return d; } },
    set(k, v) { try { localStorage.setItem(k, v); } catch {} },
  };
  const PROFILE = {
    avatar: AV_EMOJIS.includes(store.get("kimmis-avatar", "")) ? store.get("kimmis-avatar") : AV_EMOJIS[0],
    rounds: ROUND_OPTIONS.includes(+store.get("kimmis-rounds", 5)) ? +store.get("kimmis-rounds", 5) : 5,
    players: Math.min(MAX_PLAYERS, Math.max(2, +store.get("kimmis-players", 4) || 4)),
  };
  C.avatar = PROFILE.avatar;
  function avHTML(p) { return p && AV_EMOJIS.includes(p.avatar) ? `<span class="pav">${p.avatar}</span>` : ""; }

  // Ses efektleri (Web Audio ile üretilir, dosya gerekmez)
  let sfxOn = store.get("kimmis-sfx", "1") === "1";
  let sfxCtx = null;
  function tone(freq, type, dur, at = 0, vol = 0.08) {
    try {
      sfxCtx = sfxCtx || new (window.AudioContext || window.webkitAudioContext)();
      if (sfxCtx.state === "suspended") sfxCtx.resume();
      const t = sfxCtx.currentTime + at, o = sfxCtx.createOscillator(), g = sfxCtx.createGain();
      o.type = type; o.frequency.setValueAtTime(freq, t);
      g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
      o.connect(g); g.connect(sfxCtx.destination); o.start(t); o.stop(t + dur);
    } catch {}
  }
  function sfx(kind) {
    if (!sfxOn) return;
    const P = {
      click: [[523, "sine", 0.08]], select: [[587, "triangle", 0.12]], copy: [[880, "sine", 0.15]],
      error: [[220, "sawtooth", 0.2]],
      deal: [[440, "triangle", 0.06], [523, "triangle", 0.06, 0.08], [659, "triangle", 0.06, 0.16], [784, "triangle", 0.1, 0.24]], go: [[659, "sine", 0.12], [784, "sine", 0.2, 0.1]],
      turn: [[523, "triangle", 0.12], [784, "triangle", 0.2, 0.12]], question: [[660, "sine", 0.12], [880, "sine", 0.18, 0.12]],
      yes: [[784, "sine", 0.18]], no: [[262, "triangle", 0.25]],
      arrive: [[659, "sine", 0.14], [880, "sine", 0.14, 0.13], [1175, "sine", 0.3, 0.26]],
      win: [[523, "triangle", 0.15], [659, "triangle", 0.15, 0.12], [784, "triangle", 0.15, 0.24], [1047, "triangle", 0.35, 0.36]],
      lose: [[392, "sine", 0.2], [330, "sine", 0.2, 0.18], [262, "sine", 0.4, 0.36]],
    }[kind] || [];
    for (const [f, ty, d, at] of P) tone(f, ty, d, at || 0);
  }

  function renderAvatars() {
    const list = $("#avatarList");
    list.innerHTML = AVATARS.map((a) => {
      const [c1, c2] = a.c.split(",");
      return `<button type="button" class="k2-av ${a.e === PROFILE.avatar ? "on" : ""}" data-avatar="${a.e}" style="background:linear-gradient(45deg,${c1},${c2})" aria-label="Avatar ${a.e}">${a.e}</button>`;
    }).join("");
    list.querySelector(".k2-av.on")?.scrollIntoView({ block: "nearest", inline: "center" });
  }
  function selectAvatar(e) {
    PROFILE.avatar = e; C.avatar = e; store.set("kimmis-avatar", e);
    renderAvatars(); sfx("select");
  }
  function updateCharCount() { $("#charCounter").textContent = `${$("#nameInput").value.length}/16`; }
  function renderSettings() {
    $("#roundsDisplay").textContent = `${PROFILE.rounds} Tur`;
    $("#playersDisplay").textContent = `${PROFILE.players} Kişi`;
  }
  function switchTab(tab) {
    $("#tabCreateBtn").classList.toggle("on", tab === "create");
    $("#tabJoinBtn").classList.toggle("on", tab === "join");
    $("#tabCreate").hidden = tab !== "create";
    $("#tabJoin").hidden = tab !== "join";
    setLobbyMsg("");
    sfx("click");
    if (tab === "join") $("#codeInput").focus();
  }
  function applyTheme(dark) {
    document.documentElement.dataset.theme = dark ? "dark" : "light";
    // Tarayıcının/telefonun üst çubuğu sayfanın üst rengiyle aynı olsun
    const tc = document.getElementById("themeColorMeta");
    if (tc) tc.setAttribute("content", dark ? "#0F0920" : "#F5F0FF");
    try { window.webkit?.messageHandlers?.theme?.postMessage(dark ? "dark" : "light"); } catch {}
    setIco($("#themeToggle"), dark ? "sun" : "moon");
    store.set("kimmis-theme", dark ? "dark" : "light");
  }
  // ---------- Arka plan müziği: sakin lo-fi (OpenGameArt, CC0) ----------
  // İlk dokunuşta başlar (tarayıcılar sesi kendiliğinden başlatmaya izin vermez);
  // sesli sohbet açıkken kısılır, sekme arka plana geçince durur.
  const TRACKS = ["muzik/happy-lofi-day.m4a", "muzik/since-2-am.m4a", "muzik/november-snow.m4a", "muzik/midnight-cruiser.m4a"];
  let musicOn = store.get("kimmis-music", "1") === "1", musicStarted = false;
  let trackIdx = Math.floor(Math.random() * TRACKS.length);
  const bgm = new Audio();
  bgm.preload = "none";
  const musicVol = () => (V.on ? 0.05 : 0.2);
  window.kimmisMusicVol = () => { bgm.volume = musicVol(); };
  function playMusic() {
    if (!musicOn || document.hidden) return;
    const want = new URL(TRACKS[trackIdx], location.href).href;
    if (bgm.src !== want) bgm.src = want;
    bgm.volume = musicVol();
    musicStarted = true;
    bgm.play().catch(() => {});
  }
  bgm.addEventListener("ended", () => { trackIdx = (trackIdx + 1) % TRACKS.length; playMusic(); });
  bgm.addEventListener("error", () => { trackIdx = (trackIdx + 1) % TRACKS.length; setTimeout(playMusic, 1000); });
  function renderMusicBtns() {
    document.querySelectorAll(".music-toggle").forEach((b) => {
      setIco(b, musicOn ? "music" : "music-off");
      b.setAttribute("aria-pressed", String(musicOn));
      b.title = musicOn ? "Müziği kapat" : "Müziği aç";
    });
    $("[data-sp=music]")?.setAttribute("aria-pressed", String(musicOn));
  }
  document.addEventListener("click", (e) => {
    if (e.target.closest(".music-toggle, [data-sp=music]")) {
      musicOn = !musicOn;
      store.set("kimmis-music", musicOn ? "1" : "0");
      renderMusicBtns();
      if (musicOn) playMusic(); else bgm.pause();
      return;
    }
    if (musicOn && bgm.paused) playMusic();
  }, true);
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) bgm.pause();
    else if (musicOn && musicStarted) playMusic();
  });
  renderMusicBtns();

  // =====================================================================
  //  YAYINCI MODU: Twitch / Kick sohbeti oyuna katılır
  //  help: sohbet yayıncının takımına yardım eder (evet/hayır cevabı, gizli kart, tahmin önerisi)
  //  vs:   sohbet yayıncının kartını bulmaya çalışır (3 sorudan birini oylar, !tahmin ile tahmin eder)
  // =====================================================================
  const STREAM_KEY = "kimmis-stream";
  const KICK_WS = "wss://kimmis.birileriuretiyor.com/kick/ws";
  S = { on: false, plat: "twitch", channel: "", mode: "help", ws: null, state: "off", err: "", msgs: 0, retry: 0, rt: null, vote: null, guess: new Map(), guessRound: null, discussT: null, barT: null };
  try {
    const sv = JSON.parse(store.get(STREAM_KEY, "null"));
    if (sv) { S.plat = sv.plat === "kick" ? "kick" : "twitch"; S.channel = String(sv.channel || "").slice(0, 25); S.mode = sv.mode === "vs" ? "vs" : "help"; }
  } catch {}
  const saveStream = () => store.set(STREAM_KEY, JSON.stringify({ plat: S.plat, channel: S.channel, mode: S.mode }));
  const tt = (s) => (window.kimmisT ? window.kimmisT(s) : s);
  const norm = (t) => String(t || "").toLocaleLowerCase("tr").normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/ı/g, "i")
    .replace(/[^a-z0-9 ]+/g, " ").replace(/\s+/g, " ").trim();
  function findCard(q) {
    const board = (C.isHost && H?.board?.length ? H.board : v()?.board) || [];
    const n = norm(q);
    if (n.length < 2) return null;
    let loose = null;
    for (const id of board) {
      const c = BY_ID[id];
      if (!c) continue;
      const a = norm(c.name), b = norm(c.full);
      if (n === a || n === b) return id;
      if (!loose && n.length >= 3 && (a.startsWith(n) || b.startsWith(n))) loose = id;
    }
    return loose;
  }
  const cardName = (id) => BY_ID[id]?.full || BY_ID[id]?.name || "?";

  // ---------- Sohbet bağlantısı ----------
  function streamConnect() {
    streamDisconnect(true);
    const ch = S.channel.trim().toLowerCase().replace(/^@/, "");
    if (!/^[a-z0-9_-]{2,25}$/.test(ch)) { S.state = "error"; S.err = "Kanal adı geçersiz."; renderStream(); return; }
    S.on = true; S.state = "connecting"; S.err = ""; S.msgs = 0;
    document.body.classList.add("streamer");
    let ws;
    try {
      ws = S.plat === "kick" ? new WebSocket(`${KICK_WS}?slug=${encodeURIComponent(ch)}`) : new WebSocket("wss://irc-ws.chat.twitch.tv:443");
    } catch { S.state = "error"; S.err = "Bağlanılamadı."; renderStream(); return; }
    S.ws = ws;
    ws.onopen = () => {
      if (S.plat === "twitch") {
        ws.send("CAP REQ :twitch.tv/tags");
        ws.send("PASS SCHMOOPIIE");
        ws.send(`NICK justinfan${Math.floor(10000 + Math.random() * 89999)}`);
        ws.send(`JOIN #${ch}`);
      }
    };
    ws.onmessage = (e) => {
      if (S.ws !== ws) return;
      if (S.plat === "twitch") {
        for (const line of String(e.data).split("\r\n")) {
          if (!line) continue;
          if (line.startsWith("PING")) { ws.send("PONG :tmi.twitch.tv"); continue; }
          if (/ (366|JOIN) /.test(line) && S.state !== "live") { S.state = "live"; S.retry = 0; renderStream(); }
          const m = line.match(/^(?:@(\S+) )?:([^!\s]+)!\S+ PRIVMSG #\S+ :(.*)$/);
          if (m) onChatLine(m[2], m[3]);
        }
      } else {
        let d; try { d = JSON.parse(e.data); } catch { return; }
        if (d.status === "live") { S.state = "live"; S.retry = 0; renderStream(); }
        else if (d.status === "error") { S.state = "error"; S.err = String(d.msg || "Kick bağlantısı kurulamadı.").slice(0, 120); renderStream(); }
        else if (d.u && typeof d.t === "string") onChatLine(String(d.u), d.t);
      }
    };
    ws.onclose = () => {
      if (S.ws !== ws || !S.on) return;
      S.ws = null;
      if (S.state !== "error") S.state = "connecting";
      renderStream();
      S.retry = Math.min(S.retry + 1, 6);
      S.rt = setTimeout(() => { if (S.on) streamConnect(); }, 1000 * 2 ** S.retry);
    };
    saveStream();
    renderStream();
  }
  function streamDisconnect(keepOn) {
    clearTimeout(S.rt);
    const ws = S.ws; S.ws = null;
    try { ws && ws.close(); } catch {}
    if (!keepOn) {
      S.on = false; S.state = "off";
      endVote(false);
      document.body.classList.remove("streamer");
      setStreamVs(false);
    }
    renderStream();
  }

  // ---------- Oylama ----------
  // kind: "yn" (evet/hayır), "card" (kart adı), "q" (1/2/3 soru + !tahmin)
  function startVote(kind, title, opts, sec, onEnd, hint) {
    endVote(false);
    // sec yoksa süresiz "öneri" oylaması: yayıncı karar verene kadar açık kalır
    S.vote = { kind, title, opts, hint, voters: new Map(), guess: new Map(), end: sec ? Date.now() + sec * 1000 : null, onEnd };
    if (sec) S.vote.iv = setInterval(() => { if (!S.vote) return; if (Date.now() >= S.vote.end) endVote(true); else renderBar(); }, 250);
    renderBar();
  }
  function tallyOf(map) {
    const counts = {};
    for (const k of map.values()) counts[k] = (counts[k] || 0) + 1;
    let best = [], max = 0;
    for (const [k, n] of Object.entries(counts)) { if (n > max) { max = n; best = [k]; } else if (n === max) best.push(k); }
    return { counts, max, best: best.length ? best[Math.floor(Math.random() * best.length)] : null, total: map.size };
  }
  function endVote(fire) {
    const vt = S && S.vote;
    if (!vt) return;
    clearInterval(vt.iv);
    S.vote = null;
    if (fire) { try { vt.onEnd(tallyOf(vt.voters), vt); } catch (e) { console.error(e); } }
    renderBar();
  }
  function onChatLine(user, text) {
    S.msgs++;
    const n = norm(text);
    const cmd = n.match(/^(kart|card|tahmin|guess)\s+(.+)$/) || String(text).trim().toLocaleLowerCase("tr").match(/^!(kart|card|tahmin|guess)\s+(.+)$/);
    const isGuess = cmd && /tahmin|guess/.test(cmd[1]);
    const vt = S.vote;
    if (vt) {
      if (vt.kind === "yn") {
        const k = /^(evet|e|yes|y|evt|ewet)$/.test(n) ? "yes" : /^(hayir|h|no|n|hyr|yok)$/.test(n) ? "no" : null;
        if (k) vt.voters.set(user, k);
      } else if (vt.kind === "card") {
        const id = findCard(cmd && !isGuess ? cmd[2] : n);
        if (id) vt.voters.set(user, id);
      } else if (vt.kind === "q") {
        if (/^[123]$/.test(n)) vt.voters.set(user, n);
        else if (isGuess) { const id = findCard(cmd[2]); if (id) vt.guess.set(user, id); }
      }
    }
    if (isGuess && S.mode === "help") { const id = findCard(cmd[2]); if (id) S.guess.set(user, id); }
    clearTimeout(S.barT); S.barT = setTimeout(renderBar, 120);
  }

  // ---------- Mod 1: sohbet takıma yardım eder (her oyuncuda çalışabilir) ----------
  function streamOnView(prev, nv) {
    if (!S || !S.on) return;
    if (nv.round !== S.guessRound) { S.guess = new Map(); S.guessRound = nv.round; }
    if (S.mode === "vs") { renderBar(); return; } // bu modda oyunu oda sahibindeki sohbet oyuncusu yürütür
    const vt = S.vote;
    // Rakip soru sordu: sohbet evet/hayır önerir, cevabı yayıncı verir
    if (nv.phase === "playing" && nv.myTeam && nv.pending && nv.pending.team !== nv.myTeam &&
      (!prev || !prev.pending || prev.pending.text !== nv.pending.text)) {
      startVote("yn", `“${nv.pending.text}”`, [{ key: "yes", label: "Evet ✅" }, { key: "no", label: "Hayır ❌" }], null, null, "Sohbete yaz: evet / hayır");
    } else if (vt?.kind === "yn" && !nv.pending) endVote(false);
    // Gizli kart: sohbet önerir, kartı yayıncı seçer
    if (nv.phase === "picking" && nv.myTeam && !nv.mySecret && (!prev || prev.phase !== "picking" || prev.round !== nv.round)) {
      startVote("card", "Sohbetin kart önerisi", [], null, null, "Sohbete yaz: !kart isim");
    } else if (vt?.kind === "card" && (nv.phase !== "picking" || nv.mySecret)) endVote(false);
    renderBar();
  }

  // ---------- Mod 2: sohbet yayıncının kartını bulur (sadece oda sahibinde) ----------
  function setStreamVs(on) {
    if (!C.isHost || !H) return;
    on = !!on;
    if (on && !H.players[BOT]) {
      if (!["lobby", "over"].includes(H.phase)) { toast("Bu mod oyun başlamadan seçilmeli."); return; }
      H.players[BOT] = { name: window.KIMMIS_LANG === "en" ? "Chat 💬" : "Sohbet 💬", team: null, online: true, avatar: null, bot: true };
      H.order.push(BOT);
      H.streamVs = true;
      hostSys("💬 Yayıncı modu: sohbet, yayıncının kartını bulmaya çalışacak!");
      broadcast();
    } else if (!on && H.players[BOT]) {
      H.streamVs = false;
      removePlayer(BOT, null);
      broadcast();
    }
  }
  function pick3() {
    const list = window.KIMMIS_QUESTIONS?.[window.KIMMIS_LANG === "en" ? "en" : "tr"] || [];
    const idx = list.map((_, i) => i).sort(() => Math.random() - 0.5).slice(0, 3);
    return idx.map((i) => list[i]);
  }
  function streamHostSoon() { if (S && S.on && S.mode === "vs" && C.isHost && H?.players?.[BOT]) setTimeout(streamHost, 0); }
  function streamHost() {
    const p = H?.players?.[BOT];
    if (!p || !p.team || !S.on) return;
    p.online = true;
    const t = p.team;
    if (H.phase !== "playing") { if (S.vote?.kind === "q") endVote(false); return; }
    if (H.turn !== t || H.pending) return;
    if (H.stage === "discuss") {
      if (!S.discussT) S.discussT = setTimeout(() => {
        S.discussT = null;
        if (H.phase === "playing" && H.turn === t && H.stage === "discuss") hostHandle(BOT, { t: "endDiscuss" });
      }, 5000);
      return;
    }
    if (S.vote?.kind === "q") return;
    const qs = pick3();
    if (!qs.length) return;
    startVote("q", "Sohbetin sorusu", qs.map((q, i) => ({ key: String(i + 1), label: q })), 25, (r, vt) => {
      if (H.phase !== "playing" || H.turn !== t || H.pending || H.stage === "discuss") return;
      const g = tallyOf(vt.guess);
      if (g.best && g.max >= Math.max(2, r.max)) { hostHandle(BOT, { t: "guess", id: g.best }); return; }
      const i = r.best ? Number(r.best) - 1 : Math.floor(Math.random() * qs.length);
      hostHandle(BOT, { t: "ask", text: qs[i] });
    }, "Sohbete yaz: 1 / 2 / 3 · tahmin için !tahmin isim");
  }

  // ---------- Ekran ----------
  function renderBar() {
    const el = $("#streamBar");
    if (!el) return;
    const vt = S.on ? S.vote : null;
    const vw = v();
    let html = "";
    if (vt) {
      const left = vt.end ? Math.max(0, Math.ceil((vt.end - Date.now()) / 1000)) : null;
      const r = tallyOf(vt.voters);
      let rows = "";
      if (vt.kind === "card") {
        // Takımın kartı yayında zaten görünür; burada sadece oy sayısı ve öne çıkanlar
        const top = Object.entries(r.counts).sort((a, b) => b[1] - a[1]).slice(0, 3);
        rows = top.map(([id, c]) => bar(cardName(id), c, r.total)).join("") || `<p class="sb-empty">${esc(tt("Henüz oy yok"))}</p>`;
      } else {
        rows = vt.opts.map((o) => bar(`${vt.kind === "q" ? o.key + ". " : ""}${tt(o.label)}`, r.counts[o.key] || 0, r.total)).join("");
        if (vt.kind === "q") {
          const g = tallyOf(vt.guess);
          if (g.best) rows += `<p class="sb-guess">🎯 ${esc(tt("Tahmin"))}: <b>${esc(cardName(g.best))}</b> · ${g.max} ${esc(tt("oy"))}</p>`;
        }
      }
      html = `<div class="sb-head"><b>${esc(tt(vt.title))}</b>${left != null ? `<span class="sb-time">⏱ ${left}</span>` : `<span class="sb-tag">${esc(tt("öneri"))}</span>`}</div>${rows}` +
        `<p class="sb-hint">${esc(tt(vt.hint || ""))} · ${r.total} ${esc(tt("oy"))}</p>`;
    } else if (S.on && S.mode === "help" && vw?.phase === "playing" && vw.turn === vw.myTeam && S.guess.size) {
      const g = tallyOf(S.guess);
      const top = Object.entries(g.counts).sort((a, b) => b[1] - a[1]).slice(0, 3);
      html = `<div class="sb-head"><b>${esc(tt("Sohbetin tahmini"))}</b></div>` + top.map(([id, c]) => bar(cardName(id), c, g.total)).join("") +
        `<p class="sb-hint">${esc(tt("Sohbete yaz: !tahmin isim"))}</p>`;
    }
    const live = S.on ? `<div class="sb-live ${S.state}">${S.state === "live" ? "🔴" : S.state === "error" ? "⚠️" : "⏳"} ${esc(S.plat === "kick" ? "Kick" : "Twitch")} · ${esc(S.channel)}${S.state === "live" ? ` · ${S.msgs}` : ""}</div>` : "";
    el.hidden = !S.on || !$("#lobby").hidden && !vt;
    el.innerHTML = live + (html ? `<div class="sb-card">${html}</div>` : "");
    function bar(label, n, total) {
      const pct = total ? Math.round((n / total) * 100) : 0;
      return `<div class="sb-row"><span class="sb-l">${esc(label)}</span><span class="sb-n">${n}</span><i style="width:${pct}%"></i></div>`;
    }
  }
  function renderStream() {
    const m = $("#streamModal");
    if (!m) return;
    m.querySelectorAll("[data-plat]").forEach((b) => b.classList.toggle("on", b.dataset.plat === S.plat));
    m.querySelectorAll("[data-smode]").forEach((b) => b.classList.toggle("on", b.dataset.smode === S.mode));
    const vsOk = !C.code || (C.isHost && ["lobby", "over"].includes(v()?.phase || "lobby"));
    m.querySelector('[data-smode="vs"]').disabled = !vsOk && S.mode !== "vs";
    $("#streamModeHint").textContent = tt(S.mode === "vs"
      ? "Sen bir kart seçersin, sohbet bulmaya çalışır: her sırada 3 soru çıkar, izleyiciler 1-2-3 yazar, sen cevaplarsın. İzleyiciler !tahmin isim yazarak tahmin eder. (Sadece oda sahibi, oyun başlamadan seçer.)"
      : "Arkadaşlarınla oynarken: rakip soru sorunca sohbet evet / hayır önerir, gizli kart (!kart isim) ve tahmin (!tahmin isim) önerir. Son kararı her zaman sen verirsin.");
    const st = $("#streamStatus");
    st.className = "stream-status " + S.state;
    st.textContent = tt(S.state === "live" ? "🔴 Bağlı: sohbet okunuyor" : S.state === "connecting" ? "⏳ Bağlanıyor…" : S.state === "error" ? `⚠️ ${S.err}` : "");
    $("#streamConnect").textContent = tt(S.on ? "Yeniden bağlan" : "Bağlan");
    $("#streamOff").hidden = !S.on;
    document.querySelectorAll(".stream-open").forEach((b) => b.classList.toggle("on", S.on));
    renderBar();
  }
  function openStream() {
    $("#streamChannel").value = S.channel;
    renderStream();
    $("#streamModal").hidden = false;
    closeSettings();
  }
  document.addEventListener("click", (e) => { if (e.target.closest(".stream-open")) { openStream(); sfx("click"); } });
  $("#streamModal").addEventListener("click", (e) => {
    const m = $("#streamModal");
    if (e.target === m || e.target.closest("[data-close-stream]")) { m.hidden = true; return; }
    const pb = e.target.closest("[data-plat]");
    if (pb) { S.plat = pb.dataset.plat; saveStream(); renderStream(); return; }
    const sb = e.target.closest("[data-smode]");
    if (sb && !sb.disabled) { S.mode = sb.dataset.smode; saveStream(); if (S.on) { endVote(false); setStreamVs(S.mode === "vs"); } renderStream(); return; }
  });
  $("#streamChannel").addEventListener("input", (e) => { S.channel = e.target.value.trim(); saveStream(); });
  $("#streamConnect").onclick = () => {
    S.channel = $("#streamChannel").value.trim();
    streamConnect();
    if (S.mode === "vs") setStreamVs(true);
    sfx("click");
  };
  $("#streamOff").onclick = () => { streamDisconnect(false); sfx("click"); };
  // Yayında oda kodu gizli; dokununca 5 sn görünür
  $("#roomCodeBig").addEventListener("click", () => {
    if (!document.body.classList.contains("streamer")) return;
    const el = $("#roomCodeBig");
    el.classList.add("peek");
    setTimeout(() => el.classList.remove("peek"), 5000);
  });
  setInterval(() => { if (S.on && !S.vote) renderBar(); }, 1000);
  // Test: sadece kendi bilgisayarında (localhost) sahte sohbet mesajı gönderilebilir
  if (location.hostname === "localhost") { window.kimmisStreamTest = (u, t) => onChatLine(u, t); window.kimmisStreamEnd = () => endVote(true); }

  // =====================================================================
  //  HERKESE AÇIK ODALAR ve ⚡ rastgele oyun
  // =====================================================================
  function announce() {
    if (!C.isHost || !H?.public || !(peer && peer.open) || !IS_WEB && !window.KIMMIS_APP) return;
    const humans = H.order.filter((x) => x !== BOT && (x === H.hostPid || H.players[x]?.online)).length;
    fetch(`${ROOMS_API}/announce`, {
      method: "POST", headers: { "Content-Type": "text/plain" }, keepalive: true,
      body: JSON.stringify({ code: H.code, set: H.cardSet?.builtin || "pop", players: humans, limit: roomLimit(), phase: H.phase, lang: window.KIMMIS_LANG === "en" ? "en" : "tr" }),
    }).catch(() => {});
  }
  function unannounce() {
    const code = H?.code || C.code;
    if (!code) return;
    fetch(`${ROOMS_API}/remove`, { method: "POST", headers: { "Content-Type": "text/plain" }, keepalive: true, body: JSON.stringify({ code }) }).catch(() => {});
  }
  setInterval(announce, 15000);
  const SET_NAMES = { pop: "TR Pop", kediler: "İstanbul Kedileri", bayraklar: "Ülkeler ve Bayraklar", kpop: "K-pop", klasik: "Klasik" };
  const PHASE_LABEL = { lobby: "Bekliyor", teams: "Takım seçiyor", leaders: "Oyunda", picking: "Oyunda", playing: "Oyunda", over: "Tur arası" };
  async function fetchRooms() {
    try {
      const r = await fetch(`${ROOMS_API}/list`, { cache: "no-store" });
      const j = await r.json();
      const lang = window.KIMMIS_LANG === "en" ? "en" : "tr";
      return (j.rooms || []).filter((x) => x.players < x.limit && x.code !== C.code)
        .sort((a, b) => (b.lang === lang) - (a.lang === lang) || (a.phase === "lobby" ? -1 : 0) - (b.phase === "lobby" ? -1 : 0) || b.players - a.players);
    } catch { return null; }
  }
  async function refreshRoomInfo() {
    if (C.code || !$("#lobby") || $("#lobby").hidden) return;
    const rooms = await fetchRooms();
    const info = $("#quickInfo");
    if (rooms == null) { info.textContent = ""; return; }
    const players = rooms.reduce((n, x) => n + x.players, 0);
    info.textContent = rooms.length ? `🌍 Şu an ${rooms.length} açık oda · ${players} oyuncu` : "🌍 Şu an açık oda yok, ilk sen kur!";
    const list = $("#roomList");
    if (!$("#tabJoin").hidden) {
      list.innerHTML = rooms.length ? `<p class="rl-title">${esc(tt("Açık odalar"))}</p>` + rooms.slice(0, 8).map((x) =>
        `<button type="button" class="rl-item" data-room="${esc(x.code)}"><span class="rl-flag">${x.lang === "en" ? "🇬🇧" : "🇹🇷"}</span>` +
        `<span class="rl-main"><b>${esc(tt(SET_NAMES[x.set] || SET_NAMES.pop))}</b><small>${esc(tt(PHASE_LABEL[x.phase] || ""))}</small></span>` +
        `<span class="rl-n">${x.players}/${x.limit}</span><span class="rl-go">${esc(tt("Katıl"))}</span></button>`).join("") : "";
    }
  }
  setInterval(refreshRoomInfo, 20000);
  setTimeout(refreshRoomInfo, 800);
  $("#tabJoinBtn").addEventListener("click", () => setTimeout(refreshRoomInfo, 50));
  $("#roomList").addEventListener("click", (e) => {
    const b = e.target.closest("[data-room]");
    if (!b) return;
    $("#codeInput").value = b.dataset.room;
    joinRoom();
  });
  $("#quickBtn").onclick = async () => {
    if (!readName()) return;
    const btn = $("#quickBtn");
    btn.disabled = true; setLobbyMsg("⚡ Açık oda aranıyor…");
    const rooms = await fetchRooms();
    btn.disabled = false;
    if (rooms && rooms.length) { $("#codeInput").value = rooms[0].code; joinRoom(); return; }
    // Açık oda yok: herkese açık bir oda kur, oyuncular gelsin
    $("#publicChk").checked = true;
    createRoom();
    toast("Açık oda bulunamadı; senin için herkese açık bir oda kuruldu. Oyuncular gelince başlat!");
  };
  try { $("#publicChk").checked = store.get("kimmis-public", "0") === "1"; } catch {}
  $("#publicChk").addEventListener("change", (e) => store.set("kimmis-public", e.target.checked ? "1" : "0"));
  $("#publicSeg").addEventListener("click", (e) => {
    const b = e.target.closest("[data-pub]");
    if (b && C.isHost) intent({ t: "setPublic", on: b.dataset.pub === "1" });
  });

  // App Store rozeti: sadece web sitesinde (uygulamalarda ve Android'de gösterilmez)
  {
    const b = $("#appStoreBadge"), ua = navigator.userAgent;
    const android = /Android/i.test(ua);
    if (b && /^https?:$/.test(location.protocol) && location.hostname !== "appassets.androidplatform.net" && !window.KIMMIS_APP && !android) {
      const en = window.KIMMIS_LANG === "en";
      b.href = `https://apps.apple.com/${en ? "us" : "tr"}/app/id6839998316`;
      b.querySelector("img").src = en ? "appstore-en-us.svg" : "appstore-tr-tr.svg";
      b.querySelector("img").alt = en ? "Download on the App Store" : "App Store'dan İndirin";
      b.hidden = false;
    }
  }
  // ---------- Gelen oyuncu bildirimi ----------
  let flashT = null;
  function stopFlash() { clearInterval(flashT); flashT = null; document.title = BASE_TITLE; }
  // Oyuncu açtıysa: ses + başlık yanıp söner + (izin verdiyse) sistem bildirimi
  let notifyOn = store.get("kimmis-notify", "0") === "1";
  function notifyArrival(name) {
    if (!notifyOn) return;
    // Ses efektleri kapalı olsa da bu bildirim sesi çalar (oyuncu özellikle açtı)
    for (const [f, ty, d, at] of [[659, "sine", 0.14], [880, "sine", 0.14, 0.13], [1175, "sine", 0.3, 0.26]]) tone(f, ty, d, at, 0.12);
    buzz([60, 50, 60]);
    if (!document.hidden) { toast(`🔔 ${name} odaya geldi!`); return; }
    const msg = tt("🔔 Rakip geldi!");
    let on = false;
    clearInterval(flashT);
    flashT = setInterval(() => { on = !on; document.title = on ? msg : BASE_TITLE; }, 1000);
    document.title = msg;
    try { if (window.Notification && Notification.permission === "granted") new Notification(msg, { body: `${name} · Kimmiş?`, icon: "icon-192.png", tag: "kimmis-arrive" }); } catch {}
  }
  function renderNotify() { $("#notifyChk").checked = notifyOn; $("#notifyRow").classList.toggle("on", notifyOn); }
  $("#notifyChk").addEventListener("change", async (e) => {
    notifyOn = e.target.checked;
    store.set("kimmis-notify", notifyOn ? "1" : "0");
    renderNotify();
    if (notifyOn) {
      tone(880, "sine", 0.15, 0, 0.1); // ses iznini şimdiden aç (tarayıcılar ilk dokunuşta izin verir)
      try { if (window.Notification && Notification.permission === "default") await Notification.requestPermission(); } catch {}
      toast("🔔 Tamam! Biri gelince haber vereceğiz.");
    }
  });
  renderNotify();
  document.addEventListener("visibilitychange", () => { if (!document.hidden && flashT) stopFlash(); });
  window.addEventListener("focus", () => { if (flashT) stopFlash(); });
  function renderSfxBtn() { setIco($("#sfxToggle"), sfxOn ? "vol" : "mute"); $("[data-sp=sfx]")?.setAttribute("aria-pressed", String(sfxOn)); }
  // Oyun içi ayarlar: müzik, ses efektleri, karanlık mod
  const spop = $("#settingsPop");
  function closeSettings() {
    spop.hidden = true;
    document.querySelectorAll(".settings-btn").forEach((b) => b.setAttribute("aria-expanded", "false"));
  }
  function openSettings(btn) {
    const r = btn.getBoundingClientRect();
    spop.style.top = Math.round(r.bottom + 8) + "px";
    spop.style.right = Math.max(8, Math.round(window.innerWidth - r.right)) + "px";
    $("[data-sp=theme]").setAttribute("aria-pressed", String(document.documentElement.dataset.theme === "dark"));
    spop.hidden = false;
    btn.setAttribute("aria-expanded", "true");
  }
  document.addEventListener("click", (e) => {
    const btn = e.target.closest(".settings-btn");
    if (btn) { if (spop.hidden) openSettings(btn); else closeSettings(); sfx("click"); return; }
    const row = e.target.closest("[data-sp]");
    if (row) {
      if (row.dataset.sp === "sfx") toggleSfx();
      else if (row.dataset.sp === "theme") { toggleTheme(); row.setAttribute("aria-pressed", String(document.documentElement.dataset.theme === "dark")); }
      return;
    }
    if (!spop.hidden && !e.target.closest("#settingsPop")) closeSettings();
  });
  document.addEventListener("keydown", (e) => { if (e.key === "Escape" && !spop.hidden) closeSettings(); });
  window.addEventListener("resize", closeSettings);

  $("#avatarList").addEventListener("click", (e) => { const b = e.target.closest("[data-avatar]"); if (b) selectAvatar(b.dataset.avatar); });
  document.querySelectorAll("[data-av]").forEach((b) => (b.onclick = () => {
    const i = AV_EMOJIS.indexOf(PROFILE.avatar);
    selectAvatar(AV_EMOJIS[(i + Number(b.dataset.av) + AV_EMOJIS.length) % AV_EMOJIS.length]);
  }));
  $("#nameInput").addEventListener("input", updateCharCount);
  $("#randNameBtn").onclick = () => {
    $("#nameInput").value = RANDOM_NAMES[Math.floor(Math.random() * RANDOM_NAMES.length)] + Math.floor(Math.random() * 99);
    updateCharCount(); sfx("select");
  };
  $("#tabCreateBtn").onclick = () => switchTab("create");
  $("#tabJoinBtn").onclick = () => switchTab("join");
  document.querySelectorAll("[data-step]").forEach((b) => (b.onclick = () => {
    const d = Number(b.dataset.d);
    if (b.dataset.step === "rounds") {
      const i = ROUND_OPTIONS.indexOf(PROFILE.rounds);
      PROFILE.rounds = ROUND_OPTIONS[Math.min(ROUND_OPTIONS.length - 1, Math.max(0, i + d))];
      store.set("kimmis-rounds", PROFILE.rounds);
    } else {
      PROFILE.players = Math.min(MAX_PLAYERS, Math.max(2, PROFILE.players + d));
      store.set("kimmis-players", PROFILE.players);
    }
    renderSettings(); sfx("click");
  }));
  $("#codeInput").addEventListener("input", (e) => { e.target.value = e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 5); });
  function toggleTheme() { applyTheme(document.documentElement.dataset.theme !== "dark"); sfx("click"); }
  function toggleSfx() { sfxOn = !sfxOn; store.set("kimmis-sfx", sfxOn ? "1" : "0"); renderSfxBtn(); sfx("click"); }
  $("#themeToggle").onclick = toggleTheme;
  $("#sfxToggle").onclick = toggleSfx;
  $("#howBtn").onclick = () => { $("#howModal").hidden = false; sfx("click"); };
  $("#howModal").addEventListener("click", (e) => {
    if (e.target === e.currentTarget || e.target.closest("[data-close-how]")) $("#howModal").hidden = true;
  });

  renderAvatars();
  renderSettings();
  applyTheme(store.get("kimmis-theme", "light") === "dark");
  renderSfxBtn();

  // ---------- Başlangıç ----------
  try { $("#nameInput").value = localStorage.getItem("kimmis-name") || ""; } catch {}
  updateCharCount();
  if (new URLSearchParams(location.search).get("oda")) switchTab("join");
  const urlCode = new URLSearchParams(location.search).get("oda");
  if (urlCode) $("#codeInput").value = urlCode.toUpperCase().slice(0, 5);

  let saved = null, savedHost = null;
  try {
    saved = JSON.parse(sessionStorage.getItem(SESSION_KEY) || "null");
    savedHost = JSON.parse(sessionStorage.getItem(HOST_KEY) || "null");
  } catch {}
  if (saved && saved.code) {
    // Sayfa yenilendi: kaldığın yerden devam et
    C.name = saved.name || "";
    everConnected = true;
    if (saved.isHost && savedHost && savedHost.code === saved.code) {
      H = savedHost;
      if (H.cardSet) registerSet(H.cardSet);
      if (H.phase === "playing") { if (H.pending) startAnswerClock(); else if (H.stage === "discuss") beginDiscuss(); else startTurnClock(); }
      if (H.phase === "picking") startPickClock();
      if (H.phase === "leaders") H.leaderDeadline = Date.now() + LEAD_SEC * 1000;
      C.chat = H.chat.filter((e) => e.scope === "all" || e.scope === H.players[PID]?.team);
      startHost(saved.code, true);
    } else if (!saved.isHost) {
      startGuest(saved.code, true);
    }
  } else if (urlCode) {
    setLobbyMsg($("#nameInput").value ? "Davet bağlantısı algılandı — “Katıl”a bas." : "Arkadaşının odasına katılmak için adını yaz ve “Katıl”a bas.");
  }
  if (typeof Peer === "undefined") setLobbyMsg("Bağlantı kütüphanesi yüklenemedi. İnternetini kontrol et.");

  render();
  // Mağaza uygulamasında ünlü fotoğrafları kullanılmaz: kartlar isim kartı olarak görünür
  // Ünlü fotoğrafları kullanılmıyor (telif ve kişilik hakları); Pop seti plaklı isim kartlarıyla oynanır (bkz. vinylHTML).
})();
