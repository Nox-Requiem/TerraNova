for (const [s, n] of [["#b-side", "side"], ["#b-look", "look"], ["#b-set", "set"], ["#todo form .ic", "plus"]]) $(s).append(icon(n));
/* ---------- keeping it: every change goes to the program, which writes it to disk */
let B, rev = 0, saving = null, dirty = false, wait, past = [], future = [], shot = "";
async function flush(last){
  clearTimeout(wait);
  if (saving && !last) return saving;
  if (!dirty) return;
  dirty = false;
  const body = JSON.stringify(B);
  saving = ask("board?rev=" + rev, {body, keepalive: !!last && body.length < 60000}).then(j => { rev = j.rev; }, async e => {
    if (e.code === 409) { await fetchBoard(); draw(); toast("This board was changed in another window, so you now see that one."); }
    else { dirty = true; toast(e.message, null, 9000); wait = setTimeout(flush, 5000); }
  });
  await saving; saving = null;
  if (dirty && !last) wait = setTimeout(flush, 200);
}
const keep = () => { dirty = true; clearTimeout(wait); wait = setTimeout(flush, 250); };
const picture = () => JSON.stringify({...B, projects: B.projects.map(p => ({...p, shut: undefined})), look: undefined, side: undefined, view: undefined, only: undefined}); // all that Undo is about
/* after a change: remember how it was, save, and show it */
function commit(again = true){
  const now = picture();
  if (now !== shot) { past.push(shot); if (past.length > 60) past.shift(); future = []; shot = now; }
  keep(); if (again) draw();
}
function step(from, to){
  if (!from.length) return;
  to.push(shot); shot = from.pop();
  const {look, side, view, only, projects} = B; B = {...JSON.parse(shot), look, side, view, only}; for (const p of B.projects) p.shut = !!projects.find(x => x.id === p.id)?.shut; keep(); draw();
}
const undo = () => step(past, future), redo = () => step(future, past);
function fresh(){
  return {v: 3, lanes: LANES.map(([n, k]) => ({id: id(), n, k})), tags: [], projects: [], todo: [], notes: [], side: true, view: "", look: {}};
}
/* anything that isn't a board as we know it is mended rather than trusted; it may come from a file */
function mend(d){
  const list = v => Array.isArray(v) ? v.filter(x => x && typeof x === "object") : [], str = (v, n = 5000) => String(v ?? "").slice(0, n), seen = new Set();
  const own = v => { let i = str(v, 40); if (!/^[\w-]+$/.test(i) || seen.has(i)) i = id(); seen.add(i); return i; }, color = c => /^#[0-9a-f]{6}$/i.test(c) ? c : "#b9a27a";
  const b = {v: 3, side: d.side !== false, view: str(d.view, 40), only: str(d.only, 40), look: d.look && typeof d.look === "object" ? d.look : {}};
  b.lanes = list(d.lanes).map(l => ({id: own(l.id), n: str(l.n, 60) || "Lane", k: ["done", "dream"].includes(l.k) ? l.k : undefined}));
  if (!b.lanes.length) b.lanes = fresh().lanes;
  b.tags = list(d.tags).map(t => ({id: own(t.id), n: str(t.n, 40) || "Label", c: color(t.c)}));
  b.projects = list(d.projects).map(p => ({id: own(p.id), n: str(p.n, 80) || "Project", c: color(p.c), shut: !!p.shut, cards: list(p.cards).map(c => ({id: own(c.id), l: b.lanes.some(l => l.id === c.l) ? c.l : b.lanes[0].id, t: str(c.t, 500), n: str(c.n, 50000), g: (Array.isArray(c.g) ? c.g : []).filter(g => b.tags.some(t => t.id === g)), s: list(c.s).map(s => ({id: own(s.id), t: str(s.t, 500), d: !!s.d}))}))}));
  // 0.1.0 put four labels on every new board. Those never used go again
  if (!(d.v >= 2)) b.tags = b.tags.filter(t => !(OLD_TAGS[t.n] === t.c) || b.projects.some(p => p.cards.some(c => c.g.includes(t.id))));
  // until 0.3.3 there were ready-made lists for the app stores, with a label each
  if (!(d.v >= 3)) b.tags = b.tags.filter(t => !/^(Google Play|Microsoft Store)$/.test(t.n) || b.projects.some(p => p.cards.some(c => c.g.includes(t.id))));
  b.todo = list(d.todo).map(t => ({id: own(t.id), t: str(t.t, 500), d: !!t.d})); b.notes = list(d.notes).map(t => ({id: own(t.id), t: str(t.t), at: +t.at || Date.now()}));
  return b;
}
async function fetchBoard(){
  const j = await (await fetch("/api/board")).json(); if (j.error) throw Error(j.error);
  rev = j.rev; B = mend(j.doc || fresh()); shot = picture(); Look.load(B.look);
}
addEventListener("pagehide", () => flush(true));

