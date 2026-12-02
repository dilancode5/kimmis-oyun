// Hazır kart setleri. Bütün görseller bu dosyada kodla çizilir (SVG):
// dışarıdan fotoğraf ya da çizim kullanılmaz, telif sorunu yoktur.
(function () {
  "use strict";
  const W = 300, H = 400;
  const svg = (bg, body) =>
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}">` +
    `<rect width="${W}" height="${H}" fill="${bg}"/>` +
    `<circle cx="150" cy="170" r="150" fill="#fff" opacity=".35"/>` + body + `</svg>`;

  // ---------------------------------------------------------------
  // KEDİ ÇİZİCİ
  // ---------------------------------------------------------------
  const INK = "#2b1d3a";
  const FUR = {
    tekir: ["#a08f7c", "#6b5a4a"], sarman: ["#f2a65a", "#d27a2c"], siyah: ["#2e2b35", null], beyaz: ["#f7f4ef", null],
    gri: ["#9097a2", null], krem: ["#f1dcb8", "#dcbf91"], ucrenk: ["#f7f4ef", null], frak: ["#2e2b35", null], inek: ["#f7f4ef", null], gritekir: ["#9a9fa8", "#6c7280"],
  };
  const EYE = { sari: "#f4c430", yesil: "#7bc96f", mavi: "#6fb7ff", turuncu: "#f39c38" };
  function cat(c) {
    const [base, stripe] = FUR[c.fur];
    const ink = c.fur === "siyah" || c.fur === "frak" ? "#f0eaff" : INK;
    let s = "";
    // gövde ve kuyruk
    s += `<path d="M232 380 Q290 340 262 280 Q250 262 240 278 Q262 330 214 356Z" fill="${base}"/>`;
    s += `<ellipse cx="150" cy="330" rx="92" ry="84" fill="${base}"/>`;
    if (c.fur === "frak") s += `<ellipse cx="150" cy="330" rx="44" ry="66" fill="#f7f4ef"/>`;
    if (c.fur === "ucrenk") s += `<ellipse cx="96" cy="318" rx="34" ry="40" fill="#e98b3a"/><ellipse cx="202" cy="352" rx="32" ry="30" fill="#2e2b35"/>`;
    if (c.fur === "inek") s += `<ellipse cx="200" cy="312" rx="34" ry="28" fill="#2e2b35"/><ellipse cx="104" cy="366" rx="24" ry="20" fill="#2e2b35"/>`;
    if (stripe) s += [[82, 300], [92, 336], [210, 300], [206, 338]].map(([x, y]) => `<path d="M${x} ${y} q${x < 150 ? 22 : -22} -6 ${x < 150 ? 34 : -34} 6" stroke="${stripe}" stroke-width="9" fill="none" stroke-linecap="round"/>`).join("");
    // kulaklar
    const earL = c.kulak ? `M84 150 L90 102 L106 96 L134 118Z` : `M84 150 L94 78 L134 118Z`;
    s += `<path d="${earL}" fill="${base}"/><path d="M216 150 L206 78 L166 118Z" fill="${base}"/>`;
    s += `<path d="${c.kulak ? "M96 140 L99 110 L106 108 L124 122Z" : "M96 140 L100 98 L124 122Z"}" fill="#ffb3c6"/><path d="M204 140 L200 98 L176 122Z" fill="#ffb3c6"/>`;
    // kafa
    s += `<ellipse cx="150" cy="186" rx="84" ry="72" fill="${base}"/>`;
    if (c.fur === "ucrenk") s += `<path d="M150 118 Q100 120 76 176 Q110 170 140 130Z" fill="#e98b3a"/><path d="M150 118 Q200 120 224 176 Q190 170 160 130Z" fill="#2e2b35"/>`;
    if (c.fur === "frak") s += `<path d="M150 170 Q110 196 118 236 Q150 252 182 236 Q190 196 150 170Z" fill="#f7f4ef"/>`;
    if (c.fur === "inek") s += `<ellipse cx="196" cy="156" rx="30" ry="24" fill="#2e2b35"/>`;
    if (stripe) s += `<path d="M138 120 L140 146 M150 116 L150 146 M162 120 L160 146" stroke="${stripe}" stroke-width="7" stroke-linecap="round"/><path d="M72 186 L96 190 M74 204 L98 204 M228 186 L204 190 M226 204 L202 204" stroke="${stripe}" stroke-width="6" stroke-linecap="round"/>`;
    // gözler
    const e1 = EYE[c.goz] || EYE.sari, e2 = EYE[c.goz2 || c.goz] || e1;
    const eye = (x, col) => `<ellipse cx="${x}" cy="188" rx="15" ry="13" fill="${col}"/><ellipse cx="${x}" cy="188" rx="4.5" ry="11" fill="#1b1622"/><circle cx="${x + 5}" cy="183" r="3" fill="#fff"/>`;
    s += c.kirpik ? `<path d="M108 190 Q122 180 136 190" stroke="${ink}" stroke-width="5" stroke-linecap="round" fill="none"/>` : eye(122, e1);
    s += eye(178, e2);
    // burun, ağız, bıyık
    s += `<path d="M142 212 L158 212 L150 222Z" fill="#ff8fab"/>`;
    s += `<path d="M150 222 Q144 232 136 228 M150 222 Q156 232 164 228" stroke="${ink}" stroke-width="3.5" fill="none" stroke-linecap="round"/>`;
    if (c.dil) s += `<path d="M146 230 Q150 244 154 230Z" fill="#ff6f91"/>`;
    s += `<path d="M120 214 L76 206 M120 222 L78 226 M180 214 L224 206 M180 222 L222 226" stroke="${ink}" stroke-width="2.5" opacity=".7"/>`;
    if (c.ben) s += `<circle cx="160" cy="210" r="5" fill="#2e2b35"/>`;
    // aksesuar
    if (c.tasma) s += `<path d="M90 246 Q150 278 210 246 L212 258 Q150 292 88 258Z" fill="${c.tasma}"/>` + (c.zil ? `<circle cx="150" cy="282" r="10" fill="#f4c430"/><path d="M144 284 L156 284" stroke="#c9a227" stroke-width="2"/>` : "");
    if (c.fiyonk) s += `<g transform="translate(206 112)"><path d="M0 0 L-22 -14 L-22 14Z M0 0 L22 -14 L22 14Z" fill="${c.fiyonk}"/><circle r="6" fill="${c.fiyonk}"/></g>`;
    if (c.papyon) s += `<g transform="translate(150 268)"><path d="M0 0 L-20 -12 L-20 12Z M0 0 L20 -12 L20 12Z" fill="${c.papyon}"/><circle r="5" fill="${c.papyon}"/></g>`;
    return svg(c.bg || "#e7f1ff", s);
  }

  // ---------------------------------------------------------------
  // BAYRAK ÇİZİCİ (bayraklar kamu malıdır; burada sade biçimde yeniden çizilir)
  // ---------------------------------------------------------------
  const FX = 46, FY = 118, FW = 224, FH = 150;
  const hs = (cols) => cols.map((c, i) => `<rect x="${FX}" y="${FY + (FH / cols.length) * i}" width="${FW}" height="${FH / cols.length + 0.5}" fill="${c}"/>`).join("");
  const vs = (cols) => cols.map((c, i) => `<rect x="${FX + (FW / cols.length) * i}" y="${FY}" width="${FW / cols.length + 0.5}" height="${FH}" fill="${c}"/>`).join("");
  const nordic = (bg, cross, inner) => `<rect x="${FX}" y="${FY}" width="${FW}" height="${FH}" fill="${bg}"/><rect x="${FX + 62}" y="${FY}" width="${inner ? 34 : 26}" height="${FH}" fill="${cross}"/><rect x="${FX}" y="${FY + 62}" width="${FW}" height="${inner ? 30 : 26}" fill="${cross}"/>` +
    (inner ? `<rect x="${FX + 70}" y="${FY}" width="18" height="${FH}" fill="${inner}"/><rect x="${FX}" y="${FY + 68}" width="${FW}" height="18" fill="${inner}"/>` : "");
  const crescent = (cx, cy, r, bg, col) => `<circle cx="${cx}" cy="${cy}" r="${r}" fill="${col}"/><circle cx="${cx + r * 0.25}" cy="${cy}" r="${r * 0.8}" fill="${bg}"/>`;
  const star5 = (cx, cy, r, col, rot = -90) => {
    let d = "";
    for (let i = 0; i < 10; i++) { const a = ((rot + i * 36) * Math.PI) / 180, rr = i % 2 ? r * 0.4 : r; d += `${i ? "L" : "M"}${(cx + Math.cos(a) * rr).toFixed(1)} ${(cy + Math.sin(a) * rr).toFixed(1)} `; }
    return `<path d="${d}Z" fill="${col}"/>`;
  };
  const star8 = (cx, cy, r, col) => {
    let d = "";
    for (let i = 0; i < 16; i++) { const a = (i * 22.5 * Math.PI) / 180, rr = i % 2 ? r * 0.55 : r; d += `${i ? "L" : "M"}${(cx + Math.cos(a) * rr).toFixed(1)} ${(cy + Math.sin(a) * rr).toFixed(1)} `; }
    return `<path d="${d}Z" fill="${col}"/>`;
  };
  const FLAGS = {
    tr: () => `<rect x="${FX}" y="${FY}" width="${FW}" height="${FH}" fill="#e30a17"/>` + crescent(FX + 86, FY + 75, 38, "#e30a17", "#fff") + star5(FX + 136, FY + 75, 19, "#fff", 180),
    az: () => hs(["#00b5e2", "#ef3340", "#509e2f"]) + crescent(FX + 106, FY + 75, 20, "#ef3340", "#fff") + star8(FX + 132, FY + 75, 9, "#fff"),
    jp: () => `<rect x="${FX}" y="${FY}" width="${FW}" height="${FH}" fill="#fff"/><circle cx="${FX + FW / 2}" cy="${FY + FH / 2}" r="45" fill="#bc002d"/>`,
    fr: () => vs(["#0055a4", "#fff", "#ef4135"]),
    it: () => vs(["#009246", "#fff", "#ce2b37"]),
    ie: () => vs(["#169b62", "#fff", "#ff883e"]),
    de: () => hs(["#000", "#dd0000", "#ffce00"]),
    ru: () => hs(["#fff", "#0039a6", "#d52b1e"]),
    nl: () => hs(["#ae1c28", "#fff", "#21468b"]),
    ua: () => hs(["#0057b7", "#ffd700"]),
    pl: () => hs(["#fff", "#dc143c"]),
    gr: () => hs(["#0d5eaf", "#fff", "#0d5eaf", "#fff", "#0d5eaf", "#fff", "#0d5eaf", "#fff", "#0d5eaf"]) +
      `<rect x="${FX}" y="${FY}" width="${FH * 5 / 9}" height="${FH * 5 / 9}" fill="#0d5eaf"/><rect x="${FX + FH * 2 / 9}" y="${FY}" width="${FH / 9}" height="${FH * 5 / 9}" fill="#fff"/><rect x="${FX}" y="${FY + FH * 2 / 9}" width="${FH * 5 / 9}" height="${FH / 9}" fill="#fff"/>`,
    se: () => nordic("#006aa7", "#fecc00"),
    fi: () => nordic("#fff", "#002f6c"),
    no: () => nordic("#ba0c2f", "#fff", "#00205b"),
    ch: () => `<rect x="${FX}" y="${FY}" width="${FH}" height="${FH}" fill="#da291c"/><rect x="${FX + FH / 2 - 15}" y="${FY + 30}" width="30" height="90" fill="#fff"/><rect x="${FX + FH / 2 - 45}" y="${FY + FH / 2 - 15}" width="90" height="30" fill="#fff"/>`,
    ca: () => vs(["#d80621", "#fff", "#fff", "#d80621"]) +
      `<path d="M158 150 L164 162 L172 156 L170 176 L182 168 L186 176 L198 172 L192 186 L198 190 L176 206 L178 214 L161 211 L161 232 L155 232 L155 211 L138 214 L140 206 L118 190 L124 186 L118 172 L130 176 L134 168 L146 176 L144 156 L152 162Z" fill="#d80621"/>`,
    br: () => `<rect x="${FX}" y="${FY}" width="${FW}" height="${FH}" fill="#009b3a"/><path d="M${FX + 20} ${FY + 75} L${FX + 112} ${FY + 16} L${FX + 204} ${FY + 75} L${FX + 112} ${FY + 134}Z" fill="#fedf00"/><circle cx="${FX + 112}" cy="${FY + 75}" r="38" fill="#002776"/><path d="M${FX + 76} ${FY + 68} Q${FX + 112} ${FY + 58} ${FX + 148} ${FY + 84}" stroke="#fff" stroke-width="7" fill="none"/>`,
    in: () => hs(["#ff9933", "#fff", "#138808"]) + `<circle cx="${FX + FW / 2}" cy="${FY + FH / 2}" r="21" fill="none" stroke="#000080" stroke-width="4"/>` +
      Array.from({ length: 12 }, (_, i) => `<path d="M${FX + FW / 2} ${FY + FH / 2} L${(FX + FW / 2 + Math.cos(i * Math.PI / 6) * 20).toFixed(1)} ${(FY + FH / 2 + Math.sin(i * Math.PI / 6) * 20).toFixed(1)}" stroke="#000080" stroke-width="2"/>`).join(""),
    cn: () => `<rect x="${FX}" y="${FY}" width="${FW}" height="${FH}" fill="#de2910"/>` + star5(FX + 38, FY + 38, 22, "#ffde00") +
      [[74, 16], [88, 30], [88, 50], [74, 64]].map(([x, y]) => star5(FX + x, FY + y, 7, "#ffde00")).join(""),
    us: () => hs(Array.from({ length: 13 }, (_, i) => (i % 2 ? "#fff" : "#b22234"))) + `<rect x="${FX}" y="${FY}" width="${FW * 0.4}" height="${FH * 7 / 13}" fill="#3c3b6e"/>` +
      Array.from({ length: 20 }, (_, i) => `<circle cx="${FX + 10 + (i % 5) * 16 + (Math.floor(i / 5) % 2) * 8}" cy="${FY + 10 + Math.floor(i / 5) * 17}" r="3.2" fill="#fff"/>`).join(""),
    gb: () => `<rect x="${FX}" y="${FY}" width="${FW}" height="${FH}" fill="#012169"/><path d="M${FX} ${FY} L${FX + FW} ${FY + FH} M${FX + FW} ${FY} L${FX} ${FY + FH}" stroke="#fff" stroke-width="30"/><path d="M${FX} ${FY} L${FX + FW} ${FY + FH} M${FX + FW} ${FY} L${FX} ${FY + FH}" stroke="#c8102e" stroke-width="10"/>` +
      `<rect x="${FX + FW / 2 - 25}" y="${FY}" width="50" height="${FH}" fill="#fff"/><rect x="${FX}" y="${FY + FH / 2 - 25}" width="${FW}" height="50" fill="#fff"/><rect x="${FX + FW / 2 - 15}" y="${FY}" width="30" height="${FH}" fill="#c8102e"/><rect x="${FX}" y="${FY + FH / 2 - 15}" width="${FW}" height="30" fill="#c8102e"/>`,
    pk: () => `<rect x="${FX}" y="${FY}" width="${FW}" height="${FH}" fill="#01411c"/><rect x="${FX}" y="${FY}" width="56" height="${FH}" fill="#fff"/>` + `<circle cx="${FX + 140}" cy="${FY + 75}" r="45" fill="#fff"/><circle cx="${FX + 152}" cy="${FY + 63}" r="40" fill="#01411c"/>` + star5(FX + 163, FY + 52, 13, "#fff", -45),
    bd: () => `<rect x="${FX}" y="${FY}" width="${FW}" height="${FH}" fill="#006a4e"/><circle cx="${FX + 100}" cy="${FY + 75}" r="45" fill="#f42a41"/>`,
  };
  // Dalgalanan kumaş: bayrak tek parça çizilir, bir "yer değiştirme haritası" ile dikey olarak
  // dalgaya bükülür (şerit dikişi yok); kıvrımlar soldan sağa açık-koyu gölgeyle derinleşir.
  // Direğe yakın kısım sabit kalır.
  const AMP = 9, wave = (t) => AMP * t * Math.sin(t * Math.PI * 2.2 + 0.6);
  const slope = (t) => Math.cos(t * Math.PI * 2.2 + 0.6) * Math.min(1, t * 3);
  let waveDefs = null;
  function flagDefs() {
    if (waveDefs) return waveDefs;
    let disp = "", shade = "";
    for (let k = 0; k <= 64; k++) {
      const t = k / 64, g = Math.round(128 + (wave(t) / (2 * AMP + 4)) * 255), sl = slope(t);
      disp += `<stop offset="${t.toFixed(3)}" stop-color="rgb(128,${g},128)"/>`;
      shade += `<stop offset="${t.toFixed(3)}" stop-color="${sl > 0 ? "#fff" : "#000"}" stop-opacity="${(Math.abs(sl) * 0.24).toFixed(3)}"/>`;
    }
    const map = `<svg xmlns="http://www.w3.org/2000/svg" width="${FW}" height="${FH + 40}"><defs><linearGradient id="d">${disp}</linearGradient></defs><rect width="100%" height="100%" fill="url(#d)"/></svg>`;
    waveDefs = `<filter id="wv" x="${FX}" y="${FY - 20}" width="${FW}" height="${FH + 40}" filterUnits="userSpaceOnUse" color-interpolation-filters="sRGB">` +
      `<feImage href="data:image/svg+xml;charset=utf-8,${encodeURIComponent(map)}" x="${FX}" y="${FY - 20}" width="${FW}" height="${FH + 40}" preserveAspectRatio="none" result="m"/>` +
      `<feDisplacementMap in="SourceGraphic" in2="m" scale="${2 * AMP + 4}" xChannelSelector="R" yChannelSelector="G"/></filter>` +
      `<linearGradient id="sh" x1="${FX}" x2="${FX + FW}" y1="0" y2="0" gradientUnits="userSpaceOnUse">${shade}</linearGradient>`;
    return waveDefs;
  }
  // Tarayıcıda bayrak, kanvasta 1 piksellik sütunlar hâlinde dalgaya bükülerek yeniden çizilir
  // (Safari SVG filtresini düşük çözünürlükte çizdiği için). Bu çizim hazır olana kadar SVG görünür.
  const POLE = `<defs><linearGradient id="pl" x1="0" x2="1"><stop offset="0" stop-color="#8f8273"/><stop offset=".45" stop-color="#d8cfc4"/><stop offset="1" stop-color="#7d7064"/></linearGradient></defs>` +
    `<rect x="37" y="104" width="7" height="276" rx="3.5" fill="url(#pl)"/><circle cx="40.5" cy="101" r="6.5" fill="#c9bfb3"/><circle cx="38.8" cy="99.3" r="2.2" fill="#fff" opacity=".6"/>`;
  const svgURL = (m) => "data:image/svg+xml;charset=utf-8," + encodeURIComponent(m);
  const loadImg = (u) => new Promise((res, rej) => { const im = new Image(); im.onload = () => res(im); im.onerror = rej; im.src = u; });
  const fwOf = (f) => (f.code === "ch" ? FH : FW);
  async function rasterFlag(f) {
    const K = 2, cv = document.createElement("canvas"); cv.width = W * K; cv.height = H * K;
    const ctx = cv.getContext("2d");
    const base = svg(f.bg || "#eaf3ff", `<ellipse cx="${FX + FW / 2 + 10}" cy="${FY + FH + 26}" rx="${FW / 2}" ry="10" fill="#2b1d3a" opacity=".08"/>` + POLE);
    const flat = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${FX} ${FY} ${fwOf(f)} ${FH}" width="${fwOf(f) * K}" height="${FH * K}">${FLAGS[f.code]()}</svg>`;
    const [bi, fi] = await Promise.all([loadImg(svgURL(base)), loadImg(svgURL(flat))]);
    ctx.drawImage(bi, 0, 0, W * K, H * K);
    const fw = fwOf(f) * K, fh = FH * K;
    for (let x = 0; x < fw; x++) {
      const t = (x + 0.5) / (FW * K), dy = wave(t) * K, sl = slope(t);
      ctx.drawImage(fi, x, 0, 1, fh, FX * K + x, FY * K + dy, 1, fh);
      ctx.fillStyle = sl > 0 ? `rgba(255,255,255,${(sl * 0.24).toFixed(3)})` : `rgba(0,0,0,${(-sl * 0.24).toFixed(3)})`;
      ctx.fillRect(FX * K + x, FY * K + dy, 1, fh);
    }
    return cv.toDataURL("image/png");
  }
  function flag(f) {
    return svg(f.bg || "#eaf3ff",
      `<defs>${flagDefs()}<clipPath id="fr"><rect x="${FX}" y="${FY}" width="${FW}" height="${FH}"/></clipPath></defs>` +
      `<ellipse cx="${FX + FW / 2 + 10}" cy="${FY + FH + 26}" rx="${FW / 2}" ry="10" fill="#2b1d3a" opacity=".08"/>` +
      `<rect x="33" y="98" width="10" height="280" rx="5" fill="#8a6a4a"/><rect x="35" y="98" width="3" height="280" rx="1.5" fill="#fff" opacity=".25"/><circle cx="38" cy="96" r="9" fill="#d9a520"/><circle cx="35.5" cy="93.5" r="3" fill="#fff" opacity=".5"/>` +
      `<g filter="url(#wv)"><g clip-path="url(#fr)">${FLAGS[f.code]()}<rect x="${FX}" y="${FY}" width="${FW}" height="${FH}" fill="url(#sh)"/></g></g>`);
  }

  // ---------------------------------------------------------------
  // SETLER
  // ---------------------------------------------------------------
  const SETS = [
    {
      id: "klasik", name: "Klasik", desc: "Gözlüklü mü, şapkalı mı, sakalı var mı?",
      cards: [
        ["Ayşe", "", ["#2B2B2B", "#5A4636"], "Emma"], ["Mehmet", "", ["#9AA0A6", "#5E6B73"], "Walter"], ["Zeynep", "", ["#C0502E", "#8E3A1F"], "Ruby"], ["Can", "", ["#E7C45A", "#2F3E66"], "Jake"],
        ["Elif", "", ["#8A5A3B", "#5C3A24"], "Lily"], ["Burak", "", ["#2B2B2B", "#3A3A3A"], "Marcus"], ["Selin", "", ["#E7C45A", "#A4312E"], "Chloe"], ["Hasan", "", ["#D9D9D9", "#7A6A5A"], "Arthur"],
        ["Deniz", "", ["#2B2B2B", "#C8A04A"], "Sofia"], ["Emre", "", ["#C0502E", "#7A3A1F"], "Liam"], ["Merve", "", ["#8A5A3B", "#E9E2D0"], "Grace"], ["Kerem", "", ["#6B4A32", "#3E5A3A"], "Oliver"],
        ["Nermin", "", ["#E0E0E0", "#9A8F86"], "Rose"], ["Ali", "", ["#6B5A4A", "#4A3A2A"], "Sam"], ["Ece", "", ["#B5492A", "#7A4A2A"], "Hazel"], ["Murat", "", ["#2B2B2B", "#4A4A4A"], "Tony"],
        ["Defne", "", ["#E7C45A", "#8FA07A"], "Daisy"], ["Okan", "", ["#5A3A24", "#2F3550"], "Owen"], ["Aslı", "", ["#6B4A32", "#3A2A1E"], "Zoe"], ["Yusuf", "", ["#F0C9A0", "#26304A"], "Henry"],
        ["Ceren", "", ["#B5492A", "#2B2B2B"], "Ivy"], ["Kaan", "", ["#D9D9D9", "#E9DFC8"], "Frank"],
        ["Nil", "", ["#1E1E24", "#6B4FA0"], "Nina"], ["Tolga", "", ["#E2C277", "#E0843E"], "Toby"],
      ].map(([name, sub, colors, en]) => ({ name, sub, en, art: { kind: "name", label: window.KIMMIS_LANG === "en" && en ? en : name, group: "", colors } })),
    },
    {
      id: "kediler", name: "İstanbul Kedileri", desc: "Tekir mi, sarman mı, tasması var mı?",
      cards: [
        ["Tombik", "Kadıköy", {"fur": "sarman", "goz": "yesil"}],
        ["Pamuk", "Cihangir", {"fur": "beyaz", "goz": "mavi"}],
        ["Duman", "Balat", {"fur": "gri", "goz": "sari"}],
        ["Zeytin", "Moda", {"fur": "siyah", "goz": "sari", "tasma": "#c9a227"}],
        ["Sarman", "Üsküdar", {"fur": "sarman", "goz": "turuncu", "tasma": "#2c3e7a"}],
        ["Tarçın", "Beşiktaş", {"fur": "tekir", "goz": "yesil"}],
        ["Mırmır", "Kadıköy", {"fur": "ucrenk", "goz": "sari"}],
        ["Paşa", "Nişantaşı", {"fur": "frak", "goz": "yesil", "papyon": "#8e44ad"}],
        ["Şeker", "Moda", {"fur": "krem", "goz": "turuncu", "tasma": "#b03a6e"}],
        ["Zilli", "Galata", {"fur": "tekir", "goz": "sari"}],
        ["Karamel", "Karaköy", {"fur": "sarman", "goz": "sari"}],
        ["Güneş", "Üsküdar", {"fur": "tekir", "goz": "yesil", "tasma": "#2e8b57"}],
        ["Gece", "Kadıköy", {"fur": "siyah", "goz": "yesil"}],
        ["Kül", "Beşiktaş", {"fur": "beyaz", "goz": "sari"}],
        ["Haydut", "Ortaköy", {"fur": "inek", "goz": "sari"}],
        ["Benek", "Cihangir", {"fur": "gri", "goz": "sari", "fiyonk": "#8e44ad"}],
        ["Fındık", "Kuzguncuk", {"fur": "tekir", "goz": "sari"}],
        ["Boncuk", "Balat", {"fur": "ucrenk", "goz": "sari", "tasma": "#2c5fd6"}],
        ["Bulut", "Arnavutköy", {"fur": "gri", "goz": "yesil"}],
        ["Lokum", "Cağaloğlu", {"fur": "krem", "goz": "sari", "tasma": "#c0392b"}],
        ["Kömür", "Tophane", {"fur": "frak", "goz": "sari"}],
        ["Çakıl", "Kandilli", {"fur": "gri", "goz": "turuncu"}],
        ["Minnoş", "Çengelköy", {"fur": "frak", "goz": "yesil", "papyon": "#e0a800"}],
        ["Simit", "Sirkeci", {"fur": "ucrenk", "goz": "turuncu"}],
      ].map(([name, sub, art]) => ({ name, sub, art: { kind: "cat", ...art } })),
    },
    {
      id: "bayraklar", name: "Ülkeler ve Bayraklar", desc: "Bayrağında kırmızı var mı? Avrupa'da mı?",
      cards: [
        ["Türkiye", "Avrupa ve Asya", "tr"], ["Azerbaycan", "Asya", "az"], ["Japonya", "Asya", "jp"], ["Fransa", "Avrupa", "fr"],
        ["İtalya", "Avrupa", "it"], ["İrlanda", "Avrupa", "ie"], ["Almanya", "Avrupa", "de"], ["Rusya", "Avrupa ve Asya", "ru"],
        ["Hollanda", "Avrupa", "nl"], ["Ukrayna", "Avrupa", "ua"], ["Polonya", "Avrupa", "pl"], ["Yunanistan", "Avrupa", "gr"],
        ["İsveç", "Avrupa", "se"], ["Finlandiya", "Avrupa", "fi"], ["Norveç", "Avrupa", "no"], ["İsviçre", "Avrupa", "ch"],
        ["Kanada", "Kuzey Amerika", "ca"], ["Brezilya", "Güney Amerika", "br"], ["Hindistan", "Asya", "in"], ["Çin", "Asya", "cn"],
        ["Amerika Birleşik Devletleri", "Kuzey Amerika", "us"], ["Birleşik Krallık", "Avrupa", "gb"], ["Pakistan", "Asya", "pk"], ["Bangladeş", "Asya", "bd"],
      ].map(([name, sub, code]) => ({ name, sub, art: { kind: "flag", code } })),
    },
    {
      id: "kpop", name: "K-pop", desc: "ATEEZ, BTS, BLACKPINK, TWICE, KATSEYE, CORTIS",
      cards: [
        ...["Hongjoong", "Seonghwa", "Yunho", "Yeosang", "San", "Mingi", "Wooyoung", "Jongho"].map((n) => [n, "ATEEZ", ["#FFB27A", "#F26B5B"]]),
        ...["RM", "Jin", "Suga", "J-Hope", "Jimin", "V", "Jungkook"].map((n) => [n, "BTS", ["#C9A7FF", "#7C5CE0"]]),
        ...["Jisoo", "Jennie", "Rosé", "Lisa"].map((n) => [n, "BLACKPINK", ["#FFC2DD", "#F06AA8"]]),
        ...["Nayeon", "Jeongyeon", "Momo", "Sana", "Jihyo", "Mina", "Dahyun", "Chaeyoung", "Tzuyu"].map((n) => [n, "TWICE", ["#FFD9A8", "#FF8FB1"]]),
        ...["Daniela", "Lara", "Manon", "Megan", "Sophia", "Yoonchae"].map((n) => [n, "KATSEYE", ["#B9F2D9", "#4FC3A1"]]),
        ...["Martin", "James", "Juhoon", "Seonghyeon", "Keonho"].map((n) => [n, "CORTIS", ["#BFE3FF", "#4A90E2"]]),
      ].map(([name, sub, colors]) => ({ name, sub, art: { kind: "name", label: name, group: sub, colors } })),
    },
  ];

  // ---------------------------------------------------------------
  // İSİM KARTI (fotoğrafsız ünlü setleri): grup renginde degrade, büyük sahne adı.
  // Logo ve fotoğraf kullanılmaz.
  // ---------------------------------------------------------------
  const escX = (t) => String(t).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  function nameCard(a) {
    const c1 = a.colors[0], c2 = a.colors[1], n = a.label;
    const fs = n.length > 9 ? 34 : n.length > 8 ? 38 : n.length > 6 ? 46 : n.length > 4 ? 58 : 76;
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}"><defs>` +
      `<linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${c1}"/><stop offset="1" stop-color="${c2}"/></linearGradient>` +
      `<radialGradient id="l" cx=".3" cy=".2" r=".8"><stop offset="0" stop-color="#fff" stop-opacity=".55"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></radialGradient></defs>` +
      `<rect width="${W}" height="${H}" fill="url(#g)"/><rect width="${W}" height="${H}" fill="url(#l)"/>` +
      `<circle cx="150" cy="168" r="92" fill="#fff" opacity=".28"/>` +
      `<text x="150" y="${168 + fs * 0.36}" text-anchor="middle" font-family="Unbounded, Arial Black, system-ui, sans-serif" font-weight="900" font-size="${fs}" fill="#1D1033">${escX(n)}</text>` +
      `<text x="150" y="330" text-anchor="middle" font-family="Plus Jakarta Sans, Arial, sans-serif" font-weight="800" font-size="24" letter-spacing="4" fill="#1D1033" opacity=".7">${escX(a.group)}</text>` +
      `</svg>`;
  }
  const DRAW = { cat, flag, name: nameCard };
  // Fotoğraf dosya adı: "Fatih Sultan Mehmet" -> "fatih-sultan-mehmet"
  const slug = (t) => t.toLocaleLowerCase("tr").replace(/ç/g, "c").replace(/ğ/g, "g").replace(/ı/g, "i").replace(/ö/g, "o").replace(/ş/g, "s").replace(/ü/g, "u").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
  const cache = {};
  function artURL(art) {
    const k = JSON.stringify(art);
    if (!cache[k]) cache[k] = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(DRAW[art.kind](art));
    return cache[k];
  }
  window.KIMMIS_SETS = {
    list: SETS.map((s) => ({ id: s.id, name: s.name, desc: s.desc, count: s.cards.length })),
    // Hazır kartların görselini tarayıcıda iyileştir (bayraklar için yüksek çözünürlüklü dalga)
    enhance(setId, cards, done) {
      const s = SETS.find((x) => x.id === setId);
      if (!s || typeof document === "undefined") return;
      s.cards.forEach((c, i) => {
        if (c.art.kind !== "flag" || !cards[i]) return;
        const k = "r:" + c.art.code;
        (cache[k] || (cache[k] = rasterFlag(c.art))).then((url) => done(cards[i].id, cards[i].img, url)).catch(() => {});
      });
    },
    files: () => SETS.map((s) => ({ id: s.id, name: s.name, files: s.cards.map((c) => [c.name, slug(c.name)]) })),
    get(id) {
      const s = SETS.find((x) => x.id === id);
      if (!s) return null;
      return {
        id: "b_" + s.id, builtin: s.id, rev: 1, name: s.name,
        cards: s.cards.map((c, i) => { const nm = window.KIMMIS_LANG === "en" && c.en ? c.en : c.name; return { id: "u_" + i, name: nm, full: nm, sub: c.sub || "", img: artURL(c.art), g: "x", tape: s.id === "kpop" && c.art.kind === "name" ? { group: c.art.group, colors: c.art.colors } : null, photo: `foto-set/${s.id}/${slug(c.name)}` }; }),
      };
    },
  };
})();
