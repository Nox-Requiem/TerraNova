/* The hourglass: a picture of the glass in its black frame (glass.webp) over a picture of the same glass
   full of sand (sand.webp), of which only the sand that's there is shown. Sizes are in the units of
   the 3-D drawing, where the glass runs from -1 to 1 and the picture is 2.56 high. */
class Hourglass {
  // how wide the inside is, from the neck to either end
  static R = [.04, .047, .0576, .0724, .0911, .1133, .1382, .1647, .192, .2193, .246, .2719, .2964, .3192, .3404, .3597, .3774, .3935, .4079, .4207, .4321, .4421, .4507, .4577, .4627, .466, .4679, .4688, .4692, .4689, .4676, .4646, .4593, .4516, .4416, .4294, .4152, .3992, .3818, .3636, .345];
  static FULL = .8;  // how high the sand comes in the top when it's full
  static wide(z){ const t = Math.min(39.999, Math.abs(z) * 40), i = t | 0; return Hourglass.R[i] + (Hourglass.R[i + 1] - Hourglass.R[i]) * (t - i); }
  static slope(r){ return .42 * (Math.sqrt(r * r + .004) - .0632); } // how far a heap has dropped this far from its top
  static reach(d){ return Math.sqrt((d / .42 + .0632) ** 2 - .004); }  // and the other way round

  constructor(canvas){
    this.c = canvas; this.g = canvas.getContext("2d");
    this.top = 1; this.running = false; this.grains = []; this.splash = [];
    // from the amount of sand to its height, by volume
    const N = 400, up = [0];
    for (let i = 1; i <= N; i++) up.push(up[i - 1] + Hourglass.wide((i - .5) / N) ** 2 / N);
    const all = up[Hourglass.FULL * N];
    this.highs = Array.from({length: 201}, (_, k) => { const v = all * k / 200; let i = up.findIndex(x => x >= v - 1e-12); return i ? (i - 1 + (v - up[i - 1]) / (up[i] - up[i - 1])) / N : 0; });
    const heap = c => { let v = 0; for (let i = 0; i < N; i++) { const z = -1 + (i + .5) / N * (c + 1); v += Math.min(Hourglass.wide(z), Hourglass.reach(c - z)) ** 2 * (c + 1) / N; } return v; };
    this.heaps = Array.from({length: 201}, (_, k) => { let a = -1, b = -.03; for (let i = 0; i < 24; i++) { const m = (a + b) / 2; heap(m) < all * k / 200 ? a = m : b = m; } return a; });
    this.ready = Promise.all(["glass", "sand"].map(async n => { const i = new Image(); i.src = `img/${n}.webp`; await i.decode(); this[n] = i; })).then(() => this.draw(true));
    new ResizeObserver(() => this.size()).observe(canvas);
  }
  static from(list, f){ const t = Math.min(1, Math.max(0, f)) * 200, i = Math.min(199, t | 0); return list[i] + (list[i + 1] - list[i]) * (t - i); }

  size(){
    const d = Math.min(2, devicePixelRatio || 1), h = Math.round(this.c.clientHeight * d);
    if (!h) return;
    this.c.height = h; this.c.width = Math.round(h * 700 / 1280);
    this.layer = document.createElement("canvas"); this.layer.width = this.c.width; this.layer.height = h;
    this.draw(true);
  }

  set(top, running){
    const was = this.running;
    this.top = top; this.running = running && top > 0;
    if (this.turning) return;
    this.draw();
    if (this.running && !was && !still) this.flow();
  }

  // turn it over, after which the top holds this much
  async turn(top){
    if (this.turning) return;
    this.turning = true; this.running = false; this.draw();
    if (!still) await this.c.animate([{rotate: "0deg"}, {rotate: "180deg"}], {duration: 1100, easing: "cubic-bezier(.6,0,.25,1)"}).finished.catch(() => {});
    const a = still ? top : 1 - this.top, t0 = performance.now();
    while (Math.abs(top - a) > .004) {
      const t = Math.min(1, (performance.now() - t0) / 450);
      this.top = a + (top - a) * t * (2 - t); this.draw(true);
      if (t === 1) break;
      await new Promise(requestAnimationFrame);
    }
    this.top = top; this.turning = false; this.draw(true);
  }