/* ---------- small things */
let toastTimer;
function toast(text, act, ms = 6000){
  const t = $("#toast"); (($("dialog[open]")) || document.body).append(t);
  t.replaceChildren(h("span", {}, text), act ? h("button", {type: "button", class: "quiet", onclick(){ act[1](); t.replaceChildren(); }}, act[0]) : ""); clearTimeout(toastTimer); toastTimer = setTimeout(() => t.replaceChildren(), ms);
}
const undoable = text => toast(text, ["Undo", undo]);
const cheer = (from, to) => { if (laneOf(to)?.k === "done" && laneOf(from)?.k !== "done") Look.cheer(); }; // the stars are glad when a card gets done
const cardsOf = p => p.cards.length, laneOf = i => B.lanes.find(l => l.id === i), doneIn = p => p.cards.filter(c => laneOf(c.l)?.k === "done").length;
function find(cid){ for (const p of B.projects) { const c = p.cards.find(c => c.id === cid); if (c) return [c, p]; } return []; }
function grow(t){ t.style.height = "auto"; t.style.height = t.scrollHeight + 2 + "px"; }
function menu(at, items){
  const m = $("#menu"); m.replaceChildren(...items.filter(Boolean).map(([text, fn, cls]) => h("button", {type: "button", role: "menuitem", class: cls || "", onclick(){ shutMenu(); fn(); }}, text)));
  m.hidden = false; m.from = at; const r = at.getBoundingClientRect(); m.style.left = Math.max(8, Math.min(innerWidth - m.offsetWidth - 8, r.right - m.offsetWidth)) + "px"; m.style.top = (r.bottom + m.offsetHeight + 12 > innerHeight ? Math.max(8, r.top - m.offsetHeight - 6) : r.bottom + 6) + "px"; $("button", m)?.focus();
}
function shutMenu(){ const m = $("#menu"); if (!m.hidden) { m.hidden = true; if (m.contains(document.activeElement)) m.from?.focus(); } }
addEventListener("pointerdown", e => { if (!e.target.closest("#menu")) shutMenu(); }, true);
$("#menu").onkeydown = e => { const b = $$("#menu button"), i = b.indexOf(document.activeElement); if (e.key === "ArrowDown" || e.key === "ArrowUp") { e.preventDefault(); b[(i + (e.key === "ArrowDown" ? 1 : -1) + b.length) % b.length].focus(); } else if (e.key === "Escape" || e.key === "Tab") { e.preventDefault(); e.stopPropagation(); shutMenu(); } };
function openDlg(cls, ...kids){ const d = $("#dlg"); d.className = cls; d.replaceChildren(...kids.flat().filter(Boolean)); if (!d.open) d.showModal(); return d; }
const shutDlg = () => $("#dlg").close();
$("#dlg").addEventListener("pointerdown", e => { if (e.target === $("#dlg")) $("#dlg").away = true; });
$("#dlg").addEventListener("click", e => { if (e.target === $("#dlg") && $("#dlg").away) shutDlg(); $("#dlg").away = false; });
$("#dlg").addEventListener("close", () => { document.body.append($("#toast")); const f = $("#dlg").closed; $("#dlg").closed = null; f?.(); });
function askText(title, value, go, okText = "Save"){
  const inp = h("input", {maxlength: "80", value, "aria-label": title});
  openDlg("small", h("form", {onsubmit(e){ e.preventDefault(); const v = inp.value.trim(); if (!v) return inp.focus(); shutDlg(); go(v); }}, h("h2", {}, title), inp, h("div", {class: "row"}, h("button", {type: "button", class: "quiet", onclick: shutDlg}, "Cancel"), h("button", {class: "go"}, okText)))); inp.focus(); inp.select();
}

/* ---------- dragging: cards, lanes, projects, to-dos and steps all go the same way */
let drag = null;
function dragging(box, o){ // o: item, handle, into (places it may go), across, done(el)
  box.addEventListener("pointerdown", e => {
    if (e.button || drag || !e.target.closest(o.handle) || e.target.closest(o.not || "nothing")) return;
    const el = e.target.closest(o.item); if (!el) return;
    drag = {el, o, x: e.clientX, y: e.clientY, id: e.pointerId, touch: e.pointerType === "touch", at: Date.now()};
  });
}
function lift(e){
  const d = drag, r = d.el.getBoundingClientRect(); d.on = true; d.dx = d.x - r.left; d.dy = d.y - r.top; d.home = [d.el.parentNode, d.el.nextSibling];
  d.ghost = d.el.cloneNode(true); d.ghost.classList.add("ghost"); d.ghost.removeAttribute("id"); d.ghost.style.width = r.width + "px"; d.ghost.style.height = Math.min(r.height, 260) + "px"; (d.el.closest("dialog") || document.body).append(d.ghost);
  d.el.classList.add("gap"); document.body.classList.add("dragging"); getSelection().removeAllRanges(); try { document.documentElement.setPointerCapture(d.id); } catch {}
}
function follow(){
  const d = drag; if (!d?.on) return;
  d.ghost.style.transform = `translate(${d.cx - d.dx}px,${d.cy - d.dy}px)`;
  let into = null; // the place under the pointer, or the nearest one
  for (const z of $$(d.o.into)) { const r = z.getBoundingClientRect(); if (!r.width) continue; const far = Math.max(r.left - d.cx, 0, d.cx - r.right) + Math.max(r.top - d.cy, 0, d.cy - r.bottom) * 1.5; if (!into || far < into[1]) into = [z, far]; }
  if (!into) return;
  const z = into[0], list = $$(":scope > " + d.o.item, z).filter(x => x !== d.el), before = list.find(x => { const r = x.getBoundingClientRect(); return d.o.across ? d.cx < r.left + r.width / 2 : d.cy < r.top + Math.min(r.height, 200) / 2; });
  if (before ? d.el.nextElementSibling !== before || d.el.parentNode !== z : d.el.parentNode !== z || list.length && list[list.length - 1].compareDocumentPosition(d.el) & 2) { if (before) z.insertBefore(d.el, before); else if (list.length) list[list.length - 1].after(d.el); else z.prepend(d.el); }
  $$(".over").forEach(x => x.classList.remove("over")); z.classList.add("over");
}
function edges(){ // near an edge the board scrolls along
  const d = drag; if (!d?.on) return;
  const b = d.el.closest("dialog, aside") || $("#board"), r = b.getBoundingClientRect(), v = (p, a, z) => p < a + 60 ? -(a + 60 - p) / 5 : p > z - 60 ? (p - z + 60) / 5 : 0;
  b.scrollBy(Math.max(-16, Math.min(16, v(d.cx, r.left, r.right))), Math.max(-16, Math.min(16, v(d.cy, r.top, r.bottom)))); follow(); requestAnimationFrame(edges);
}
addEventListener("pointermove", e => {
  const d = drag; if (!d || e.pointerId !== d.id) return;
  if (!d.on) { if (Math.hypot(e.clientX - d.x, e.clientY - d.y) < 6) return; lift(e); d.cx = e.clientX; d.cy = e.clientY; requestAnimationFrame(edges); }
  d.cx = e.clientX; d.cy = e.clientY; follow();
});
function drop(ok){
  const d = drag; drag = null; if (!d?.on) return;
  d.ghost.remove(); d.el.classList.remove("gap"); document.body.classList.remove("dragging"); $$(".over").forEach(x => x.classList.remove("over"));
  if (ok) { quiet = Date.now(); d.o.done(d.el); } else d.home[0].insertBefore(d.el, d.home[1]);
}
$("#board").addEventListener("scroll", e => $("#lanes").classList.toggle("over-cards", e.target.scrollTop > 3), {passive: true}); // the names of the lanes stay, and need something behind them
let quiet = 0; // the click that ends a drag opens nothing
addEventListener("pointerup", e => { if (drag && e.pointerId === drag.id) drop(true); });
addEventListener("pointercancel", () => drop(false));
addEventListener("click", e => { if (Date.now() - quiet < 80) { e.stopPropagation(); e.preventDefault(); } }, true);
const order = (list, els) => { const at = new Map([...els].map((e, i) => [e.dataset.id, i])); list.sort((a, b) => (at.get(a.id) ?? 1e6) - (at.get(b.id) ?? 1e6)); };

