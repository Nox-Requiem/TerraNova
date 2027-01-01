/* How Terra Nova looks: ready-made themes, your own colors, and the sky or the old paper behind the board.
   bg: the night itself, pan: cards and panels, ink: letters, acc: buttons and titles, a and b: the two glows,
   rail: the lines between the lanes, if they aren't to have the color of the buttons. */
const THEMES = {
  "Dark academia": {
    observatory: {n: "The observatory", s: "sky", chart: 1, bg: "#0b0a10", pan: "#1b1720", ink: "#efe6d4", acc: "#d9b06a", a: "#6b4a2c", b: "#3d3f78"},
    library: {n: "Library after dark", s: "sky", chart: 1, bg: "#0f0a07", pan: "#231812", ink: "#f0e3cc", acc: "#d6a25c", a: "#7a4a24", b: "#4a2f3a"},
    oxblood: {n: "Red sky", s: "sky", chart: 1, bg: "#0f0708", pan: "#271215", ink: "#f3e2d8", acc: "#d99a7a", a: "#7c2530", b: "#4b3550"},
    ivy: {n: "Ivy hall", s: "sky", chart: 1, bg: "#070d0a", pan: "#13211a", ink: "#ebe8d6", acc: "#c9b56e", a: "#2f5d41", b: "#4c5a38"},
    inkwell: {n: "Inkwell", s: "sky", chart: 1, bg: "#060a12", pan: "#121b2b", ink: "#e9e5d8", acc: "#c9b083", a: "#24426f", b: "#4f4468", rail: "#d4a548"},
    raven: {n: "Raven", s: "sky", chart: 1, bg: "#070709", pan: "#17171b", ink: "#e9e7e2", acc: "#b9b3a6", a: "#3b3d4a", b: "#4b4038", rail: "#d4a548"},
    absinthe: {n: "Poison garden", s: "sky", chart: 1, bg: "#080b08", pan: "#171d16", ink: "#e8ead8", acc: "#b4c878", a: "#46592a", b: "#51305c"},
    lavender: {n: "Dried lavender", s: "sky", chart: 1, bg: "#0c0a10", pan: "#1f1a28", ink: "#ece5ee", acc: "#c8aad8", a: "#5b4378", b: "#6b4d43"}},
  "Night sky": {
    midnight: {n: "Midnight", s: "sky", bg: "#04050b", pan: "#10131f", ink: "#eceef4", acc: "#dc9f52", a: "#4a5596", b: "#7a5a3c"},
    solarium: {n: "Solarium", s: "sky", bg: "#03050d", pan: "#0c1428", ink: "#e8effb", acc: "#7fb8ff", a: "#1c56c4", b: "#7a3fb4"},
    violet: {n: "Violet nebula", s: "sky", bg: "#0a0714", pan: "#1a1230", ink: "#f0e9fa", acc: "#c6a4f5", a: "#6a42b8", b: "#a4508f"},
    rose: {n: "Rose nebula", s: "sky", bg: "#0d080c", pan: "#21141d", ink: "#f7ebf0", acc: "#eea5c0", a: "#a8436c", b: "#4d6ea6"},
    aurora: {n: "Northern lights", s: "sky", bg: "#040c0d", pan: "#0d1e20", ink: "#e4f3ee", acc: "#86dfc0", a: "#249274", b: "#4565b8"},
    neptune: {n: "Neptune", s: "sky", bg: "#040a18", pan: "#0c1a36", ink: "#e6effc", acc: "#8cc0ff", a: "#2461c4", b: "#2f8fae"},
    europa: {n: "Europa's ice", s: "sky", bg: "#070817", pan: "#141736", ink: "#ebeefc", acc: "#a9d2ff", a: "#4a55c8", b: "#7ba6d8"},
    mars: {n: "Mars dust", s: "sky", bg: "#0e0705", pan: "#24130d", ink: "#f8e8de", acc: "#f09a68", a: "#a0451f", b: "#6b4a5e"},
    saturn: {n: "Saturn", s: "sky", bg: "#0b0906", pan: "#1f1a11", ink: "#f4ecd9", acc: "#e6c98c", a: "#8a7040", b: "#5c6480"},
    moon: {n: "Silver moon", s: "sky", bg: "#08090b", pan: "#17191e", ink: "#eef0f4", acc: "#ccd4e0", a: "#5c6778", b: "#707480"},
    eclipse: {n: "Eclipse", s: "sky", bg: "#020202", pan: "#0f0f10", ink: "#f2efea", acc: "#ffc169", a: "#7a4a12", b: "#2c2c34"},
    ember: {n: "Dying star", s: "sky", bg: "#0c0508", pan: "#220f16", ink: "#fbe7e4", acc: "#ff8f7a", a: "#b2343a", b: "#6a3a94"}},
  "Daylight": {
    atlas: {n: "Old atlas", s: "paper", chart: 1, bg: "#cdb487", pan: "#f0e3c4", ink: "#31241a", acc: "#7a3f22", a: "#8a6536", b: "#f3e4bf"},
    vellum: {n: "Vellum", s: "paper", chart: 1, bg: "#ddd3bf", pan: "#f8f2e4", ink: "#2b2622", acc: "#5b4a86", a: "#9a8a6c", b: "#f4ecda"},
    seachart: {n: "Sea chart", s: "paper", chart: 1, bg: "#aebfc2", pan: "#ecf1ed", ink: "#1f313b", acc: "#235f7c", a: "#5b7f88", b: "#e6ece2"},
    petal: {n: "Pressed petals", s: "paper", bg: "#dcc3c0", pan: "#f9eeea", ink: "#38242a", acc: "#97405f", a: "#a9797a", b: "#f6e4dd"}}};
