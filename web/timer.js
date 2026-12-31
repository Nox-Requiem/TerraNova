/* The small window with only the timer: it looks like the board does. */
let toastTimer;
function toast(text, _, ms = 6000){ const t = $("#toast"); t.textContent = text; clearTimeout(toastTimer); toastTimer = setTimeout(() => t.textContent = "", ms); }
(async () => {
  try { Look.load((await (await fetch("/api/board")).json()).doc?.look); } catch { Look.load(); }
  new BroadcastChannel("look").onmessage = e => Look.load(e.data);
  Look.start(); document.body.classList.add("up"); listen();
})();