/* ---------- the board */
function draw(){
  const f = document.activeElement?.dataset?.key, q = $("#find").value.trim().toLowerCase();
  if (B.view && !B.projects.some(p => p.id === B.view)) B.view = "";
  if (B.only && !B.tags.some(t => t.id === B.only)) B.only = "";
  const show = B.projects.filter(p => !B.view || p.id === B.view), n = B.lanes.length;
  $("#wide").style.setProperty("--n", n); $("#wide").classList.toggle("one", !!B.view);
  $("#views").replaceChildren(h("button", {type: "button", "aria-pressed": String(!B.view), "data-key": "v", onclick(){ B.view = ""; view("board"); keep(); draw(); }}, "All projects"),
    ...B.projects.map(p => h("button", {type: "button", "aria-pressed": String(B.view === p.id), "data-key": "v" + p.id, style: "--c:" + p.c, onclick(){ B.view = p.id; view("board"); p.shut = false; keep(); draw(); }}, h("i", {class: "dot"}), p.n)), ic("plus", "Add a project", newProject));
  $("#panes").replaceChildren(...B.lanes.map(l => h("div", {class: "pane " + (l.k || "")})));
  $("#lanes").replaceChildren(...B.lanes.map((l, i) => h("div", {class: "lane " + (l.k || ""), "data-id": l.id}, h("h2", {title: "Drag to move this lane"}, l.k === "dream" ? icon("star") : "", h("span", {}, l.n)), h("small", {}, show.reduce((s, p) => s + p.cards.filter(c => c.l === l.id).length, 0)), ic("more", "Lane menu", e => laneMenu(e.currentTarget, l, i), {"data-key": "l" + l.id}))), ic("plus", "Add a lane", () => askText("New lane", "", v => { B.lanes.push({id: id(), n: v}); commit(); }, "Add")));
  const hit = c => (!B.only || c.g.includes(B.only)) && (!q || [c.t, c.n, ...c.s.map(s => s.t)].join("\n").toLowerCase().includes(q));
  $("#rows").replaceChildren(...show.map(p => {
    const d = doneIn(p), all = cardsOf(p), shut = p.shut && !B.view && !q;
    return h("section", {class: "proj" + (shut ? " shut" : ""), "data-id": p.id, style: "--c:" + p.c},
      h("div", {class: "bar"}, h("span", {class: "grip", title: "Drag to move this project"}, icon("grip")), h("button", {type: "button", class: "name", "aria-expanded": String(!shut), "data-key": "p" + p.id, title: shut ? "Open" : "Fold away", onclick(){ if (B.view) return; p.shut = !p.shut; keep(); draw(); }}, h("i", {class: "dot"}), h("h3", {}, p.n), B.view ? "" : icon("down")),
        all ? h("span", {class: "how", title: `${d} of ${all} done`}, h("i", {style: `width:${d / all * 100}%`})) : "", h("small", {}, all ? `${d} of ${all} done` : ""), ic("more", "Project menu", e => projMenu(e.currentTarget, p), {"data-key": "m" + p.id})),
      shut ? "" : h("div", {class: "cells"}, B.lanes.map(l => h("div", {class: "cell " + (l.k || ""), "data-p": p.id, "data-l": l.id}, p.cards.filter(c => c.l === l.id && hit(c)).map(c => cardOf(c, l)), h("button", {type: "button", class: "add", "data-key": "a" + p.id + l.id, "aria-label": `Add a card to ${l.n}, ${p.n}`, onclick: e => quickAdd(e.currentTarget, p, l)}, icon("plus"), h("span", {}, "Add"))))));
  }), !B.projects.length ? h("div", {class: "none"}, h("h2", {}, "A clear night"), h("p", {}, "Start with a project: anything you want to get done. It gets a row of its own, and its cards travel from To-Do to Done. Daydream is for what may come some day."), h("button", {type: "button", class: "go", onclick: newProject}, "Add your first project")) : B.view ? "" : h("button", {type: "button", class: "quiet newp", onclick: newProject}, icon("plus"), "Add a project"));
  $("#rows").classList.toggle("sifted", !!(q || B.only));
  const used = B.tags.filter(t => B.projects.some(p => p.cards.some(c => c.g.includes(t.id))));
  $("#sift")?.remove(); if (used.length) $("#wide").before(h("div", {id: "sift", role: "group", "aria-label": "Show only"}, h("span", {}, "Show"), h("button", {type: "button", "aria-pressed": String(!B.only), "data-key": "s", onclick(){ B.only = ""; keep(); draw(); }}, "Everything"), used.map(t => h("button", {type: "button", "aria-pressed": String(B.only === t.id), "data-key": "s" + t.id, style: "--c:" + t.c, onclick(){ B.only = B.only === t.id ? "" : t.id; keep(); draw(); }}, h("i", {class: "dot"}), t.n))));
  drawSide(); if (f) $(`[data-key="${CSS.escape(f)}"]`)?.focus({preventScroll: true});
}
function cardOf(c, l){
  const d = c.s.filter(s => s.d).length;
  return h("article", {class: "card", tabindex: "0", "data-id": c.id, "data-key": "c" + c.id, role: "button", onclick: () => editCard(c.id), onkeydown: e => cardKey(e, c)},
    c.g.length ? h("div", {class: "tags"}, B.tags.filter(t => c.g.includes(t.id)).map(t => h("span", {style: "--c:" + t.c}, t.n))) : "", h("p", {}, c.t), c.n || c.s.length ? h("div", {class: "meta"}, c.n ? h("span", {title: "Has notes"}, icon("text")) : "", c.s.length ? h("span", {class: d === c.s.length ? "all" : ""}, icon("check"), `${d}/${c.s.length}`) : "") : "");
}
function cardKey(e, c){
  if (e.key === "Enter" || e.key === " ") { e.preventDefault(); return editCard(c.id); }
  const [, p] = find(c.id), i = B.lanes.findIndex(l => l.id === c.l);
  if (e.key === "Delete") { e.preventDefault(); return dropCard(c.id); }
  if (!e.ctrlKey || !e.key.startsWith("Arrow")) return;
  e.preventDefault();
  if (e.key === "ArrowLeft" || e.key === "ArrowRight") { const l = B.lanes[i + (e.key === "ArrowLeft" ? -1 : 1)]; if (!l) return; cheer(c.l, l.id); c.l = l.id; }
  else { const same = p.cards.filter(x => x.l === c.l), o = same[same.indexOf(c) + (e.key === "ArrowUp" ? -1 : 1)]; if (!o) return; const a = p.cards.indexOf(c), b = p.cards.indexOf(o); [p.cards[a], p.cards[b]] = [o, c]; }
  commit();
}
function dropCard(cid){ const [c, p] = find(cid); p.cards.splice(p.cards.indexOf(c), 1); commit(); undoable(`“${c.t.slice(0, 40)}” is gone.`); }
function quickAdd(b, p, l){
  const t = h("textarea", {rows: "2", maxlength: "500", placeholder: "What needs doing?", "aria-label": "New card"}), box = h("div", {class: "card new"}, t);
  const put = again => { const v = t.value.trim(); if (v) { p.cards.push({id: id(), l: l.id, t: v, n: "", g: B.only ? [B.only] : [], s: []}); cheer("", l.id); commit(); if (again) { const n = $(`[data-key="a${p.id}${l.id}"]`); if (n) quickAdd(n, p, l); } } else if (box.isConnected) { box.remove(); b.hidden = false; } };
  let over = false; t.oninput = () => grow(t); t.onkeydown = e => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); over = true; put(true); } else if (e.key === "Escape") { over = true; t.value = ""; put(); b.focus(); } }; t.onblur = () => { if (!over) { over = true; put(); } };
  b.before(box); b.hidden = true; t.focus();
}
dragging($("#rows"), {item: ".card", handle: ".card:not(.new)", into: ".cell", done(el){
  const [c, from] = find(el.dataset.id), z = el.parentNode, to = B.projects.find(p => p.id === z.dataset.p); from.cards.splice(from.cards.indexOf(c), 1); cheer(c.l, z.dataset.l); c.l = z.dataset.l;
  const next = el.nextElementSibling?.dataset?.id, prev = el.previousElementSibling?.dataset?.id, a = to.cards.findIndex(x => x.id === next), b = to.cards.findIndex(x => x.id === prev); // beside its neighbors, also when others are hidden
  to.cards.splice(a >= 0 ? a : b >= 0 ? b + 1 : to.cards.length, 0, c); commit();
}});
dragging($("#rows"), {item: ".proj", handle: ".grip", into: "#rows", done(){ order(B.projects, $$("#rows .proj")); commit(); }});
dragging($("#lanes"), {item: ".lane", handle: ".lane", not: "button", into: "#lanes", across: true, done(){ order(B.lanes, $$("#lanes .lane")); commit(); }});