const FONTS = {garamond: ["Bookish", "Garamond,Georgia,serif", "Fell,Garamond,Georgia,serif", 1], plain: ["Plain", "Inter,Segoe UI,sans-serif", "Inter,Segoe UI,sans-serif", .86], easy: ["Easy to read", "Atkinson,Segoe UI,sans-serif", "Atkinson,Segoe UI,sans-serif", .92], mixed: ["Plain with old titles", "Inter,Segoe UI,sans-serif", "Fell,Georgia,serif", .86]};

const Look = (() => {
  const BASE = {theme: "inkwell", mine: null, own: [], font: "garamond", size: 100, solid: 78, bright: 75, stars: true, move: true, chart: true}, KEYS = ["bg", "pan", "ink", "acc", "a", "b"];
  let set = {...BASE}, cur;
  const all = () => Object.assign({}, ...Object.values(THEMES), Object.fromEntries(set.own.map(t => [t.id, t])));
  const rgb = c => [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16));
  const mix = (p, q, t) => { p = rgb(p); q = rgb(q); return "#" + p.map((x, i) => Math.round(x + (q[i] - x) * t).toString(16).padStart(2, "0")).join(""); };
  const al = (c, o) => `rgba(${rgb(c)},${o})`;
  const lum = c => { const [r, g, b] = rgb(c).map(v => (v /= 255) <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4); return .2126 * r + .7152 * g + .0722 * b; };
  const con = (p, q) => { p = lum(p); q = lum(q); return (Math.max(p, q) + .05) / (Math.min(p, q) + .05); };
  // letters stay readable, whatever colors are chosen
  const read = (c, on, min) => { const to = con("#ffffff", on) > con("#000000", on) ? "#ffffff" : "#000000"; let t = 0, o = c; while (con(o, on) < min && t < 1) o = mix(c, to, t = Math.min(1, t + .08)); return o; };
  function theme(){
    const t = {...THEMES["Dark academia"].observatory, chart: 0, ...(all()[set.theme] || THEMES["Dark academia"].observatory), ...set.mine};
    for (const k of KEYS) if (!/^#[0-9a-f]{6}$/i.test(t[k])) t[k] = THEMES["Dark academia"].observatory[k];
    if (set.mine?.acc || !/^#[0-9a-f]{6}$/i.test(t.rail)) t.rail = t.acc; // a color someone chose goes for the lines too
    return t;
  }
  function dress(){
    const t = cur = theme(), st = document.documentElement.style, p = (k, v) => st.setProperty("--" + k, v), light = lum(t.pan) > .3, o = .35 + set.solid / 100 * .65, seen = mix(t.bg, t.pan, o);
    const ink = read(t.ink, seen, 7), acc = read(t.acc, seen, 4.5), f = FONTS[set.font] || FONTS.garamond;
    st.colorScheme = light ? "light" : "dark";
    p("bg", t.bg); p("ink", ink); p("soft", read(mix(ink, t.pan, .32), light ? mix(t.pan, t.bg, .5) : seen, 4.6)); p("acc", acc); p("on", con("#ffffff", acc) > con("#100c08", acc) ? "#ffffff" : "#100c08");
    p("top", read(light ? t.ink : mix(t.ink, t.bg, .05), t.bg, 7)); p("topacc", read(t.acc, t.bg, 4.5));
    p("card", al(light ? t.pan : mix(t.pan, "#ffffff", .035), Math.min(1, o + .1))); p("pan", al(mix(t.pan, t.bg, .35), Math.min(1, o * .84))); p("full", mix(t.pan, t.bg, .12));
    p("glass", al(mix(t.pan, t.bg, .2), o * .62)); p("sheen", al("#ffffff", light ? .42 : .11)); p("rim", al("#ffffff", light ? .85 : .26)); p("line", al(ink, light ? .22 : .15)); p("rule", al(acc, .5)); p("rail", t.rail); p("railhi", mix(t.rail, "#ffffff", light ? .3 : .55)); p("raillo", mix(t.rail, "#000000", light ? .15 : .45)); p("hov", al(ink, .09)); p("field", light ? al("#ffffff", .5) : al("#000000", .3));
    p("body", f[1]); p("head", f[2]); p("fs", 19 * f[3] * set.size / 100 + "px"); p("shade", light ? "0 2px 8px #40302028" : "0 3px 12px #0008");
    document.querySelector("meta[name=theme-color]").content = t.bg;
    clearTimeout(soon); soon = setTimeout(paint, stars ? 60 : 0);
  }

  /* ---- what's behind the board */
  const back = document.querySelector("#sky"), live = document.querySelector("#live"), calm = matchMedia("(prefers-reduced-motion: reduce)");
  let W, H, D, soon, stars = null, fall = null, next = 6000, last = 0, lit = false, party = -1e9;
  const N = 256, P = (() => { let s = 7919; return Float32Array.from({length: N * N}, () => (s = s * 16807 % 2147483647) / 2147483647); })();
  const noise = (x, y) => { const i = Math.floor(x), j = Math.floor(y); let u = x - i, v = y - j; u = u * u * (3 - 2 * u); v = v * v * (3 - 2 * v); const a = (j & 255) * N, b = (j + 1 & 255) * N, c = i & 255, d = i + 1 & 255; return (P[a + c] * (1 - u) + P[a + d] * u) * (1 - v) + (P[b + c] * (1 - u) + P[b + d] * u) * v; };
  const fbm = (x, y, n) => { let s = 0, a = .5; for (let i = 0; i < n; i++) { s += a * noise(x, y); x = x * 2.03 + 17.1; y = y * 2.01 + 9.7; a *= .5; } return s / (1 - .5 ** n); };
  function scene(c, w, h, t, o){
    const x = c.getContext("2d"), k = Math.max(1, Math.round(Math.max(w, h) / 520)), U = Math.ceil(w / k), V = Math.ceil(h / k), q = document.createElement("canvas"); q.width = U; q.height = V;
    const y = q.getContext("2d"), I = y.createImageData(U, V), d = I.data, bg = rgb(t.bg), A = rgb(t.a), B = rgb(t.b), S = 1 / Math.max(U, V), br = o.bright / 75, paper = t.s === "paper", out = []; out.more = [];
    for (let j = 0, e = 0; j < V; j++) for (let i = 0; i < U; i++, e += 4) {
      const X = i * S, Y = j * S; let m;
      if (paper) {
        const cloud = fbm(X * 3 + 3, Y * 3, 5) - .5, fiber = fbm(X * 70, Y * 60 + 5, 3) - .5, stain = Math.max(0, fbm(X * 4.5 + 60, Y * 4.5 + 20, 4) - .56) * 2.2, edge = Math.max(0, 1 - Math.min(Math.min(i, U - i) / U, Math.min(j, V - j) / V) * 8 - cloud) ** 2;
        const up = Math.max(0, Math.min(1, cloud * .9 + .25 + (br - 1) * .4)), dk = Math.min(.7, stain * .3 + edge * .3);
        m = [0, 1, 2].map(n => { const v = bg[n] + (B[n] - bg[n]) * up + fiber * 11; return v + (A[n] * .8 - v) * dk; });
      } else {
        const v = Y * .94 - X * .36 - .10, w1 = fbm(X * 2.2 + 9, Y * 2.2, 4) - .5, band = Math.exp(-(((v + w1 * .4) / .2) ** 2)), dust = Math.max(0, fbm((X * .94 + Y * .36) * 8 + 12 + w1, v * 13 + 50, 5) - .45) * 3.4;
        const g1 = Math.max(0, fbm(X * 4.6 + 21 + w1 * 1.4, Y * 4.6 + 4 + w1, 5) - .36) * 1.35 * (band * .8 + .12) * br, g2 = Math.max(0, fbm(X * 3.4 + 70, Y * 3.4 + 33, 5) - .43) * 1.3 * (band * .5 + .16) * br, dk = 1 - Math.min(.72, dust * band);
        m = [0, 1, 2].map(n => bg[n] + (A[n] * g1 + B[n] * g2 + 190 * band * .035 * br) * dk + (P[(i * 13 + j * 197 + n) & 65535] - .5) * 1.6);
      }
      d[e] = m[0]; d[e + 1] = m[1]; d[e + 2] = m[2]; d[e + 3] = 255;
    }
    y.putImageData(I, 0, 0); x.imageSmoothingQuality = "high"; x.drawImage(q, 0, 0, U * k, V * k);
    const z = o.d || 1;
    if (!paper && o.stars) { // pinpoints, as in a long exposure: many faint ones, a handful bright, thicker along the milky way
      let s = 4243; const R = () => (s = s * 16807 % 2147483647) / 2147483647;
      for (let n = w * h / z / z / (o.small ? 60 : 170); n > 0; n--) {
        const X = R() * w, Y = R() * h, v = (Y * .94 - X * .36) / Math.max(w, h) - .10, r = R(), f = R() ** 19, tint = R();
        if (r > .3 + .7 * Math.exp(-((v / .24) ** 2))) continue;
        const col = tint < .24 ? "196,214,255" : tint < .4 ? "255,226,190" : "255,252,246", a = .14 + R() * .24 + f * .8;
        x.fillStyle = `rgba(${col},${Math.min(1, a)})`; const r1 = z * (.42 + f * .6); x.beginPath(); x.arc(X, Y, r1, 0, 6.3); x.fill();
        if (f > .35) { const G = x.createRadialGradient(X, Y, 0, X, Y, r1 * 6); G.addColorStop(0, `rgba(${col},${f * .26})`); G.addColorStop(1, `rgba(${col},0)`); x.fillStyle = G; x.fillRect(X - 9 * r1, Y - 9 * r1, 18 * r1, 18 * r1); out.push([X, Y, f, col, R() * 6.3, .4 + R()]); }
        if (f > .04) out.more.push([X, Y, f, col, X * 7.3 + Y * 3.1, .7 + (X * 1.7 + Y) % 1 * .8]); // these join in when something is done
      }
    }
    if (t.chart && o.chart) engrave(x, w, h, t, z, paper);
    return out;
  }
  /* A star chart, as engraved in an old book: circles, degrees and a few constellations, barely there. */
  function engrave(x, w, h, t, z, paper){
    const cx = w * .80, cy = h * 1.02, R = Math.min(w, h) * 1.02, col = paper ? mix(t.ink, t.a, .5) : t.acc, line = (a, l = .8) => { x.strokeStyle = al(col, a * (paper ? 2 : 1)); x.lineWidth = l * z; };
    x.save(); x.beginPath(); x.rect(0, 0, w, h); x.clip();
    for (const [f, a] of [[1, .15], [.985, .08], [.93, .13], [.70, .08], [.47, .08], [.24, .08]]) { line(a); x.beginPath(); x.arc(cx, cy, R * f, 0, 6.3); x.stroke(); }
    for (let i = 0; i < 360; i += 2) { const c = Math.cos(i * Math.PI / 180), s = Math.sin(i * Math.PI / 180), to = i % 30 === 0 ? .885 : i % 10 === 0 ? .95 : .967; line(i % 10 ? .09 : .15); x.beginPath(); x.moveTo(cx + c * R * .985, cy + s * R * .985); x.lineTo(cx + c * R * to, cy + s * R * to); x.stroke(); }
    for (let i = 0; i < 12; i++) { const a = i * Math.PI / 6; line(.05); x.beginPath(); x.moveTo(cx + Math.cos(a) * R * .24, cy + Math.sin(a) * R * .24); x.lineTo(cx + Math.cos(a) * R * .93, cy + Math.sin(a) * R * .93); x.stroke(); }
    line(.09); x.beginPath(); x.ellipse(cx - R * .12, cy - R * .05, R * .60, R * .56, .4, 0, 6.3); x.stroke();
    // the Swan, the Lyre, the Dipper, Cassiopeia and Orion, roughly as they stand
    for (const [ox, oy, k, pts, lines] of [
      [-.40, -.62, .24, [[0, 0], [.2, .22], [.42, .45], [.75, .78], [.02, .5], [.5, .05]], [[0, 1], [1, 2], [2, 3], [4, 1], [1, 5]]],
      [.02, -.78, .30, [[0, .1], [.22, 0], [.38, .12], [.55, .2], [.6, .44], [.92, .46], [.95, .16]], [[0, 1], [1, 2], [2, 3], [3, 4], [4, 5], [5, 6], [6, 3]]],
      [-.78, -.40, .17, [[0, 0], [.25, .35], [.5, .1], [.78, .42], [1, .05]], [[0, 1], [1, 2], [2, 3], [3, 4]]],
      [-.32, -.36, .26, [[.1, 0], [.62, .08], [.3, .45], [.4, .42], [.5, .39], [.16, .9], [.72, .82]], [[0, 1], [0, 2], [1, 4], [2, 3], [3, 4], [2, 5], [4, 6], [5, 6]]]]) {
      const at = pts.map(([a, b]) => [cx + (ox + a * k) * R, cy + (oy + b * k) * R]); line(.17);
      for (const [a, b] of lines) { const [x1, y1] = at[a], [x2, y2] = at[b], l = Math.hypot(x2 - x1, y2 - y1), g = Math.min(.3, 5 * z / l); x.beginPath(); x.moveTo(x1 + (x2 - x1) * g, y1 + (y2 - y1) * g); x.lineTo(x2 - (x2 - x1) * g, y2 - (y2 - y1) * g); x.stroke(); }
      for (const [a, b] of at) { x.fillStyle = al(col, paper ? .7 : .5); x.beginPath(); x.arc(a, b, 1.3 * z, 0, 6.3); x.fill(); }
    }
    x.restore();
  }
  function paint(){
    D = Math.min(2, devicePixelRatio || 1); W = back.width = live.width = Math.max(1, innerWidth * D | 0); H = back.height = live.height = Math.max(1, innerHeight * D | 0);
    stars = scene(back, W, H, cur, {...set, d: D}); fall = null;
  }
  /* something is done: for some five seconds the stars shine brightly and twinkle */
  const joy = t => { const s = (t - party) / 1000; if (s < 0 || s > 5) return 0; if (s < .35) return s / .35; const f = Math.max(0, (s - 2.2) / 2.8); return 1 - f * f * (3 - 2 * f); };
  const glows = {};
  function glow(col){ // a pinpoint with its light around it, drawn once for each color
    if (glows[col]) return glows[col];
    const c = glows[col] = document.createElement("canvas"); c.width = c.height = 64;
    const x = c.getContext("2d"), G = x.createRadialGradient(32, 32, 0, 32, 32, 32); for (const [at, a] of [[0, 1], [.07, .95], [.14, .42], [.3, .14], [.6, .035], [1, 0]]) G.addColorStop(at, `rgba(${col},${a})`);
    x.fillStyle = G; x.fillRect(0, 0, 64, 64); return c;
  }
  function shine(x, t, j, steady){
    x.save(); x.globalCompositeOperation = "lighter";
    for (const [X, Y, m, c, p, v] of stars?.more || []) { const w = steady ? .6 : .18 + .82 * (.5 + .5 * Math.sin(p + t / 1000 * v * 9)) ** 2, r = D * (7 + 15 * Math.sqrt(m)) * (.75 + .25 * w); x.globalAlpha = Math.min(1, j * w * (.6 + m)); x.drawImage(glow(c), X - r, Y - r, 2 * r, 2 * r); }
    x.restore();
  }
  // a few stars twinkle, and now and then one falls. Slowly, and not at all while the window is hidden
  function tick(t){
    requestAnimationFrame(tick);
    const sky = set.stars && cur.s === "sky" && !document.hidden, on = sky && set.move && !calm.matches, j = sky ? joy(t) : 0;
    if (t - last < (fall || j ? 15 : 90)) return;
    const dt = Math.min(90, t - last), x = live.getContext("2d"); last = t;
    if (lit) x.clearRect(0, 0, W, H);
    if (!(lit = on || j > 0)) return;
    if (j) shine(x, t, j, !on); // without twinkling for those who want it still
    if (!on) return;
    for (const [X, Y, m, c, p, v] of stars || []) { const a = Math.max(0, Math.sin(p + t / 900 * v)) ** 3 * m * .7; if (a < .03) continue; const r = D * (3 + m * 6), G = x.createRadialGradient(X, Y, 0, X, Y, r); G.addColorStop(0, `rgba(${c},${a})`); G.addColorStop(.22, `rgba(${c},${a * .3})`); G.addColorStop(1, `rgba(${c},0)`); x.fillStyle = G; x.fillRect(X - r, Y - r, 2 * r, 2 * r); }
    if (!fall && t > next) { const s = Math.random() < .5 ? 1 : -1; fall = {x: W * (.15 + Math.random() * .7), y: H * Math.random() * .35, vx: s * W * (.3 + Math.random() * .2), vy: H * (.2 + Math.random() * .2), t: 0}; next = t + 16e3 + Math.random() * 3e4; }
    if (fall) { const f = fall; f.t += dt / 1000; const k = Math.sin(Math.min(1, f.t / .9) * Math.PI), X = f.x + f.vx * f.t, Y = f.y + f.vy * f.t, G = x.createLinearGradient(X, Y, X - f.vx * .2, Y - f.vy * .2); G.addColorStop(0, `rgba(255,248,230,${.85 * k})`); G.addColorStop(1, "rgba(200,190,170,0)"); x.strokeStyle = G; x.lineWidth = 1.3 * D; x.lineCap = "round"; x.beginPath(); x.moveTo(X, Y); x.lineTo(X - f.vx * .2, Y - f.vy * .2); x.stroke(); if (f.t > .9) fall = null; }
  }
  addEventListener("resize", () => { clearTimeout(soon); soon = setTimeout(paint, 160); });
  back.addEventListener("contextrestored", () => paint()); // the graphics card started anew
  function sample(t){ // a small picture of a theme
    const c = document.createElement("canvas"); c.width = 320; c.height = 184; const x = c.getContext("2d");
    scene(c, 320, 184, t, {bright: 80, stars: true, chart: true, small: true});
    for (const [X, hs] of [[16, [44, 58]], [116, [62]], [216, [38, 30]]]) { let Y = 48; x.fillStyle = t.acc; x.fillRect(X, 30, 44, 5); for (const h of hs) { x.fillStyle = al(t.pan, .92); x.beginPath(); x.roundRect(X, Y, 88, h, 8); x.fill(); x.fillStyle = al(t.ink, .85); x.fillRect(X + 10, Y + 12, 56, 4); if (h > 40) x.fillRect(X + 10, Y + 23, 40, 4); Y += h + 8; } }
    return c;
  }
  return {
    get set(){ return set; }, theme, sample, all,
    load(v){ set = {...BASE}; for (const k in BASE) if (v && typeof v[k] === typeof BASE[k] && v[k] !== null) set[k] = v[k]; set.own = Array.isArray(set.own) ? set.own.filter(t => t && t.id && t.n) : []; dress(); },
    change(o){ Object.assign(set, o); dress(); },
    cheer(){ const t = performance.now(); party = t - joy(t) * 350; }, /* again while it still shines: it goes on from there */ start(){ requestAnimationFrame(tick); }};
})();