  // the sand itself; only drawn again when it has visibly moved
  lay(){
    const g = this.layer.getContext("2d"), W = this.layer.width, H = this.layer.height, u = H / 2.56, X = x => W / 2 + x * u, Y = z => H / 2 - z * u;
    const high = Hourglass.from(this.highs, this.top), c = Hourglass.from(this.heaps, 1 - this.top);
    this.tip = c;
    g.clearRect(0, 0, W, H);
    g.save(); g.beginPath();
    let rim, crest;
    if (this.top > 0) {
      const r = Hourglass.wide(high), dip = Math.min(.045, r * .16) * Math.min(1, (1 - this.top) * 25);
      rim = new Path2D(); rim.moveTo(X(-r - .01), Y(high)); rim.quadraticCurveTo(X(0), Y(high - dip * 2), X(r + .01), Y(high));
      const p = new Path2D(rim); p.lineTo(X(.5), Y(high)); p.lineTo(X(.5), Y(0)); p.lineTo(X(-.5), Y(0)); p.lineTo(X(-.5), Y(high)); p.closePath();
      this.fill(g, p);
    }
    if (this.top < 1) {
      crest = new Path2D(); let edge = .5;
      for (let r = 0; r <= .5; r += .01) if (c - Hourglass.slope(r) < -1 || r > Hourglass.wide(c - Hourglass.slope(r))) { edge = Math.max(r, .01); break; } // never 0, or the next line would go on for ever
      for (let r = -edge; r <= edge + .001; r += edge / 40) crest[r === -edge ? "moveTo" : "lineTo"](X(r), Y(c - Hourglass.slope(Math.abs(r))));
      const p = new Path2D(crest), low = c - Hourglass.slope(edge); p.lineTo(X(.5), Y(low)); p.lineTo(X(.5), Y(-1.05)); p.lineTo(X(-.5), Y(-1.05)); p.lineTo(X(-.5), Y(low)); p.closePath();
      this.fill(g, p);
    }
    g.restore();
    // light catches the surfaces; only where there's sand
    g.save(); g.globalCompositeOperation = "source-atop"; g.lineCap = "round";
    for (const line of [rim, crest]) if (line) for (const [w, a] of [[.09, .10], [.045, .14], [.012, .38]]) { g.lineWidth = w * u; g.strokeStyle = `rgba(224,196,255,${a})`; g.stroke(line); }
    g.restore();
  }
  fill(g, p){ g.save(); g.clip(p); g.drawImage(this.sand, 0, 0, this.layer.width, this.layer.height); g.restore(); }

  draw(fresh){
    if (!this.glass || !this.sand || !this.layer) return;
    const key = Math.round(this.top * this.c.height * 4);
    if (fresh || key !== this.key) { this.key = key; this.lay(); }
    const g = this.g, W = this.c.width, H = this.c.height, u = H / 2.56, Y = z => H / 2 - z * u;
    g.clearRect(0, 0, W, H); g.drawImage(this.layer, 0, 0);
    if (this.running && this.top > 0) {
      const y0 = Y(.02), y1 = Y(this.tip), w = Math.max(1, .011 * u);
      const q = g.createLinearGradient(0, y0, 0, y1); q.addColorStop(0, "#5b2ba8"); q.addColorStop(.3, "#8d58dd"); q.addColorStop(1, "#a679ee");
      g.fillStyle = q; g.globalAlpha = .75; g.fillRect(W / 2 - w / 2, y0, w, y1 - y0); g.globalAlpha = 1;
      for (const s of this.grains) { const y = y0 + (s.t * s.t * .8 + s.t * .2) * (y1 - y0); g.fillStyle = s.c; g.fillRect(W / 2 + s.x * u * (.5 + s.t), y, s.s * u, s.s * u * 1.8); }
      for (const s of this.splash) { g.fillStyle = s.c; const x = s.vx * s.t, z = this.tip + s.vz * s.t - 1.6 * s.t * s.t; if (z > this.tip - Hourglass.slope(Math.abs(x)) - .004) g.fillRect(W / 2 + x * u, Y(z), .008 * u, .008 * u); }
    }
    g.drawImage(this.glass, 0, 0, W, H);
  }

  flow(){
    const R = Math.random, tints = ["#d9bcff", "#b48af2", "#8a57d8", "#6b38bd"], tint = () => tints[R() * 4 | 0];
    this.grains = Array.from({length: 34}, () => ({t: R(), x: (R() - .5) * .024, s: .006 + R() * .005, c: tint()}));
    this.splash = Array.from({length: 9}, () => ({t: R() * .3, vx: (R() - .5) * .5, vz: R() * .28, c: tint()}));
    let last = performance.now();
    const step = now => {
      if (!this.running) { this.draw(); return; }
      const dt = now - last;
      if (dt > 30) { // about thirty times a second is smooth enough, and kind to a laptop
        last = now;
        for (const s of this.grains) if ((s.t += Math.min(dt, 100) / 620) > 1) { s.t %= 1; s.x = (R() - .5) * .024; }
        for (const s of this.splash) if ((s.t += Math.min(dt, 100) / 1000) > .3) { s.t = 0; s.vx = (R() - .5) * .5; s.vz = R() * .28; }
        this.draw();
      }
      requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }
}