function shift(list, i, by){ const [x] = list.splice(i, 1); list.splice(i + by, 0, x); commit(); }
function laneMenu(at, l, i){
  menu(at, [["Rename", () => askText("Rename this lane", l.n, v => { l.n = v; commit(); })], i > 0 && ["Move left", () => shift(B.lanes, i, -1)], i < B.lanes.length - 1 && ["Move right", () => shift(B.lanes, i, 1)],
    [l.k === "done" ? "✓ Cards here are done" : "Cards here are done", () => { l.k = l.k === "done" ? undefined : "done"; commit(); }], [l.k === "dream" ? "✓ Cards here are dreams" : "Cards here are dreams", () => { l.k = l.k === "dream" ? undefined : "dream"; commit(); }],
    B.lanes.length > 1 && ["Remove this lane", () => { const to = B.lanes[i ? i - 1 : 1]; let n = 0; for (const p of B.projects) for (const c of p.cards) if (c.l === l.id) { c.l = to.id; n++; } B.lanes.splice(i, 1); commit(); undoable(`${l.n} is gone.${n ? ` Its ${n === 1 ? "card is" : n + " cards are"} in ${to.n} now.` : ""}`); }, "bad"]]);
}
function projMenu(at, p){
  const i = B.projects.indexOf(p);
  menu(at, [["Focus on this project", () => focusOn(p)], ["Name and color", () => projDlg(p)], i > 0 && ["Move up", () => shift(B.projects, i, -1)], i < B.projects.length - 1 && ["Move down", () => shift(B.projects, i, 1)],
    doneIn(p) > 0 && ["Clear its done cards", () => { const n = doneIn(p); p.cards = p.cards.filter(c => laneOf(c.l)?.k !== "done"); commit(); undoable(n === 1 ? "One done card cleared." : n + " done cards cleared."); }], ["Remove this project", () => { B.projects.splice(i, 1); commit(); undoable(`${p.n} is gone${p.cards.length ? ", with its cards" : ""}.`); }, "bad"]]);
}
const COLORS = ["#d9b06a", "#c98a5a", "#d9786c", "#d088a8", "#b592dc", "#8d8fe0", "#6aa5e8", "#62bcc4", "#5fb98a", "#a5b86a", "#b9b3a6"];
const swatches = (now, go) => { const box = h("div", {class: "swatches", role: "group", "aria-label": "Color"}); const fill = c => box.replaceChildren(...COLORS.map((x, i) => h("button", {type: "button", style: "--c:" + x, "aria-pressed": String(x === c), "aria-label": "Color " + (i + 1), onclick(){ go(x); fill(x); }})), h("label", {class: COLORS.includes(c) ? "" : "on", title: "Another color", style: "--c:" + c}, icon("plus"), h("input", {type: "color", value: c, "aria-label": "Another color", oninput(e){ go(e.target.value); }, onchange(e){ fill(e.target.value); }}))); fill(now); return box; };
function newProject(){ projDlg(null); }
function projDlg(p){
  let c = p?.c || COLORS[B.projects.length * 3 % COLORS.length]; const inp = h("input", {maxlength: "80", value: p?.n || "", placeholder: "What is it called?", "aria-label": "Name"});
  openDlg("small", h("form", {onsubmit(e){ e.preventDefault(); const n = inp.value.trim(); if (!n) return inp.focus(); shutDlg(); if (p) { p.n = n; p.c = c; } else { p = {id: id(), n, c, shut: false, cards: []}; B.projects.push(p); if (B.view) B.view = p.id; } commit(); $(`.proj[data-id="${p.id}"]`)?.scrollIntoView({block: "nearest"}); }},
    h("h2", {}, p ? "Name and color" : "New project"), h("label", {class: "f"}, h("span", {}, "Name"), inp), h("div", {class: "f"}, h("span", {}, "Color"), swatches(c, v => c = v)),
    h("div", {class: "row"}, h("button", {type: "button", class: "quiet", onclick: shutDlg}, "Cancel"), h("button", {class: "go"}, p ? "Save" : "Add"))));
  inp.focus();
}

