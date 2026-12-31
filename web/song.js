/* What's to be heard: the song and the background sounds. One window plays them, whichever has had
   the lock longest; when that one is closed the next goes on. Everything is played from memory, so it
   starts again without a gap. */
(() => { // on its own: a function in a mere block would replace one of the board's with the same name
  // the ones made of single sounds: which, and how many seconds apart
  const now_and_then = {bells: [["bell-1", "bell-2", "bell-3"], 18, 40, 1], night: [["owl-1", "owl-2"], 22, 65, 6]};
  const layers = {}, loading = {};
  let mine = false, ctx, all, silent;

  async function fetched(url, wrong){
    const r = await fetch(url);
    if (!r.ok) throw Error(wrong);
    return r;
  }
  const decode = async r => ctx.decodeAudioData(await r.arrayBuffer());
  function loop(buffer, out, from = 0){
    const s = ctx.createBufferSource(); s.buffer = buffer; s.loop = true; s.connect(out); s.start(0, from % buffer.duration);
    const began = ctx.currentTime - from;
    return {stop: () => s.stop(), spot: () => (ctx.currentTime - began) % buffer.duration};
  }

  async function song(number, out){
    const same = localStorage.songNumber === String(number), from = same ? +localStorage.songAt || 0 : 0;
    localStorage.songNumber = number;
    const url = "/api/song-file?" + number, r = await fetched(url, "I can't find that song any more. Choose it again.");
    if (+r.headers.get("Content-Length") > 40e6) { // an hour of music would fill the memory: play that from the disk
      r.body.cancel();
      const a = new Audio(url); a.loop = true; a.currentTime = from; ctx.createMediaElementSource(a).connect(out);
      if (ctx.state === "running") a.play();
      return {stop: () => a.pause(), spot: () => a.currentTime, still: on => on ? a.pause() : a.play()};
    }
    const b = await decode(r).catch(() => { throw Error("Terra Nova can't play that file. Is it a song?"); });
    return loop(b, out, from);
  }
  async function sound(id, out){
    const wrong = "That sound didn't load.", some = now_and_then[id];
    const base = id === "bells" ? null : loop(await decode(await fetched(`/sounds/${id}.ogg`, wrong)), out, Math.random() * 20);
    if (!some) return base;
    const [names, least, most, first] = some, bs = await Promise.all(names.map(async n => decode(await fetched(`/sounds/${n}.ogg`, wrong))));
    let timer, last = -1, due = ctx.currentTime + first;
    const look = () => {
      if (ctx.currentTime >= due) {
        let i; do i = Math.random() * bs.length | 0; while (i === last); last = i;
        const s = ctx.createBufferSource(); s.buffer = bs[i]; s.connect(out); s.start();
        due = ctx.currentTime + least + Math.random() * (most - least);
      }
      timer = setTimeout(look, 500);
    };
    look();
    return {stop: () => { clearTimeout(timer); base?.stop(); }};
  }

  function drop(id){
    const l = layers[id]; delete layers[id];
    if (l) { l.gain.gain.setTargetAtTime(0, ctx.currentTime, .15); setTimeout(() => { l.stop(); l.gain.disconnect(); }, 800); }
  }
  const remember = () => { if (mine && layers.song) localStorage.songAt = layers.song.spot(); };

  async function follow(){
    const s = state?.song;
    if (!mine || !s || !s.playing && !ctx) return;
    if (!ctx) {
      ctx = new AudioContext({latencyHint: "playback"}); all = ctx.createGain();
      const limit = ctx.createDynamicsCompressor(); limit.threshold.value = -6; limit.ratio.value = 12; limit.knee.value = 6; // several at once mustn't crackle
      all.connect(limit).connect(ctx.destination);
    }
    // another song, or something turned off
    for (const id in layers) if (!s.on[id] || id === "song" && layers.song.number !== s.number || id === "song" && !s.name) { if (id === "song") remember(); drop(id); }
    clearTimeout(silent);
    if (!s.playing) {
      all.gain.setTargetAtTime(0, ctx.currentTime, .15);
      silent = setTimeout(() => { remember(); layers.song?.still?.(true); ctx.suspend(); }, 900);
      return;
    }
    if (ctx.state !== "running") {
      // a browser may want a click first
      const ok = await Promise.race([ctx.resume().then(() => true), new Promise(r => setTimeout(r, 1500))]);
      if (!ok) { say("Click anywhere in this window to start your sounds.", 0); addEventListener("pointerdown", () => { say("", 1); follow(); }, {once: true}); return; }
      layers.song?.still?.(false);
    }
    all.gain.setTargetAtTime(1, ctx.currentTime, .2);
    for (const id in s.on) {
      if (!s.on[id] || id === "song" && !s.name) continue;
      const loud = (s.volume[id] / 100) ** 2 * (id === "song" ? 1 : 2.5);
      if (layers[id]) { layers[id].gain.gain.setTargetAtTime(loud, ctx.currentTime, .08); continue; }
      if (loading[id]) continue;
      loading[id] = true;
      const gain = ctx.createGain(); gain.gain.value = 0; gain.connect(all);
      const number = s.number;
      (id === "song" ? song(number, gain) : sound(id, gain)).then(l => { layers[id] = {...l, gain, number}; },
        e => { say(e.message, 9000); tell("song?do=off&id=" + id); return new Promise(r => setTimeout(r, 1000)); }).then(() => { delete loading[id]; follow(); }); // it may have changed meanwhile
    }
    if (navigator.mediaSession) {
      navigator.mediaSession.setActionHandler("play", () => tell("song?do=play"));
      navigator.mediaSession.setActionHandler("pause", () => tell("song?do=pause"));
    }
  }
  navigator.locks.request("sounds", () => { mine = true; follow(); return new Promise(() => {}); });
  watch(follow);
  setInterval(remember, 2000);
  addEventListener("pagehide", remember);
})();
