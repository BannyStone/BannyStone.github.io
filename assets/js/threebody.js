// Animated three-body system for the homepage.
// Three stars under plain Newtonian gravity (G = 1), started from a fresh random,
// gravitationally bound configuration on every run. From such starts the motion is
// chaotic: close passes, partner swaps, slingshots, and sooner or later one star is
// flung away while the other two pair up. When that happens (or after a while),
// the scene fades out and starts again from a new random configuration.
(function () {
  var canvas = document.querySelector('canvas[data-threebody]');
  if (!canvas) return;
  var ctx = canvas.getContext('2d');
  if (!ctx) { canvas.closest('.hero').hidden = true; return; }

  // --- Physics ---------------------------------------------------------------
  var EPS2 = 2e-4;          // small softening so near-collisions don't blow up numerically
  var SIM_SPEED = 0.7;      // simulation time per real second
  var MIN_RUN = 10;         // seconds a run must last before a star escapes
  var bodies = [];

  function randomStart() {
    for (var attempt = 0; attempt < 60; attempt++) {
      var bs = [];
      for (var i = 0; i < 3; i++) {
        var a = Math.random() * Math.PI * 2, r = 0.35 + Math.random() * 0.75;
        bs.push({
          m: 0.75 + Math.random() * 0.5,
          x: Math.cos(a) * r, y: Math.sin(a) * r,
          vx: (Math.random() - 0.5), vy: (Math.random() - 0.5),
          ax: 0, ay: 0
        });
      }
      // Put the centre of mass at rest at the origin.
      var M = 0, cx = 0, cy = 0, px = 0, py = 0;
      bs.forEach(function (b) { M += b.m; cx += b.m * b.x; cy += b.m * b.y; px += b.m * b.vx; py += b.m * b.vy; });
      bs.forEach(function (b) { b.x -= cx / M; b.y -= cy / M; b.vx -= px / M; b.vy -= py / M; });
      // Scale speeds so kinetic energy is a fraction of |potential|: bound, but lively.
      var K = 0, U = 0;
      bs.forEach(function (b) { K += 0.5 * b.m * (b.vx * b.vx + b.vy * b.vy); });
      for (var i = 0; i < 3; i++) for (var j = i + 1; j < 3; j++) {
        var dx = bs[j].x - bs[i].x, dy = bs[j].y - bs[i].y;
        U -= bs[i].m * bs[j].m / Math.sqrt(dx * dx + dy * dy + EPS2);
      }
      var target = (0.1 + Math.random() * 0.25) * -U;
      var s = Math.sqrt(target / Math.max(K, 1e-9));
      bs.forEach(function (b) { b.vx *= s; b.vy *= s; });
      // Skip starts where two stars begin almost on top of each other.
      var ok = true;
      for (var i = 0; i < 3; i++) for (var j = i + 1; j < 3; j++) {
        if (Math.hypot(bs[j].x - bs[i].x, bs[j].y - bs[i].y) < 0.35) ok = false;
      }
      if (!ok) continue;
      // Rehearse the first stretch of this run; skip starts that fall apart too soon.
      // (The simulation is deterministic, so the real run will do the same thing.)
      bodies = bs.map(function (b) { return Object.assign({}, b); });
      accel();
      if (survives(MIN_RUN * SIM_SPEED) || attempt === 59) { bodies = bs; accel(); return; }
    }
  }
  function survives(simTime) {
    var t = 0, n = 0;
    while (t < simTime && n < 200000) {
      var dt = stepSize(); step(dt); t += dt; n++;
      if (n % 200 === 0 && escaped()) return false;
    }
    return !escaped();
  }

  var rmin = 1;
  function accel() {
    rmin = Infinity;
    for (var i = 0; i < 3; i++) { bodies[i].ax = 0; bodies[i].ay = 0; }
    for (var i = 0; i < 3; i++) for (var j = i + 1; j < 3; j++) {
      var a = bodies[i], b = bodies[j];
      var dx = b.x - a.x, dy = b.y - a.y;
      var d2 = dx * dx + dy * dy;
      rmin = Math.min(rmin, Math.sqrt(d2));
      var r2 = d2 + EPS2, inv = 1 / (r2 * Math.sqrt(r2));
      a.ax += dx * inv * b.m; a.ay += dy * inv * b.m;
      b.ax -= dx * inv * a.m; b.ay -= dy * inv * a.m;
    }
  }
  function step(dt) {                          // kick-drift-kick leapfrog
    for (var i = 0; i < 3; i++) { var b = bodies[i]; b.vx += b.ax * dt / 2; b.vy += b.ay * dt / 2; b.x += b.vx * dt; b.y += b.vy * dt; }
    accel();
    for (var i = 0; i < 3; i++) { var b = bodies[i]; b.vx += b.ax * dt / 2; b.vy += b.ay * dt / 2; }
  }
  // Smaller steps during close passes, where the motion is fastest.
  function stepSize() { return Math.max(2e-5, Math.min(0.003, 0.01 * Math.pow(rmin, 1.5))); }

  // A star has escaped if it is far out, moving away, and no longer bound to the other two.
  function escaped() {
    for (var i = 0; i < 3; i++) {
      var b = bodies[i], o = bodies.filter(function (_, k) { return k !== i; });
      var M = o[0].m + o[1].m;
      var cx = (o[0].m * o[0].x + o[1].m * o[1].x) / M, cy = (o[0].m * o[0].y + o[1].m * o[1].y) / M;
      var cvx = (o[0].m * o[0].vx + o[1].m * o[1].vx) / M, cvy = (o[0].m * o[0].vy + o[1].m * o[1].vy) / M;
      var dx = b.x - cx, dy = b.y - cy, dvx = b.vx - cvx, dvy = b.vy - cvy;
      var r = Math.hypot(dx, dy);
      var mu = b.m * M / (b.m + M);
      var E = 0.5 * mu * (dvx * dvx + dvy * dvy) - b.m * M / r;
      if (r > 2.0 && dx * dvx + dy * dvy > 0 && E > 0) return true;
      if (Math.hypot(b.x, b.y) > 2.6) return true;     // left the view regardless
    }
    return false;
  }

  // --- Look ------------------------------------------------------------------
  var COLORS = [[255, 170, 90], [140, 190, 255], [255, 236, 200]];  // amber, blue-white, pale gold
  var TRAIL = 140;
  var trails;

  var stars = [];
  (function () {
    var s = 7;
    function rnd() { s = (s * 16807) % 2147483647; return s / 2147483647; }
    for (var i = 0; i < 90; i++) {
      var a = rnd() * Math.PI * 2, r = Math.sqrt(rnd()) * 0.44;
      stars.push({ x: 0.5 + Math.cos(a) * r, y: 0.5 + Math.sin(a) * r, s: 0.3 + rnd() * 0.9, b: 0.25 + rnd() * 0.6 });
    }
  })();

  var W = 0, H = 0, dpr = 1;
  function resize() {
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    var nw = Math.round(canvas.clientWidth * dpr), nh = Math.round(canvas.clientHeight * dpr);
    if (canvas.width !== nw || canvas.height !== nh) { canvas.width = nw; canvas.height = nh; }
    W = nw; H = nh;
  }

  function drawBackdrop() {
    var cx = W / 2, cy = H / 2, R = Math.min(W, H) / 2;
    var g = ctx.createRadialGradient(cx, cy, R * 0.84, cx, cy, R);
    g.addColorStop(0, 'rgba(9,9,12,1)');
    g.addColorStop(1, 'rgba(9,9,12,0)');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(cx, cy, R, 0, Math.PI * 2); ctx.fill();
    for (var i = 0; i < stars.length; i++) {
      var st = stars[i];
      ctx.fillStyle = 'rgba(255,255,255,' + st.b + ')';
      ctx.beginPath(); ctx.arc(st.x * W, st.y * H, st.s * dpr, 0, Math.PI * 2); ctx.fill();
    }
  }

  var VIEW = 1.6;   // simulation units from the centre to the edge of the dark disc
  function toScreen(x, y) {
    var scale = Math.min(W, H) * 0.42 / VIEW;
    return [W / 2 + x * scale, H / 2 - y * scale];
  }

  function draw(fade) {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, W, H);
    drawBackdrop();

    // Clip the stars and trails to the dark disc so nothing glows on the bare page.
    ctx.save();
    ctx.beginPath(); ctx.arc(W / 2, H / 2, Math.min(W, H) * 0.47, 0, Math.PI * 2); ctx.clip();
    ctx.globalCompositeOperation = 'lighter';
    ctx.lineCap = 'butt';
    ctx.lineJoin = 'round';

    var BANDS = 14;
    for (var k = 0; k < 3; k++) {
      var t = trails[k], c = COLORS[k];
      if (t.length < 2) continue;
      var pts = t.map(function (q) { return toScreen(q[0], q[1]); });
      var per = Math.ceil((pts.length - 1) / BANDS);
      for (var band = 0; band < BANDS; band++) {
        var i0 = band * per, i1 = Math.min(pts.length - 1, i0 + per);
        if (i1 <= i0) break;
        var f = i1 / (pts.length - 1);
        ctx.strokeStyle = 'rgba(' + c[0] + ',' + c[1] + ',' + c[2] + ',' + (0.6 * f * f * fade) + ')';
        ctx.lineWidth = (0.6 + 2.0 * f) * dpr;
        ctx.beginPath();
        ctx.moveTo(pts[i0][0], pts[i0][1]);
        for (var i = i0 + 1; i <= i1; i++) ctx.lineTo(pts[i][0], pts[i][1]);
        ctx.stroke();
      }
    }
    for (var k = 0; k < 3; k++) {
      var b = bodies[k], c = COLORS[k], p = toScreen(b.x, b.y);
      var R = Math.min(W, H) * 0.05 * Math.sqrt(b.m);
      var g = ctx.createRadialGradient(p[0], p[1], 0, p[0], p[1], R);
      g.addColorStop(0, 'rgba(255,255,255,' + fade + ')');
      g.addColorStop(0.08, 'rgba(' + c[0] + ',' + c[1] + ',' + c[2] + ',' + (0.95 * fade) + ')');
      g.addColorStop(0.3, 'rgba(' + c[0] + ',' + c[1] + ',' + c[2] + ',' + (0.25 * fade) + ')');
      g.addColorStop(1, 'rgba(' + c[0] + ',' + c[1] + ',' + c[2] + ',0)');
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.arc(p[0], p[1], R, 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();
  }

  // --- Run loop ---------------------------------------------------------------
  var MAX_RUN = 75;             // seconds before starting a fresh system anyway
  var FADE = 1.2;               // seconds to fade out / in between runs
  var simAcc = 0, runTime = 0, phase = 'in', phaseT = 0;

  function newRun() {
    randomStart();
    trails = [[], [], []];
    simAcc = 0; runTime = 0; phase = 'in'; phaseT = 0;
  }

  function advance(seconds) {
    simAcc += seconds * SIM_SPEED;
    var n = 0;
    while (simAcc > 0 && n < 6000) { var dt = stepSize(); step(dt); simAcc -= dt; n++; }
    for (var k = 0; k < 3; k++) {
      trails[k].push([bodies[k].x, bodies[k].y]);
      if (trails[k].length > TRAIL) trails[k].shift();
    }
    runTime += seconds;
    if (phase === 'run' && (escaped() || runTime > MAX_RUN)) { phase = 'out'; phaseT = 0; }
  }

  function fadeLevel(seconds) {
    phaseT += seconds;
    if (phase === 'in')  { if (phaseT >= FADE) { phase = 'run'; return 1; } return phaseT / FADE; }
    if (phase === 'out') { if (phaseT >= FADE) { newRun(); return 0; } return 1 - phaseT / FADE; }
    return 1;
  }

  newRun();
  resize();

  var reduceMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (reduceMotion) {
    for (var i = 0; i < 200; i++) advance(1 / 30);
    draw(1);
    window.addEventListener('resize', function () { resize(); draw(1); });
    return;
  }

  var visible = true, running = false, last = 0;
  function loop(now) {
    if (!visible || document.hidden) { running = false; return; }
    if (!last) last = now;
    if (now - last >= 1000 / 30 - 1) {           // cap at 30 fps
      var dt = Math.min((now - last) / 1000, 0.1);
      last = now;
      var f = fadeLevel(dt);
      if (phase !== 'out' || f > 0) advance(dt);
      resize();
      draw(f);
    }
    requestAnimationFrame(loop);
  }
  function kick() { if (!running) { running = true; last = 0; requestAnimationFrame(loop); } }

  draw(0);
  if ('IntersectionObserver' in window) {
    new IntersectionObserver(function (e) { visible = e[0].isIntersecting; if (visible) kick(); }).observe(canvas);
  }
  document.addEventListener('visibilitychange', kick);
  kick();
})();