/* one card, opened */
function editCard(cid){
  const [c, p] = find(cid); if (!c) return; const was = c.l;
  const t = h("textarea", {class: "title", rows: "1", maxlength: "500", "aria-label": "Title", oninput(){ grow(t); if (t.value.trim()) c.t = t.value.trim(); keep(); }, onkeydown(e){ if (e.key === "Enter") { e.preventDefault(); n.focus(); } }}), n = h("textarea", {rows: "4", maxlength: "50000", placeholder: "Notes, links, anything worth keeping with it", "aria-label": "Notes", oninput(){ grow(n); c.n = n.value; keep(); links(); }}); t.value = c.t; n.value = c.n;
  const web = h("div", {class: "web"}), links = () => web.replaceChildren(...[...new Set(c.n.match(/https?:\/\/[^\s<>"]+[^\s<>".,;:!?)]/g) || [])].slice(0, 8).map(u => h("button", {type: "button", class: "quiet", title: u, onclick: () => tell("open?url=" + encodeURIComponent(u))}, icon("link"), u.replace(/^https?:\/\/(www\.)?/, "").slice(0, 48)))); links();
  const tags = h("div", {class: "pick", role: "group", "aria-label": "Labels"}), drawTags = () => tags.replaceChildren(...B.tags.map(g => h("button", {type: "button", "aria-pressed": String(c.g.includes(g.id)), style: "--c:" + g.c, onclick(){ c.g = c.g.includes(g.id) ? c.g.filter(x => x !== g.id) : [...c.g, g.id]; keep(); drawTags(); }}, h("i", {class: "dot"}), g.n)), h("form", {onsubmit(e){ e.preventDefault(); const v = $("input", e.target).value.trim(); if (!v) return; let g = B.tags.find(t => t.n.toLowerCase() === v.toLowerCase()); if (!g) B.tags.push(g = {id: id(), n: v, c: COLORS[B.tags.length * 4 % COLORS.length]}); if (!c.g.includes(g.id)) c.g = [...c.g, g.id]; keep(); drawTags(); $("input", tags).focus(); }}, h("input", {maxlength: "40", placeholder: "New label", "aria-label": "New label"}))); drawTags();
  const steps = h("ul", {class: "steps"}), drawSteps = f => { steps.replaceChildren(...c.s.map(s => tick(s, "step", () => { keep(); drawSteps(); }, () => { c.s.splice(c.s.indexOf(s), 1); keep(); drawSteps(); }))); if (f) $("#dlg .addstep").focus(); }; drawSteps();
  dragging(steps, {item: ".tk", handle: ".grip", into: "#dlg .steps", done(){ order(c.s, $$("#dlg .tk")); keep(); }});
  const pick = (label, list, now, go) => h("label", {class: "f"}, h("span", {}, label), h("select", {onchange(e){ go(e.target.value); keep(); }}, list.map(x => h("option", {value: x.id, selected: x.id === now}, x.n))));
  openDlg("cardbox", t, h("div", {class: "two"}, pick("Lane", B.lanes, c.l, v => c.l = v), pick("Project", B.projects, p.id, v => { const [, a] = find(cid); a.cards.splice(a.cards.indexOf(c), 1); B.projects.find(x => x.id === v).cards.push(c); })), h("div", {class: "f"}, h("span", {}, "Labels"), tags), h("div", {class: "f"}, h("span", {}, "Steps"), steps, h("form", {onsubmit(e){ e.preventDefault(); const i = $("input", e.target), v = i.value.trim(); if (v) { c.s.push({id: id(), t: v, d: false}); i.value = ""; keep(); drawSteps(true); } }}, h("input", {class: "addstep", maxlength: "500", placeholder: "Add a step", "aria-label": "Add a step"}))), h("div", {class: "f"}, h("span", {}, "Notes"), n, web),
    h("div", {class: "row"}, h("button", {type: "button", class: "quiet bad", onclick(){ $("#dlg").closed = () => { commit(false); dropCard(cid); }; shutDlg(); }}, "Delete"), h("button", {type: "button", class: "quiet", title: "Start the timer for this project", onclick(){ const [, q] = find(cid); shutDlg(); focusOn(q); }}, "Focus on this"), h("button", {type: "button", class: "go", onclick: shutDlg}, "Done")));
  $("#dlg").closed = () => { cheer(was, c.l); commit(); $(`[data-key="c${cid}"]`)?.focus({preventScroll: true}); }; grow(t); grow(n); $("#dlg .go").focus();
}
/* a line with a box to check: a to-do, or a step of a card */
function tick(s, what, change, gone){
  const t = h("textarea", {rows: "1", maxlength: "500", "aria-label": what === "step" ? "Step" : "To-do", oninput(){ grow(t); }, onkeydown(e){ if (e.key === "Enter" || e.key === "Escape") { e.preventDefault(); if (e.key === "Escape") t.value = s.t; e.stopPropagation(); t.blur(); } }, onblur(){ const v = t.value.trim(); if (v === s.t) return; if (!v) return gone(); s.t = v; change(); }}); t.value = s.t; requestAnimationFrame(() => grow(t));
  return h("li", {class: "tk" + (s.d ? " d" : ""), "data-id": s.id}, h("span", {class: "grip", title: "Drag to move"}, icon("grip")), h("input", {type: "checkbox", checked: s.d, "aria-label": s.t, "data-key": "k" + s.id, onchange(e){ s.d = e.target.checked; change(); }}), t, ic("x", "Remove", gone));
}

