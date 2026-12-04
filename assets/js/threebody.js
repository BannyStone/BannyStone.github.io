// Animated three-body system for the homepage.
// Three equal-mass stars under Newtonian gravity, started on the "figure-eight"
// periodic orbit (Chenciner & Montgomery, 2000), so they chase each other along
// one shared figure-8 path forever instead of flying apart. Integrated with a
// leapfrog (symplectic) step so the orbit stays stable, drawn with glowing
// trails on a soft patch of dark space. The whole plane turns slowly.
(function () {
  var canvas = document.querySelector('canvas[data-threebody]');
  if (!canvas) return;
  var ctx = canvas.getContext('2d');
  if (!ctx) { canvas.closest('.hero').hidden = true; return; }

  // --- Physics (G = 1, all masses = 1) -------------------------------------
  var P1x = 0.97000436, P1y = -0.24308753;
  var V3x = -0.93240737, V3y = -0.86473146;
  var bodies;
  function reset() {
    bodies = [
      { x:  P1x, y:  P1y, vx: -V3x / 2, vy: -V3y / 2, ax: 0, ay: 0 },
      { x: -P1x, y: -P1y, vx: -V3x / 2, vy: -V3y / 2, ax: 0, ay: 0 },
      { x: 0,    y: 0,    vx:  V3x,     vy:  V3y,     ax: 0, ay: 0 }
    ];
    accel();
  }
  var EPS2 = 1e-6; // tiny softening, only guards against a divide-by-zero
  function accel() {
    for (var i = 0; i < 3; i++) { bodies[i].ax = 0; bodies[i].ay = 0; }
    for (var i = 0; i < 3; i++) for (var j = i + 1; j < 3; j++) {
      var a = bodies[i], b = bodies[j];
      var dx = b.x - a.x, dy = b.y - a.y;
      var r2 = dx * dx + dy * dy + EPS2, inv = 1 / (r2 * Math.sqrt(r2));
      a.ax += dx * inv; a.ay += dy * inv;
      b.ax -= dx * inv; b.ay -= dy * inv;
    }
  }
  function step(dt) {                      // kick-drift-kick leapfrog
    for (var i = 0; i < 3; i++) { var b = bodies[i]; b.vx += b.ax * dt / 2; b.vy += b.ay * dt / 2; b.x += b.vx * dt; b.y += b.vy * dt; }
    accel();
    for (var i = 0; i < 3; i++) { var b = bodies[i]; b.vx += b.ax * dt / 2; b.vy += b.ay * dt / 2; }
  }

  // --- Look --------------------------------------------------------------
  var COLORS = [[255, 170, 90], [140, 190, 255], [255, 236, 200]];  // amber, blue-white, pale gold
  var TRAIL = 150;                                                   // points kept per star
  var trails = [[], [], []];

  // Fixed star field (seeded so it doesn't flicker between frames).
  var stars = [];
  (function () {
    var s = 7;
    function rnd() { s = (s * 16807) % 2147483647; return s / 2147483647; }
    for (var i = 0; i < 90; i++) {
      var a = rnd() * Math.PI * 2, r = Math.sqrt(rnd()) * 0.46;
      stars.push({ x: 0.5 + Math.cos(a) * r, y: 0.5 + Math.sin(a) * r, s: 0.3 + rnd() * 0.9, b: 0.25 + rnd() * 0.6 });
    }
  })();

  var W = 0, H = 0, dpr = 1;
  function resize() {
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    var w = canvas.clientWidth, h = canvas.clientHeight;
    var nw = Math.round(w * dpr), nh = Math.round(h * dpr);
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

  function toScreen(x, y, rot) {
    var c = Math.cos(rot), s = Math.sin(rot);
    var rx = x * c - y * s, ry = x * s + y * c;
    var scale = Math.min(W, H) * 0.36;
    return [W / 2 + rx * scale, H / 2 - ry * scale];
  }

  function draw(rot) {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, W, H);
    drawBackdrop();
    ctx.globalCompositeOperation = 'lighter';
    ctx.lineCap = 'butt';
    ctx.lineJoin = 'round';

    // Trails: drawn as a few continuous strokes that get brighter and wider toward
    // the star, so there are no overlapping segment ends to show up as beads.
    var BANDS = 15;
    for (var k = 0; k < 3; k++) {
      var t = trails[k], c = COLORS[k];
      if (t.length < 2) continue;
      var pts = t.map(function (q) { return toScreen(q[0], q[1], rot); });
      var per = Math.ceil((pts.length - 1) / BANDS);
      for (var band = 0; band < BANDS; band++) {
        var i0 = band * per, i1 = Math.min(pts.length - 1, i0 + per);
        if (i1 <= i0) break;
        var f = (i1) / (pts.length - 1);
        ctx.strokeStyle = 'rgba(' + c[0] + ',' + c[1] + ',' + c[2] + ',' + (0.6 * f * f) + ')';
        ctx.lineWidth = (0.6 + 2.0 * f) * dpr;
        ctx.beginPath();
        ctx.moveTo(pts[i0][0], pts[i0][1]);
        for (var i = i0 + 1; i <= i1; i++) ctx.lineTo(pts[i][0], pts[i][1]);
        ctx.stroke();
      }
    }
    for (var k = 0; k < 3; k++) {                       // stars
      var b = bodies[k], c = COLORS[k], p = toScreen(b.x, b.y, rot);
      var R = Math.min(W, H) * 0.06;
      var g = ctx.createRadialGradient(p[0], p[1], 0, p[0], p[1], R);
      g.addColorStop(0, 'rgba(255,255,255,1)');
      g.addColorStop(0.08, 'rgba(' + c[0] + ',' + c[1] + ',' + c[2] + ',0.95)');
      g.addColorStop(0.3, 'rgba(' + c[0] + ',' + c[1] + ',' + c[2] + ',0.25)');
      g.addColorStop(1, 'rgba(' + c[0] + ',' + c[1] + ',' + c[2] + ',0)');
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.arc(p[0], p[1], R, 0, Math.PI * 2); ctx.fill();
    }
    ctx.globalCompositeOperation = 'source-over';
  }

  var DT = 0.002, SIM_SPEED = 0.75;     // simulation time units per real second (~8.4 s per loop)
  var ROT_SPEED = 2 * Math.PI / 90;     // one full turn of the plane every 90 s
  var simAcc = 0, rot = 0;

  function advance(seconds) {
    simAcc += seconds * SIM_SPEED;
    var n = 0;
    while (simAcc >= DT && n < 2000) { step(DT); simAcc -= DT; n++; }
    for (var k = 0; k < 3; k++) {
      trails[k].push([bodies[k].x, bodies[k].y]);
      if (trails[k].length > TRAIL) trails[k].shift();
    }
  }

  reset();
  resize();

  var reduceMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (reduceMotion) {
    for (var i = 0; i < TRAIL; i++) advance(1 / 30);
    draw(0.3);
    window.addEventListener('resize', function () { resize(); draw(0.3); });
    return;
  }

  // Warm up so the trails are already drawn on the first frame.
  for (var i = 0; i < TRAIL; i++) advance(1 / 30);

  var visible = true, running = false, last = 0, lastFrame = 0;
  function loop(now) {
    if (!visible || document.hidden) { running = false; return; }
    if (!last) last = now;
    if (now - lastFrame >= 1000 / 30 - 1) {               // cap at 30 fps
      var dt = Math.min((now - last) / 1000, 0.1);
      last = now; lastFrame = now;
      advance(dt);
      rot += ROT_SPEED * dt;
      resize();
      draw(rot);
    }
    requestAnimationFrame(loop);
  }
  function kick() { if (!running) { running = true; last = 0; requestAnimationFrame(loop); } }

  draw(rot);
  if ('IntersectionObserver' in window) {
    new IntersectionObserver(function (e) { visible = e[0].isIntersecting; if (visible) kick(); }).observe(canvas);
  }
  document.addEventListener('visibilitychange', kick);
  kick();
})();
