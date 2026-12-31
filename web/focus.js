/* The timer: the hourglass, the time left, and a ring that fills. The same beside the board as in the small
   window of its own. */
(() => { // on its own: a function in a mere block would replace one of the board's with the same name
  const el = $("#focus"), out = page === "timer", icons = new Proxy({}, {get: (_, n) => svg(n)});
  let ours = []; // the projects on the board, when this is the window of its own
  const known = t => [...new Set([...(out ? ours : B ? B.projects.map(p => p.n) : []), ...t.projects])];
  el.innerHTML = `
  <header class="fbar">
    ${out ? "" : `<button class="fq" id="back" type="button">${icons.back}The board</button>`}
    <span class="fgap"></span>
    ${out ? "" : `<button class="fq" id="popout" type="button">${icons.pop}Pop out</button>`}
    ${out ? `<button class="fq" data-pin type="button">${icons.pin}Stay on top</button>` : ""}
  </header>
  <div class="modes"><div class="seg" role="group" aria-label="How to work"><button type="button" data-mode="0" title="A time you choose">Timer</button><button type="button" data-mode="1" id="pomo" title="25 minutes of focus, then 5 of break. After every fourth, a break of 15"><span></span></button><button type="button" data-mode="2" title="Press play when you start, and stop when you're done">Stopwatch</button></div></div>
  <div class="stage"><div class="dial">
    <svg viewBox="0 0 400 400" aria-hidden="true">
      <defs>
        <linearGradient id="metal" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#8b8d94"/><stop offset=".3" stop-color="#26272b"/><stop offset=".5" stop-color="#6e7077"/><stop offset=".72" stop-color="#1c1d20"/><stop offset="1" stop-color="#7d7f87"/></linearGradient>
        <linearGradient id="violet" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#c9a4ff"/><stop offset="1" stop-color="#7a45d6"/></linearGradient>
      </defs>
      <circle class="ticks" cx="200" cy="200" r="178" pathLength="600"/><circle class="ticks five" cx="200" cy="200" r="176" pathLength="600"/>
      <circle class="rail" cx="200" cy="200" r="192"/>
      <g transform="rotate(-90 200 200)"><circle class="gone glow" cx="200" cy="200" r="192" pathLength="1000"/><circle class="gone" cx="200" cy="200" r="192" pathLength="1000"/><g id="bead"><circle cx="392" cy="200" r="9" fill="#b98cff" opacity=".28"/><circle cx="392" cy="200" r="4.500" fill="#f1e6ff"/></g></g>
    </svg>
    <canvas></canvas>
    <button class="time" type="button" title="Click to change the time"><span role="timer"></span></button><button class="what" type="button"></button>
  </div></div>
  <div class="fkeys">
    <button id="less" class="round" type="button" title="5 minutes less" aria-label="5 minutes less">−5</button>
    <button id="play" class="round" type="button"></button>
    <button id="stop" class="round" type="button" title="Stop, and save the time" aria-label="Stop, and save the time">${icons.stop}</button>
    <button id="more" class="round" type="button" title="5 minutes more" aria-label="5 minutes more">+5</button>
  </div>
  <div class="chips">
    <button class="fq" id="project" type="button">${icons.tag}<span></span></button>
    <button class="fq" id="break" type="button">${icons.cup}<span></span></button>
    <button class="fq" id="sounds-open" type="button">${icons.note}Sounds</button>
    <button class="fq" id="again" type="button">${icons.again}<span></span></button>
  </div>
  <div id="lengths" class="pop" popover>
    <h2>How long?</h2><p></p>
    <div class="picks">${[25, 45, 60, 90].map(m => `<button type="button" data-long="${m}">${m === 60 ? "1 hour" : m === 90 ? "1½ hours" : m + " min"}</button>`).join("")}</div>
    <form class="frow"><input id="minutes" type="number" min="1" max="600" step="1" placeholder="Minutes" aria-label="Minutes"><button class="go">Set</button></form>
  </div>
  <div id="projects" class="pop" popover>
    <h2>What are you working on?</h2>
    <ul></ul>
    <form class="frow"><input id="other" type="text" maxlength="60" placeholder="Something else" aria-label="Something else" autocomplete="off"><button class="go">Use it</button></form>
  </div>
  <div id="breaks" class="pop" popover>
    <h2>Add a break</h2><p></p>
    <div class="picks">${[[5, "5 min"], [15, "15 min"], [30, "30 min"], [60, "1 hour"]].map(([m, t]) => `<button type="button" data-min="${m}">${t}</button>`).join("")}</div>
    <div class="frow"><button type="button" id="no-break">No break</button><button type="button" id="now-break" class="go">Take it now</button></div>
  </div>
  <div id="sounds" class="pop" popover>
    <div class="fhead"><h2>Sounds</h2><button type="button" id="hush" class="round"></button></div>
    <ul>${[["song", ""], ["rain", "Rain"], ["river", "Running river"], ["forest", "Rustling forest"], ["night", "Night, with owls"], ["fire", "Soft fire"], ["crackle", "Crackling fire"], ["bells", "Meditation bells"], ["heart", "Heartbeat"], ["white", "White noise"]].map(([id, name]) =>
      `<li data-sound="${id}"><button type="button" class="fpick"><i></i><span>${name}</span></button>${id === "song" ? `<button type="button" id="song-choose" class="fsm"></button>` : ""}<input type="range" min="0" max="100" aria-label="${name || "Your song"}, volume"></li>`).join("")}</ul>
    <label class="ftick"><input id="timed" type="checkbox"> Start and stop with the timer</label>
    <label class="ftick"><input id="chime" type="checkbox"> Chime when the time is up</label>
  </div>`;

  const glass = new Hourglass($("canvas", el)), time = $(".time span", el), what = $(".what", el), gone = el.querySelectorAll(".gone");
  let t, before, listed;
  const put = (node, s) => { if (node.textContent !== s) node.textContent = s; };

  function tick(){
    if (!t) return;
    const l = left(t), went = t.total - l, part = t.open ? 1 - went % 3600 / 3600 : t.total ? Math.min(1, l / t.total) : 0; // on the stopwatch, an hourglass an hour
    put(time, shown(t));
    time.parentNode.classList.toggle("long", (t.open ? went : l) >= 3600);
    for (const c of gone) c.style.strokeDasharray = `${(1 - part) * 1000} 1000`;
    $("#bead").style.transform = `rotate(${(1 - part) * 360}deg)`;
    glass.set(part, t.running);
  }
  function show(s){
    t = s.timer;
    const rest = t.phase === "break";
    const fresh = t.ready || t.running && t.left === t.total; // full again
    if (before && fresh && !t.done && (before.done || !before.ready && t.ready) && glass.top < .995) glass.turn(1).then(tick);
    before = t;
    el.classList.toggle("rest", rest); el.classList.toggle("running", t.running);
    put(what, t.done ? "Done. " + spell(t.total) + " of focus" : rest ? "Break" : t.slept ? "Paused: the computer slept" : t.running ? t.project || "Focus" : t.ready ? t.open ? "Press play when you start" : "Change the time" : "Paused");
    const play = $("#play"); play.innerHTML = t.running ? icons.pause : icons.play;
    play.title = t.running ? "Pause" : "Play"; play.setAttribute("aria-label", play.title);
    what.disabled = !t.ready || t.open; what.classList.toggle("link", t.ready && !t.open); time.parentNode.disabled = t.open; time.parentNode.title = t.open ? "" : "Click to change the time";
    for (const b of el.querySelectorAll("[data-mode]")) b.setAttribute("aria-pressed", +b.dataset.mode === (t.open ? 2 : t.pomo ? 1 : 0));
    for (const id of ["less", "more"]) $("#" + id).hidden = t.open; $("#stop").hidden = !t.open; $("#stop").disabled = t.ready; $("#again").hidden = t.open;
    put($("#lengths p"), rest ? "This is only for the break you're on." : t.ready || t.done ? "It stays this way until you change it." : "This changes the time you're on now, too. What you've worked so far still counts.");
    for (const b of el.querySelectorAll("[data-long]")) b.setAttribute("aria-pressed", (t.done ? t.length : t.total) === b.dataset.long * 60);
    put($("#project span"), t.project || "Choose a project"); $("#project").classList.toggle("on", !!t.project); $("#project").title = t.project;
    const names = JSON.stringify([t.project, known(t)]);
    if (names !== listed) {
      listed = names;
      $("#projects ul").replaceChildren(...["", ...known(t)].map(n => {
        const li = document.createElement("li"), b = document.createElement("button"), s = document.createElement("span");
        b.type = "button"; b.className = "fpick"; b.setAttribute("aria-pressed", n === t.project);
        s.textContent = n || "No project"; b.append(document.createElement("i"), s); b.onclick = () => choose(n);
        li.append(b); return li;
      }));
    }
    put($("#break span"), t.break ? spell(t.break).replace(/^1 h$/, "1 hour") + " break after this" : "Add a break");
    put($("#pomo span"), t.pomo ? `Pomodoro, ${rest ? t.round : t.round % 4 + 1} of 4` : "Pomodoro");
    $("#break").hidden = rest || t.pomo || t.open; $("#break").classList.toggle("on", !!t.break);
    put($("#again span"), rest ? "End the break" : "Start over"); $("#again").disabled = t.ready;
    put($("#breaks p"), t.ready || t.done ? "There are no breaks unless you add one. It starts by itself after your next focus time, or right now." : "There are no breaks unless you add one. It starts by itself when this focus time is up.");
    for (const b of el.querySelectorAll("[data-min]")) b.setAttribute("aria-pressed", t.break === b.dataset.min * 60);
    $("#now-break").disabled = !t.break;

    const o = s.song;
    $("#sounds-open").classList.toggle("on", o.playing);
    $("#hush").innerHTML = o.playing ? icons.pause : icons.play; $("#hush").disabled = !o.any;
    $("#hush").title = o.playing ? "Pause the sounds" : "Play the sounds"; $("#hush").setAttribute("aria-label", $("#hush").title);
    for (const li of el.querySelectorAll("[data-sound]")) {
      const id = li.dataset.sound, on = !!o.on[id], range = $("input", li);
      $(".fpick", li).setAttribute("aria-pressed", on);
      range.hidden = !on;
      if (document.activeElement !== range) range.value = o.volume[id];
      if (id === "song") { put($(".fpick span", li), o.gone ? `I can't find “${o.name}”` : o.name || "Your own song, on repeat"); $(".fpick", li).title = o.name; put($("#song-choose"), o.name ? "Change" : "Choose"); }
    }
    $("#timed").checked = o.timed; $("#chime").checked = t.sound;
    tick();
  }
  watch(show);
  setInterval(tick, 250);

  const press = {less: "timer?do=add&n=-300", more: "timer?do=add&n=300", again: "timer?do=reset", "no-break": "timer?do=break&n=0", "now-break": "timer?do=break-now"};
  for (const id in press) $("#" + id).onclick = () => { tell(press[id]); if (/-break/.test(id)) $("#" + id).closest(".pop").hidePopover(); };
  const toggle = () => tell("timer?do=" + (t.running ? "pause" : "play"));
  $("#play").onclick = toggle;
  const lengths = () => { $("#minutes").value = ""; $("#lengths").showPopover(); };
  $(".time", el).onclick = what.onclick = lengths;
  const long = m => ask("length?n=" + Math.round(m * 60)).then(() => $("#lengths").hidePopover(), e => put($("#lengths p"), e.message)); // the message has to be in the box: it covers the rest
  for (const b of el.querySelectorAll("[data-long]")) b.onclick = () => long(b.dataset.long);
  $("#lengths form").onsubmit = e => { e.preventDefault(); if ($("#minutes").value) long($("#minutes").value); else $("#minutes").focus(); };
  function choose(name){ tell("project?name=" + encodeURIComponent(name)); $("#other").value = ""; $("#projects").hidePopover(); }
  $("#project").onclick = () => { $("#projects").showPopover(); $("#projects [aria-pressed=true]").focus({focusVisible: false}); };
  $("#projects form").onsubmit = e => { e.preventDefault(); if ($("#other").value.trim()) choose($("#other").value); else $("#other").focus(); };
  const so_far = () => t.phase === "focus" && !t.ready && !t.done ? Math.floor(t.total - left(t)) : 0;
  for (const b of el.querySelectorAll("[data-mode]")) b.onclick = () => { if (b.getAttribute("aria-pressed") === "true") return; const n = so_far(); tell("timer?do=mode&n=" + b.dataset.mode); if (n >= 60) say(`Your ${spell(n)} are saved.`, 4000); };
  $("#stop").onclick = () => { const n = so_far(), p = t.project; tell("timer?do=reset"); say(n < 60 ? "Less than a minute, so it isn't counted." : `${spell(n)}${p ? " on " + p : ""}, saved in your statistics.`, 5000); };
  if (out) {
    fetch("/api/board").then(r => r.json()).then(j => { ours = (j.doc?.projects || []).map(p => String(p.n)); listed = ""; if (state) show(state); });
    $("[data-pin]", el).onclick = () => tell(`pin?win=timer&on=${+!state.pins.timer}`); watch(s => $("[data-pin]", el).setAttribute("aria-pressed", !!s.pins.timer));
  } else {
    $("#back").onclick = () => view("board");
    $("#popout").onclick = async () => { try { if (!(await ask("pop?win=timer")).already) open("/timer", "terranovaboard-timer", `popup,width=380,height=600,left=${screenX + Math.max(0, (outerWidth - 380) / 2 | 0)},top=${screenY + 40}`); view("board"); } catch (e) { say(e.message, 9000); } };
  }
  $("#break").onclick = () => $("#breaks").showPopover();
  for (const b of el.querySelectorAll("[data-min]")) b.onclick = () => tell("timer?do=break&n=" + b.dataset.min * 60).then(() => { if (!t.ready && !t.done) $("#breaks").hidePopover(); });
  $("#sounds-open").onclick = () => $("#sounds").showPopover();
  $("#hush").onclick = () => tell("song?do=" + (state.song.playing ? "pause" : "play"));
  const pickSong = () => tell("song?do=choose");
  $("#song-choose").onclick = pickSong;
  $("#timed").onchange = e => tell("song?do=timed&n=" + +e.target.checked);
  $("#chime").onchange = e => tell("timer?do=sound&n=" + +e.target.checked);
  for (const li of el.querySelectorAll("[data-sound]")) {
    const id = li.dataset.sound; let sending;
    $(".fpick", li).onclick = () => id === "song" && (!state.song.name || state.song.gone) ? pickSong() : tell(`song?do=${state.song.on[id] ? "off" : "on"}&id=${id}`);
    $("input", li).oninput = e => { clearTimeout(sending); sending = setTimeout(() => tell(`song?do=volume&id=${id}&n=${e.target.value}`), 60); };
  }
  addEventListener("keydown", e => {
    if (e.key !== " " || out && performance.now() < 4000 /* it may have come up while something was being typed */ || e.target.closest("button,input,textarea,dialog,[popover]") || !out && document.body.dataset.view !== "focus") return;
    e.preventDefault(); toggle();
  });
})();