/* ---------- beside the board: the to-do list and the notes */
function drawSide(){
  document.body.classList.toggle("noside", !B.side); $("#b-side").setAttribute("aria-pressed", B.side);
  $("#todos").replaceChildren(...B.todo.map(t => tick(t, "todo", commit, () => { B.todo.splice(B.todo.indexOf(t), 1); commit(); undoable("To-do removed."); })));
  const d = B.todo.filter(t => t.d).length; $("#todo .foot").hidden = !B.todo.length; $("#todo .foot span").textContent = `${d} of ${B.todo.length} done`; $("#todo .foot button").hidden = !d;
  $("#noted").replaceChildren(...B.notes.map(noteOf)); $("#notes .foot").hidden = !B.notes.length; $("#notes .foot span").textContent = B.notes.length ? "Swipe a note to clear it" : ""; $("#notes .foot button").hidden = B.notes.length < 2;
}
function noteOf(n){
  const t = h("textarea", {rows: "1", maxlength: "5000", "aria-label": "Note", "data-key": "n" + n.id, oninput(){ grow(t); n.t = t.value; keep(); }, onblur(){ if (!n.t.trim()) return clearNote(n); commit(false); }}); t.value = n.t; requestAnimationFrame(() => grow(t));
  const li = h("li", {class: "note"}, t, h("small", {}, new Date(n.at).toLocaleDateString(undefined, {month: "long", day: "numeric"})), ic("x", "Clear this note", () => clearNote(n)));
  let s = null; // swiping it to either side clears it
  li.onpointerdown = e => { if (!e.button && !e.target.closest("button") && document.activeElement !== t) s = {x: e.clientX, y: e.clientY, id: e.pointerId, at: performance.now()}; };
  li.onpointermove = e => {
    if (!s || e.pointerId !== s.id) return; const x = e.clientX - s.x;
    if (!s.on) { if (Math.abs(e.clientY - s.y) > 10 && Math.abs(x) < 10) return s = null; if (Math.abs(x) < 8) return; s.on = true; li.setPointerCapture(s.id); li.classList.add("swiping"); getSelection().removeAllRanges(); }
    s.dx = x; li.style.transform = `translateX(${x}px) rotate(${x / 60}deg)`; li.style.opacity = Math.max(.15, 1 - Math.abs(x) / 260);
  };
  const end = ok => { if (!s) return; const d = s; s = null; if (!d.on) return; quiet = Date.now(); li.classList.remove("swiping"); t.blur(); const far = Math.abs(d.dx) > 90 || Math.abs(d.dx) > 36 && Math.abs(d.dx) / (performance.now() - d.at) > .6; if (ok && far) { li.style.transform = `translateX(${Math.sign(d.dx) * 420}px) rotate(${Math.sign(d.dx) * 8}deg)`; li.style.opacity = 0; setTimeout(() => clearNote(n), 190); } else { li.style.transform = ""; li.style.opacity = ""; } };
  li.onpointerup = () => end(true); li.onpointercancel = () => end(false); return li;
}
function clearNote(n){ const i = B.notes.findIndex(x => x.id === n.id); if (i < 0) return; const said = B.notes[i].t.trim(); B.notes.splice(i, 1); commit(); if (said) undoable("Note cleared."); }
$("#todo form").onsubmit = e => { e.preventDefault(); const i = $("#todo form input"), v = i.value.trim(); if (!v) return i.focus(); B.todo.push({id: id(), t: v, d: false}); i.value = ""; commit(); i.focus(); $("#todos").lastElementChild.scrollIntoView({block: "nearest"}); };
$("#todo .foot button").onclick = () => { const n = B.todo.filter(t => t.d).length; B.todo = B.todo.filter(t => !t.d); commit(); undoable(n === 1 ? "One to-do cleared." : n + " to-dos cleared."); };
$("#notes .foot button").onclick = () => { B.notes = []; commit(); undoable("All notes cleared."); };
{ const t = $("#notes form textarea"), put = () => { const v = t.value.trim(); if (!v) return; B.notes.unshift({id: id(), t: v, at: Date.now()}); t.value = ""; grow(t); commit(); }; t.oninput = () => grow(t); t.onkeydown = e => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); put(); } }; t.onblur = put; }
dragging($("#todos"), {item: ".tk", handle: ".grip", into: "#todos", done(){ order(B.todo, $$("#todos .tk")); commit(); }});
$("#b-side").onclick = () => { B.side = !B.side; keep(); drawSide(); };
let finding; $("#find").oninput = () => { clearTimeout(finding); finding = setTimeout(draw, 120); }; $("#find").onkeydown = e => { if (e.key === "Escape") { e.target.value = ""; draw(); } };
addEventListener("keydown", e => {
  const typing = e.target.closest?.("input:not([type=checkbox]),textarea,select"), k = e.key.toLowerCase();
  if (e.key === "Escape" && document.body.dataset.view !== "board" && !$("dialog[open],[popover]:popover-open") && !typing) view("board");
  else if (e.ctrlKey && k === "f") { e.preventDefault(); if (!$("#dlg").open) { view("board"); $("#find").focus(); } }
  else if (e.ctrlKey && !typing && !$("#dlg").open && (k === "z" || k === "y")) { e.preventDefault(); k === "y" || e.shiftKey ? redo() : undo(); }
});

