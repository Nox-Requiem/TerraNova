const $ = (s, el = document) => el.querySelector(s), $$ = (s, el = document) => [...el.querySelectorAll(s)];
const id = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
/* h("button", {class: "go", onclick}, "Text", child…). Text always goes in as text. */
function h(tag, o = {}, ...kids){
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(o)) if (v === undefined || v === null || v === false) continue; else if (k.startsWith("on")) e[k] = v; else if (k === "style") e.style.cssText = v; else if (k in e && k !== "list" && typeof v !== "string") e[k] = v; else e.setAttribute(k, v === true ? "" : v);
  e.append(...kids.flat(3).filter(k => k !== null && k !== undefined && k !== false)); return e;
}
const PATHS = {
  plus: "M12 5.500v13M5.500 12h13", x: "M6.500 6.500l11 11M17.500 6.500l-11 11", more: "M6 12h.01M12 12h.01M18 12h.01", down: "M6.500 9.500 12 15l5.500-5.500", grip: "M9 6.500h.01M15 6.500h.01M9 12h.01M15 12h.01M9 17.500h.01M15 17.500h.01",
  side: "M4 5.500h16v13H4zM14.500 5.500v13M17 9h.8M17 12h.8", look: "M12 3.500a8.500 8.500 0 1 0 0 17c1.500 0 2-1 1.600-2.100-.5-1.500.3-2.900 2-2.900H18a2.500 2.500 0 0 0 2.500-2.500C20.500 7.500 16.700 3.500 12 3.500zM7.800 12h.01M9.500 8h.01M14 7.500h.01M17 10.500h.01",
  set: "M12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6zM19 12l1.800-1.300-1.600-2.900-2.100.8a7 7 0 0 0-1.700-1L15 5.400h-3.300M12 5.400H9l-.4 2.200a7 7 0 0 0-1.700 1l-2.100-.8-1.600 2.900L5 12l-1.800 1.300 1.600 2.900 2.100-.8a7 7 0 0 0 1.700 1l.4 2.200h6l.4-2.200a7 7 0 0 0 1.700-1l2.100.8 1.600-2.900z",
  pop: "M13.500 4.500h6v6M19 5l-7.500 7.500M10 5.500H6A1.500 1.500 0 0 0 4.500 7v11A1.500 1.500 0 0 0 6 19.500h11a1.500 1.500 0 0 0 1.500-1.500v-4", pin: "M9 3.500h6l-.8 6 3.300 3.500H6.500L9.800 9.500zM12 13v7.500", stats: "M4 20h16M7 16.500v-5M12 16.500v-10M17 16.500v-7", back: "M14.500 5.500 8 12l6.500 6.500", next: "M9.500 5.500 16 12l-6.500 6.500",
  glass: "M7 3.500h10M7 20.500h10M8 3.500v3.200c0 2.600 4 3.700 4 5.300s-4 2.700-4 5.300v3.200M16 3.500v3.200c0 2.600-4 3.700-4 5.300s4 2.700 4 5.300v3.200", tag: "M4.500 5.500v6.300l8.200 8.200 6.800-6.800-8.200-8.200H5a.5.5 0 0 0-.5.500zM8.500 9h.01", cup: "M5 9h11v5a5 5 0 0 1-5 5h-1a5 5 0 0 1-5-5zM16 10.500h1.500a2.250 2.250 0 0 1 0 4.500H16M8.500 3.500v2.500M12.500 3.500v2.500", again: "M5 12a7 7 0 1 0 2.300-5.200M5 4.500v3.800h3.800",
  note: "M10.200 17a2.700 2.700 0 1 1-5.400 0 2.700 2.700 0 0 1 5.400 0zM19.400 15a2.700 2.700 0 1 1-5.400 0 2.700 2.700 0 0 1 5.400 0zM10.200 17V6l9.200-2v11", round: "M12 4.500a7.500 7.500 0 1 1-7.500 7.500M12 8v4l2.500 2", play: "M8.500 5.800v12.400l10-6.200z", pause: "M9 5.500v13M15 5.500v13", stop: "M7 7h10v10H7z",
  check: "M5.500 12.500l4 4 9-9.500", star: "M12 3.500c.6 5 3.500 7.900 8.500 8.500-5 .6-7.900 3.500-8.500 8.500-.6-5-3.500-7.900-8.500-8.500 5-.6 7.900-3.500 8.500-8.500z", link: "M13.500 5h5.500v5.500M19 5l-8.500 8.500M10 6H6.500A1.500 1.500 0 0 0 5 7.500v10A1.500 1.500 0 0 0 6.500 19h10a1.500 1.500 0 0 0 1.500-1.500V14", text: "M5 7.500h14M5 12h14M5 16.500h8"};
function icon(n){ const s = document.createElementNS("http://www.w3.org/2000/svg", "svg"), p = document.createElementNS(s.namespaceURI, "path"); for (const [k, v] of Object.entries({viewBox: "0 0 24 24", width: 20, height: 20, fill: "none", stroke: "currentColor", "stroke-width": /more|grip/.test(n) ? 2.6 : 1.6, "stroke-linecap": "round", "stroke-linejoin": "round", "aria-hidden": "true"})) s.setAttribute(k, v); p.setAttribute("d", PATHS[n]); s.append(p); return s; }
const ic = (n, title, onclick, o = {}) => h("button", {type: "button", class: "ic", title, "aria-label": title, onclick, ...o}, icon(n));

/* the same as a piece of HTML */
const svg = n => icon(n).outerHTML;

async function ask(what, o = {}){
  let r, j = {};
  try { r = await fetch("/api/" + what, {method: "POST", ...o}); j = await r.json(); } catch { throw Error("Terra Nova has stopped. Close this window and open Terra Nova again."); }
  if (!r.ok) throw Object.assign(Error(j.error), {code: r.status});
  return j;
}
const say = (text, ms) => toast(text, null, ms || 1e8);
const tell = what => ask(what).catch(e => say(e.message, 9000));

/* what the program knows; it sends this again whenever something changes */
let state = null;
const watchers = [], page = document.body.dataset.page, still = matchMedia("(prefers-reduced-motion: reduce)").matches;
function watch(fn){ watchers.push(fn); if (state) fn(state); }
function listen(leave){ new EventSource("/api/live").onmessage = async e => { state = JSON.parse(e.data); if (state.leaving) { await leave?.(); return close(); } for (const fn of watchers) fn(state); }; }

const two = n => String(n).padStart(2, "0");
function clock(secs){ // 45:00, or 1:05:00
  secs = Math.max(0, Math.ceil(secs - .05)); const h = secs / 3600 | 0, m = secs / 60 % 60 | 0;
  return (h ? h + ":" + two(m) : m) + ":" + two(secs % 60);
}
function spell(secs){ // 1 h 5 min
  const m = Math.round(secs / 60), h = m / 60 | 0; return h ? h.toLocaleString() + " h" + (m % 60 ? " " + m % 60 + " min" : "") : m + " min";
}
/* the time to show: what's left, or on the stopwatch what went by */
const shown = t => t.open && t.phase === "focus" ? clock(Math.floor(t.total - left(t) + .05)) : clock(left(t));
const left = t => t.running ? Math.max(0, (t.end - Date.now()) / 1000) : t.left;
