/* Statistics: where the time went. */
const Stats = (() => {
  const add = (d, n) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
  const key = d => `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`;
  const date = k => new Date(...k.split("-").map((x, i) => x - (i === 1)));
  const fmt = (d, o) => d.toLocaleDateString(undefined, o);
  const today = () => { const d = new Date(); return new Date(d.getFullYear(), d.getMonth(), d.getDate()); };
  let slices = [], undated = [], version = null, span = "week", at = today(), sessions = [];

  // every entry cut at the full hours, so that days and hours get what is theirs
  function cut(entries){
    slices = []; sessions = [];
    for (const e of entries) {
      if (e.w) continue; // logged twice
      const d = new Date(e.s * 1000), name = e.p || "No project";
      if (e.done) sessions.push(key(d));
      if (e.x) { slices.push({day: key(d), hour: -1, n: e.n, p: name}); continue; }
      for (let s = e.s, end = e.s + e.n; s < end;) {
        const d = new Date(s * 1000), next = Math.min(end, s + 3600 - d.getMinutes() * 60 - d.getSeconds());
        slices.push({day: key(d), hour: d.getHours(), n: next - s, p: name}); s = next;
      }
    }
  }
  function range(){
    const y = at.getFullYear(), m = at.getMonth();
    if (span === "week") { const a = add(at, -((at.getDay() + 6) % 7)); return [a, add(a, 7)]; }
    if (span === "month") return [new Date(y, m, 1), new Date(y, m + 1, 1)];
    if (span === "year") return [new Date(y, 0, 1), new Date(y + 1, 0, 1)];
    const years = [...slices.map(s => +s.day.slice(0, 4)), ...undated.map(u => +u.from.slice(0, 4)), today().getFullYear()];
    return [new Date(Math.min(...years), 0, 1), new Date(Math.max(...years) + 1, 0, 1)];
  }

  async function load(){
    document.body.classList.add("loading");
    try { const j = await ask("time"); version = j.version; undated = j.undated; cut(j.entries); $("#toggl-drop").hidden = !j.imported && !j.entries.some(e => e.t); show(); }
    catch (e) { say(e.message, 0); }
    document.body.classList.remove("loading");
  }
  const seen = () => document.body.dataset.view === "stats";
  watch(s => { if (seen() && s.timer.log !== version) { version = s.timer.log; load(); } });

  function show(){
    const [a, b] = range(), ka = key(a), kb = key(b), mine = slices.filter(s => s.day >= ka && s.day < kb);
    const loose = span === "year" || span === "all" ? undated.filter(u => u.from >= ka && u.to < kb) : [];
    for (const x of document.querySelectorAll("[data-span]")) x.setAttribute("aria-pressed", x.dataset.span === span);
    $(".filters .when").style.visibility = span === "all" ? "hidden" : "";
    $("#next").disabled = b > today();
    const last = add(b, -1);
    $("#period").textContent = span === "week" ? `${fmt(a, {day: "numeric", month: "short"})} to ${fmt(last, {day: "numeric", month: "short", year: "numeric"})}` : span === "month" ? fmt(a, {month: "long", year: "numeric"}) : span === "year" ? a.getFullYear() : "";

    const byDay = {}; for (const s of mine) byDay[s.day] = (byDay[s.day] || 0) + s.n;
    const dated = mine.reduce((n, s) => n + s.n, 0), without = loose.reduce((n, u) => n + u.n, 0), days = Object.keys(byDay);
    $("#total").textContent = spell(dated + without);
    $("#total-label").textContent = span === "all" ? "in all" : "this " + span;
    const best = days.sort((x, y) => byDay[y] - byDay[x])[0], done = sessions.filter(d => d >= ka && d < kb).length;
    const facts = days.length ? [["Days you worked", days.length.toLocaleString()], ["Average of those", spell(dated / days.length)], ["Longest day", spell(byDay[best]), fmt(date(best), {day: "numeric", month: "short", ...(span === "all" && {year: "numeric"})})]] : [];
    if (done) facts.push(["Hourglasses run out", done.toLocaleString()]);
    $("#facts").replaceChildren(...facts.map(([k, v, more]) => { const d = document.createElement("div"), t = document.createElement("dt"), n = document.createElement("dd"); t.textContent = k; n.textContent = v; if (more) { const s = document.createElement("small"); s.textContent = more; n.append(s); } d.append(t, n); return d; }));
    $("#note").textContent = without ? `${spell(without)} of this came as a total without days, so it's ${span === "all" ? "only in the years and projects" : "in the total and the projects, not in the months"} below.` : "";

    let bars, title;
    if (span === "week" || span === "month") {
      title = "Each day"; bars = [];
      for (let d = a; d < b; d = add(d, 1)) bars.push({label: span === "week" ? fmt(d, {weekday: "short"}) : String(d.getDate()), long: fmt(d, {weekday: "long", day: "numeric", month: "long"}), n: byDay[key(d)] || 0});
    } else if (span === "year") {
      title = "Each month"; bars = Array.from({length: 12}, (_, m) => ({label: fmt(new Date(2024, m, 1), {month: "short"}), long: fmt(new Date(a.getFullYear(), m, 1), {month: "long", year: "numeric"}), n: 0}));
      for (const s of mine) bars[+s.day.slice(5, 7) - 1].n += s.n;
    } else {
      title = "Each year"; bars = [];
      for (let y = a.getFullYear(); y < b.getFullYear(); y++) bars.push({label: String(y), long: String(y), n: 0});
      for (const s of mine) bars[s.day.slice(0, 4) - a.getFullYear()].n += s.n;
      for (const u of loose) bars[u.from.slice(0, 4) - a.getFullYear()].n += u.n;
    }
    $("#days-title").textContent = title;
    columns($("#days"), bars, 250, title.slice(5));
    const hours = Array.from({length: 24}, (_, h) => ({label: hour(h), long: `${hour(h)} to ${hour((h + 1) % 24)}`, n: 0}));
    for (const s of mine) if (s.hour >= 0) hours[s.hour].n += s.n;
    columns($("#hours"), hours, 190, "hour");
    const per = {}; for (const s of [...mine, ...loose.map(u => ({p: u.p || "No project", n: u.n}))]) per[s.p] = (per[s.p] || 0) + s.n;
    let rows = Object.entries(per).map(([label, n]) => ({label, long: label, n})).sort((x, y) => y.n - x.n);
    if (rows.length > 9) { const rest = rows.slice(8); rows = [...rows.slice(0, 8), {label: "Other", long: rest.map(r => r.label).join(", "), n: rest.reduce((n, r) => n + r.n, 0)}]; }
    projects($("#st-projects"), rows, dated + without);
  }
  const hour = h => new Date(2024, 0, 1, h).toLocaleTimeString(undefined, {hour: "numeric"});

  function table(el, head, rows){
    const t = document.createElement("table"), r = (tag, cells) => { const tr = t.insertRow(); for (const c of cells) { const x = document.createElement(tag); x.textContent = c; tr.append(x); } };
    r("th", head); for (const c of rows) r("td", c);
    el.replaceChildren(t);
  }
  const nothing = el => { const p = document.createElement("p"); p.className = "snone"; p.textContent = "Nothing here yet."; el.replaceChildren(p); };

  const NS = "http://www.w3.org/2000/svg";
  function make(tag, at, text){ const e = document.createElementNS(NS, tag); for (const k in at) e.setAttribute(k, at[k]); if (text != null) e.textContent = text; return e; }
  function columns(el, bars, H, what){
    const max = Math.max(...bars.map(b => b.n));
    if ($("#as-table").checked) return table(el, [what[0].toUpperCase() + what.slice(1), "Focus time"], bars.filter(b => b.n).map(b => [b.long, spell(b.n)]));
    if (!max) return nothing(el);
    // clean steps, in minutes or hours
    const step = [600, 900, 1800, 3600, 7200, 10800, 14400, 21600, 36000, 72000, 90000, 180000, 360000, 720000, 900000, 1800000, 3600000].find(s => max / s <= 4) || 7200000, top = Math.ceil(max / step) * step;
    const W = el.clientWidth, L = 52, B = 26, T = 22, h = H - B - T, slot = (W - L) / bars.length, w = Math.min(24, Math.max(3, slot * .62)), y = n => T + h * (1 - n / top);
    const svg = make("svg", {width: W, height: H, role: "group", "aria-label": what + " by " + what});
    for (let n = 0; n <= top; n += step) {
      svg.append(make("line", {x1: L, x2: W, y1: Math.round(y(n)) + .5, y2: Math.round(y(n)) + .5, class: n ? "sgrid" : "base"}));
      svg.append(make("text", {x: L - 10, y: y(n) + 4, "text-anchor": "end"}, step < 3600 ? n / 60 + " min" : (n / 3600).toLocaleString() + " h"));
    }
    const widest = Math.max(...bars.map(b => b.label.length)) * 7.200 + 10, every = [1, 2, 3, 4, 6, 7, 12].find(n => n * slot >= widest) || 12;
    bars.forEach((b, i) => {
      const x = L + slot * (i + .5), g = make("g", {class: "bar1", tabindex: b.n ? 0 : -1, role: "img", "aria-label": `${b.long}: ${spell(b.n)}`});
      g.append(make("rect", {x: L + slot * i, y: T, width: slot, height: h, fill: "transparent"}));
      if (b.n) { const t = Math.min(y(b.n), T + h - 2), r = Math.min(4, w / 2, T + h - t); g.append(make("path", {class: "fill", d: `M${x - w / 2} ${T + h}V${t + r}q0 ${-r} ${r} ${-r}h${w - 2 * r}q${r} 0 ${r} ${r}V${T + h}z`})); }
      if (b.n === max) g.append(make("text", {x: Math.min(W - 24, Math.max(L + 24, x)), y: y(b.n) - 7, "text-anchor": "middle", class: "top"}, spell(b.n)));
      hint(g, b, () => [x, y(b.n)]);
      svg.append(g);
      if (i % every === 0) svg.append(make("text", {x, y: H - 7, "text-anchor": "middle"}, b.label));
    });
    el.replaceChildren(svg);
  }
  function projects(el, rows, all){
    if ($("#as-table").checked) return table(el, ["Project", "Focus time", "Share"], rows.map(r => [r.label, spell(r.n), Math.round(r.n / all * 100) + "%"]));
    if (!rows.length) return nothing(el);
    const box = document.createElement("div"); box.className = "rows";
    for (const r of rows) {
      const d = document.createElement("div"), a = document.createElement("span"), b = document.createElement("i"), c = document.createElement("span");
      d.tabIndex = 0; a.textContent = r.label; c.textContent = spell(r.n); const ours = B.projects.find(p => p.n === r.label); if (ours) b.style.background = ours.c; b.style.setProperty("--w", r.n / rows.reduce((m, x) => Math.max(m, x.n), 0));
      const cell = document.createElement("div"); cell.append(b, c); d.append(a, cell);
      hint(d, {n: r.n, long: `${r.long}, ${Math.round(r.n / all * 100)}%`}, () => null); box.append(d);
    }
    el.replaceChildren(box);
  }

  const tip = $("#tip");
  function hint(el, b, spot){
    const on = () => {
      if (!b.n) return;
      $("b", tip).textContent = spell(b.n); $("span", tip).textContent = b.long; tip.hidden = false;
      const r = el.getBoundingClientRect(), s = spot(), o = el.ownerSVGElement?.getBoundingClientRect(), x = s ? o.left + s[0] : r.left + r.width / 2, y = s ? o.top + s[1] : r.top;
      tip.style.left = Math.max(8, Math.min(innerWidth - tip.offsetWidth - 8, x - tip.offsetWidth / 2)) + "px";
      tip.style.top = (y - tip.offsetHeight - 10 < 4 ? y + 14 : y - tip.offsetHeight - 10) + "px";
    };
    el.addEventListener("pointerenter", on); el.addEventListener("focus", on);
    for (const e of ["pointerleave", "blur"]) el.addEventListener(e, () => tip.hidden = true);
  }

  for (const b of document.querySelectorAll("[data-span]")) b.onclick = () => { span = b.dataset.span; show(); };
  const go = n => { const y = at.getFullYear(), m = at.getMonth(); at = span === "week" ? add(at, 7 * n) : span === "month" ? new Date(y, m + n, 1) : new Date(y + n, m, 1); if (at > today()) at = today(); show(); };
  $("#prev").append(icon("back")); $("#next").append(icon("next"));
  $("#prev").onclick = () => go(-1); $("#next").onclick = () => go(1);
  $("#as-table").onchange = show;
  let wait; addEventListener("resize", () => { clearTimeout(wait); wait = setTimeout(() => seen() && show(), 80); });
  addEventListener("scroll", () => tip.hidden = true, true);

  /* Time from Toggl */
  const box = $("#toggl"), files = $("#toggl-files"), got = $("#got");
  function line(name, text, bad){ const li = document.createElement("li"), b = document.createElement("b"), s = document.createElement("span"); b.textContent = name; s.textContent = text; li.classList.toggle("bad", !!bad); li.append(b, s); got.append(li); li.scrollIntoView({block: "nearest"}); return s; }
  async function bring(list){
    if (!list.length) return;
    if (!box.open) box.showModal();
    got.replaceChildren(); $("#toggl-pick").disabled = true;
    let any = false;
    for (const f of [...list].sort((a, b) => a.name.localeCompare(b.name))) {
      const s = line(f.name, "Reading…");
      try {
        const j = await ask("import?name=" + encodeURIComponent(f.name), {body: f}), n = (n, w) => `${n.toLocaleString()} ${w}${n === 1 ? "" : "s"}`;
        s.textContent = [`${spell(j.secs)} in ${j.from.slice(0, 4)}${j.to.slice(0, 4) !== j.from.slice(0, 4) ? " to " + j.to.slice(0, 4) : ""}.`, j.new ? `Added ${n(j.new, j.dated ? "session" : "total")}.` : "", j.known ? `${n(j.known, j.dated ? "session" : "total")} ${j.known === 1 ? "was" : "were"} here already.` : "", j.twins ? `${n(j.twins, "session")} Toggl had twice, counted once.` : "", j.dated ? "" : "This file only has totals, without days."].filter(Boolean).join(" ");
        any = true;
      } catch (e) { s.textContent = e.message; s.parentNode.classList.add("bad"); }
    }
    $("#toggl-pick").disabled = false;
    if (any) { span = "all"; await load(); }
  }
  $("#toggl-open").onclick = () => { got.replaceChildren(); box.showModal(); };
  $("#toggl-close").onclick = () => box.close();
  $("#toggl-pick").onclick = () => files.click();
  files.onchange = () => { bring([...files.files]); files.value = ""; };
  addEventListener("dragover", e => e.preventDefault());
  addEventListener("drop", e => { e.preventDefault(); if (seen()) bring([...e.dataTransfer.files]); });
  const drop = $("#toggl-drop"); let sure;
  drop.onclick = async () => {
    if (!sure) { drop.textContent = "Really remove it?"; sure = setTimeout(() => { sure = 0; drop.textContent = "Remove it all"; }, 4000); return; }
    clearTimeout(sure); sure = 0; drop.textContent = "Remove it all";
    try { await ask("forget-toggl"); got.replaceChildren(); line("Removed", "Your time from Toggl is out of the charts. Terra Nova's own time is still here."); } catch (e) { say(e.message, 9000); }
  };
  return {open(){ if (state && state.timer.log !== version) { version = state.timer.log; load(); } else show(); }};
})();