/* ---------- themes */
const looks = new BroadcastChannel("look"), style = o => { Look.change(o); B.look = {...Look.set}; looks.postMessage(B.look); keep(); };
const slider = (label, v, lo, hi, go, unit = "%") => { const out = h("output", {}, v + unit); return h("label", {class: "f"}, h("span", {}, label, out), h("input", {type: "range", min: String(lo), max: String(hi), value: String(v), oninput(e){ out.textContent = e.target.value + unit; go(+e.target.value); }})); };
const sw = (label, on, go, more) => h("label", {class: "tick sw"}, h("input", {type: "checkbox", role: "switch", checked: on, onchange: e => go(e.target.checked)}), h("span", {}, label, more ? h("small", {}, more) : ""));
$("#b-look").onclick = () => lookDlg();
function lookDlg(top = 0){
  const s = Look.set, t = Look.theme(), again = () => lookDlg($("#dlg .scroll")?.scrollTop), tile = (k, x) => h("div", {class: "tile"}, h("button", {type: "button", "aria-pressed": String(s.theme === k && !s.mine), onclick(){ style({theme: k, mine: null}); again(); }}, thumbs[k + x.bg + x.acc] ||= Look.sample(x), h("span", {}, x.n)), x.id ? ic("x", "Delete this theme", () => { style({own: s.own.filter(o => o.id !== k), ...(s.theme === k ? {theme: "inkwell", mine: null} : {})}); again(); }) : "");
  const col = (k, label) => h("label", {class: "col"}, h("input", {type: "color", value: t[k], oninput: e => style({mine: {...Look.set.mine, [k]: e.target.value}}), onchange: again}), label), sky = t.s === "sky";
  openDlg("wide", h("div", {class: "scroll"}, h("h2", {}, "Themes"), Object.entries(THEMES).map(([g, l]) => [h("h3", {}, g), h("div", {class: "tiles"}, Object.entries(l).map(([k, x]) => tile(k, x)))]), s.own.length ? [h("h3", {}, "Your own"), h("div", {class: "tiles"}, s.own.map(x => tile(x.id, x)))] : "",
    h("h3", {}, "Make it yours"), h("div", {class: "cols"}, col("acc", "Buttons and titles"), col("bg", sky ? "The night" : "The paper"), col("pan", "Cards"), col("ink", "Letters"), col("a", sky ? "First glow" : "Stains"), col("b", sky ? "Second glow" : "Light")),
    s.mine ? h("div", {class: "row start"}, h("button", {type: "button", class: "go", onclick(){ askText("Name your theme", "My theme", v => { const k = "own-" + id(); style({own: [...Look.set.own, {id: k, n: v, s: t.s, chart: t.chart, bg: t.bg, pan: t.pan, ink: t.ink, acc: t.acc, a: t.a, b: t.b, rail: t.rail}], theme: k, mine: null}); $("#dlg").closed = () => lookDlg(1e6); }); }}, "Keep as my own theme"), h("button", {type: "button", class: "quiet", onclick(){ style({mine: null}); again(); }}, "Back to its own colors")) : "",
    h("div", {class: "two"}, h("label", {class: "f"}, h("span", {}, "Letters"), h("select", {onchange: e => style({font: e.target.value})}, Object.entries(FONTS).map(([k, f]) => h("option", {value: k, selected: s.font === k}, f[0])))), slider("Size of the letters", s.size, 80, 140, v => style({size: v})), slider(sky ? "Brightness of the sky" : "Light on the paper", s.bright, 20, 140, v => style({bright: v})), slider("How solid the cards are", s.solid, 20, 100, v => style({solid: v}))),
    h("div", {class: "two"}, sky ? sw("Stars", s.stars, v => style({stars: v})) : "", sky ? sw("Twinkling and falling stars", s.move, v => style({move: v})) : "", t.chart ? sw("Star chart in the background", s.chart, v => style({chart: v})) : "")), h("div", {class: "row"}, h("button", {type: "button", class: "go", onclick: shutDlg}, "Done")));
  $("#dlg .scroll").scrollTop = top;
}
const thumbs = {};

/* ---------- settings: labels, a copy of the board, updates */
function saveCopy(){ const a = h("a", {href: URL.createObjectURL(new Blob([JSON.stringify(B, null, 1)], {type: "application/json"})), download: `Terra Nova board ${new Date().toLocaleDateString("sv")}.json`}); a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 9000); }
/* nothing goes before this was read and agreed to; Cancel has the focus */
function clearDlg(){
  const n = B.projects.length, c = B.projects.reduce((s, p) => s + cardsOf(p), 0), many = (n, w) => n === 1 ? "1 " + w : n + " " + w + "s", too = h("input", {type: "checkbox"}), no = h("button", {type: "button", class: "quiet", onclick: () => setDlg()}, "Cancel");
  openDlg("small", h("h2", {}, "Clear the entire board?"), h("p", {class: "warn"}, n ? `This clears the entire board: ${n === 1 ? "your project" : `all ${n} projects`}${c ? ` and ${c === 1 ? "the card" : `all ${c} cards`} in ${n === 1 ? "it" : "them"}, with their notes and steps` : ""}.` : "There are no projects on the board. Check the box below to clear the rest."), B.todo.length || B.notes.length ? h("label", {class: "tick"}, too, h("span", {}, "Also clear the to-do list and the notes", h("small", {}, `${many(B.todo.length, "to-do")}, ${many(B.notes.length, "note")}`))) : "",
    h("p", {class: "fine"}, "Your lanes, labels and statistics stay. Undo brings the board back, but only until you close Terra Nova."), h("div", {class: "row"}, h("button", {type: "button", class: "quiet", onclick: saveCopy}, "Save a copy first"), no,
      h("button", {type: "button", class: "go bad", onclick(){ if (!n && !too.checked) return too.focus(); B.projects = []; B.view = B.only = ""; B.tags = B.tags.filter(t => !/^(Google Play|Microsoft Store)$/.test(t.n)); if (too.checked) { B.todo = []; B.notes = []; } commit(); shutDlg(); toast("The board is clear.", ["Undo", undo], 20000); }}, "Clear it all")));
  no.focus();
}
$("#b-set").onclick = () => setDlg();
function setDlg(){
  const tags = h("ul", {class: "taglist"}), drawTags = () => tags.replaceChildren(...B.tags.map(t => h("li", {}, h("input", {type: "color", value: t.c, "aria-label": "Color of " + t.n, oninput(e){ t.c = e.target.value; keep(); }}), h("input", {value: t.n, maxlength: "40", "aria-label": "Name", oninput(e){ if (e.target.value.trim()) t.n = e.target.value.trim(); keep(); }}), ic("x", "Remove this label", () => { B.tags.splice(B.tags.indexOf(t), 1); for (const p of B.projects) for (const c of p.cards) c.g = c.g.filter(g => g !== t.id); commit(); drawTags(); })))); drawTags();
  const file = h("input", {type: "file", accept: ".json,application/json", hidden: true, async onchange(){ try { const d = JSON.parse(await file.files[0].text()); if (!d || !Array.isArray(d.projects)) throw 0; const look = B.look; B = mend(d); if (!d.look) B.look = look; commit(); Look.load(B.look); shutDlg(); undoable("The board from that file is here."); } catch { toast("That file isn't a Terra Nova board."); } }});
  const ups = h("div", {class: "ups"}); ups.id = "ups";
  openDlg("small", h("div", {class: "scroll"}, h("h2", {}, "Settings"), h("h3", {}, "Labels"), tags, h("button", {type: "button", class: "quiet", onclick(){ B.tags.push({id: id(), n: "New label", c: COLORS[B.tags.length * 4 % COLORS.length]}); commit(); drawTags(); const i = $$("input:not([type=color])", tags).pop(); i.focus(); i.select(); }}, "Add a label"),
    h("h3", {}, "Your board"), h("p", {}, "It's kept on this PC only, with a copy of each of the last 30 days you changed it."), h("div", {class: "row start"}, h("button", {type: "button", class: "quiet", onclick: saveCopy}, "Save a copy"), h("button", {type: "button", class: "quiet", onclick: () => file.click()}, "Open a copy"), h("button", {type: "button", class: "quiet bad", disabled: !B.projects.length && !B.todo.length && !B.notes.length, onclick: clearDlg}, "Clear the board"), file),
    h("h3", {}, "When you close it"), h("div", {class: "ups"}, sw("Let a running timer go on", !!state?.settings.linger, v => tell("settings?linger=" + +v), "Terra Nova then stays in the background until the time is up. Otherwise the timer pauses, and nothing keeps running.")), h("h3", {}, "Updates"), ups, h("h3", {}, "Keys"), h("p", {class: "keys"}, h("kbd", {}, "Ctrl"), " + ", h("kbd", {}, "arrows"), " move a card. ", h("kbd", {}, "Ctrl"), " + ", h("kbd", {}, "Z"), " undoes, ", h("kbd", {}, "Ctrl"), " + ", h("kbd", {}, "F"), " searches, ", h("kbd", {}, "Delete"), " removes a card."), h("p", {class: "fine"}, "Terra Nova is by Nox Requiem, and free (MIT). ", h("a", {href: "licenses.txt", target: "_blank"}, "Credits"))), h("div", {class: "row"}, h("button", {type: "button", class: "go", onclick: shutDlg}, "Done")));
  $("#dlg").closed = () => commit(); drawUps();
}
function drawUps(note){
  const box = $("#ups"); if (!box || !state) return; const u = state.update, s = state.settings, busy = u?.stage === "getting";
  if (state.store) return box.replaceChildren(h("p", {}, `Version ${state.version}. The Microsoft Store keeps it up to date.`));
  box.replaceChildren(sw("Look for new versions", s.checks, v => tell("settings?checks=" + +v)), sw("Install them by themselves", s.auto && s.checks, v => tell("settings?auto=" + +v), "They're ready the next time you open Terra Nova"),
    h("div", {class: "row start"}, h("button", {type: "button", class: "quiet", disabled: busy, async onclick(e){ e.target.disabled = true; try { const j = await ask("update-look"); drawUps(j.found ? "" : "You have the newest version."); } catch (x) { drawUps(x.message); } }}, "Look now"), h("span", {}, note || (u ? u.error || (busy ? `Getting ${u.version}… ${u.percent}%` : u.stage === "ready" ? `${u.version} is ready.` : `${u.version} is out.`) : `This is version ${state.version}.`))));
  $$("input", box)[1].disabled = !s.checks;
}
const topup = TopUpdate({app: "Terra Nova", button: $("#topup"), text: "It's fetched and checked, your board is saved, and Terra Nova opens again.", async look(){ const j = await ask("update-look"); for (let i = 0; j.found && !state.update && i < 20; i++) await new Promise(r => setTimeout(r, 150)); return j.found ? state.update?.version || "" : ""; },
  async go(){ const u = state.update; if (!u) return; if (!u.easy) return tell("open?url=" + encodeURIComponent(u.page)); await flush(); tell("update"); }});
let later = "";
function drawNewer(){
  $("#topup").hidden = !!state.store; const own = state.update?.stage === "getting" && state.settings.auto && !state.update.now; if (!own) topup.is(state.update?.version); topup.busy(state.update?.stage === "getting" ? `Getting it… ${state.update.percent}%` : "");
  const u = state.update, box = $("#newer"), [no, go] = $$("button", box), busy = u?.stage === "getting"; box.hidden = !u || !u.error && !(busy && u.now); /* that there is one is said by the button at the top (top.js) */ if (box.hidden) return;
  $("p", box).textContent = u.error || (busy ? `Getting Terra Nova ${u.version}… ${u.percent}%` : u.stage === "ready" ? `Terra Nova ${u.version} is ready. It starts the next time you open Terra Nova.` : `Terra Nova ${u.version} is out.`);
  no.hidden = busy; go.hidden = busy; no.onclick = () => { later = u.version + u.stage; box.hidden = true; }; go.textContent = u.easy ? u.stage === "ready" ? "Restart now" : u.error ? "Try again" : "Update" : "See it"; go.onclick = async () => { if (!u.easy) return tell("open?url=" + encodeURIComponent(u.page)); await flush(); tell("update"); };
}

/* ---------- the board, the timer and the statistics take turns */
function view(name){
  document.body.dataset.view = name; for (const [b, n] of [["#b-timer", "focus"], ["#b-stats", "stats"]]) $(b).setAttribute("aria-pressed", String(name === n));
  if (name === "stats") Stats.open();
}
$("#b-timer").prepend(icon("glass")); $("#b-stats").append(icon("stats"));
$("#b-timer").onclick = () => view(document.body.dataset.view === "focus" ? "board" : "focus"); $("#b-stats").onclick = () => view(document.body.dataset.view === "stats" ? "board" : "stats");
async function focusOn(p){ try { await ask("project?name=" + encodeURIComponent(p.n)); if (!state.timer.running) await ask("timer?do=play"); view("focus"); } catch (e) { toast(e.message); } }
{ const pill = () => { const t = state?.timer; if (!t) return; const s = t.ready ? "" : t.done ? "Done" : shown(t), out = $("#b-timer span"); if (out.textContent !== s) out.textContent = s; $("#b-timer").classList.toggle("going", t.running); }; watch(pill); setInterval(pill, 250); }

/* ---------- start */
(async () => {
  try { await fetchBoard(); } catch (e) { return toast(e.message, null, 1e9); }
  draw(); Look.start(); document.body.classList.add("up");
  watch(() => { drawNewer(); drawUps(); }); listen(flush);
})();
