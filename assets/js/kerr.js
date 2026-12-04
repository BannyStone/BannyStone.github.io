// Animated spinning (Kerr) black hole for the homepage: an original WebGL renderer.
//
// Light rays are traced backward from the camera through the Kerr spacetime of a
// black hole spinning at a* = 0.9, written in Kerr-Schild form: flat space plus a
// single null-direction correction, g^{uv} = eta^{uv} - f l^u l^v. Rays follow
// Hamilton's equations for H = 1/2 g^{uv} p_u p_v; outgoing Kerr-Schild coordinates
// keep backward-traced rays regular as they cross the horizon. Spin drags spacetime
// around, so the shadow is flattened on the side turning toward us and the disk
// reaches in to the prograde ISCO (2.32 M). The disk glows hotter inward and is
// Doppler-beamed on its approaching side.
//
// Light paths don't change over time, so where possible they are traced once into
// textures (the first two disk crossings of every pixel); each frame then only
// recolors those hits with the swirling disk. Without float textures, it traces
// every frame at a lower resolution instead.
//
// In light mode the picture becomes a white hole on a white sky with dark stars:
// lightness is inverted while hues are kept, and the disk's swirl runs backward in
// time (a white hole is a black hole played in reverse), so matter unwinds outward.
//
// Drag to rotate the view. Turning around the spin axis needs no new tracing: the
// spacetime is symmetric about that axis, so it only shifts the disk's angle.
// Tilting the camera re-traces every light path, at a lower resolution if needed.
(function () {
  var canvas = document.querySelector('canvas[data-kerr]');
  if (!canvas) return;
  var gl = canvas.getContext('webgl', { premultipliedAlpha: true, alpha: true, antialias: false });
  function giveUp() { var f = canvas.closest('.hero'); if (f) f.hidden = true; }
  if (!gl) { giveUp(); return; }

  var COMMON = [
    'precision highp float;',
    'uniform vec2 uRes;',
    'uniform float uTime;',
    'uniform float uLight;',           // 0 = black hole (dark mode), 1 = white hole (light mode)
    'uniform float uElev;',            // camera elevation above the disk plane (radians)
    'uniform float uAzim;',            // camera angle around the spin axis (radians)
    'const float M = 0.5;',            // mass: the horizon of a non-spinning hole would be at r = 1
    'const float A = 0.45;',           // spin parameter a = 0.9 M
    'const float RP = 0.71794;',       // outer horizon  r+ = M + sqrt(M^2 - a^2)
    'const float R_IN = 1.16;',        // prograde ISCO for a* = 0.9  (2.32 M)
    'const float R_OUT = 9.0;',
    '',
    'float hash(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }',
    'float noise(vec2 p){',
    '  vec2 i = floor(p), f = fract(p);',
    '  float a = hash(i), b = hash(i + vec2(1.0, 0.0)), c = hash(i + vec2(0.0, 1.0)), d = hash(i + vec2(1.0, 1.0));',
    '  vec2 u = f * f * (3.0 - 2.0 * f);',
    '  return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);',
    '}',
    'float fbm(vec2 p){ float v = 0.0, a = 0.5; for (int i = 0; i < 4; i++){ v += a * noise(p); p *= 2.03; a *= 0.5; } return v; }',
    '',
    // Boyer-Lindquist radius from Cartesian Kerr-Schild position (spin axis = z).
    'float kerrR(vec3 p){ float b = dot(p, p) - A * A; return sqrt(0.5 * b + sqrt(0.25 * b * b + A * A * p.z * p.z)); }',
    // Outgoing Kerr-Schild: scalar f and spatial part of the null vector l.
    'void metric(vec3 p, out float f, out vec3 l){',
    '  float r = kerrR(p), r2 = r * r, d = r2 + A * A;',
    '  f = 2.0 * M * r2 * r / (r2 * r2 + A * A * p.z * p.z);',
    '  l = -vec3((r * p.x - A * p.y) / d, (r * p.y + A * p.x) / d, p.z / r);',
    '}',
    // F = f (l.p)^2 ; H = 1/2 (|p|^2 - 1 - F) with p_t = -1.
    'float Fq(vec3 x, vec3 p){ float f; vec3 l; metric(x, f, l); float q = 1.0 + dot(l, p); return f * q * q; }',
    '',
    'vec3 cameraRay(vec2 uv, out vec3 ro){',
    '  float D = 26.0;',
    '  ro = D * vec3(0.0, -cos(uElev), sin(uElev));',
    '  vec3 fw = normalize(-ro);',
    '  vec3 right = normalize(cross(fw, vec3(0.0, 0.0, 1.0)));',
    '  vec3 up = cross(right, fw);',
    '  float roll = -0.28;',
    '  vec2 ruv = mat2(cos(roll), -sin(roll), sin(roll), cos(roll)) * uv;',
    '  return normalize(fw + 0.6 * (ruv.x * right + ruv.y * up));',
    '}',
    '',
    // Trace one pixel. hitA = (r, phi, doppler, count) of the first disk crossing,
    // hitB = (r, phi, doppler, fellIn) of the second.
    'void trace(vec2 uv, out vec4 hitA, out vec4 hitB){',
    '  vec3 ro; vec3 d = cameraRay(uv, ro);',
    '  float f; vec3 l; metric(ro, f, l);',
    '  float ld = dot(l, -d);',
    '  float s = (f * ld + sqrt(f * f * ld * ld + (1.0 - f * ld * ld) * (1.0 + f))) / (1.0 - f * ld * ld);',
    '  vec3 x = ro, p = -s * d;',             // momentum of the photon arriving at the camera (H = 0)
    '  hitA = vec4(0.0); hitB = vec4(0.0);',
    '  float n = 0.0, hole = 0.0;',
    '  for (int i = 0; i < 320; i++){',
    '    float r = kerrR(x);',
    '    if (r < RP * 1.01){ hole = 1.0; break; }',
    '    metric(x, f, l);',
    '    vec3 v = p - f * (1.0 + dot(l, p)) * l;',
    '    if (r > 30.0 && dot(x, v) < 0.0) break;',
    '    float dt = clamp(0.07 * (r - RP), 0.01, 1.5);',
    '    float h = 0.002 * max(r, 1.0);',
    '    vec3 g = vec3(Fq(x + vec3(h, 0.0, 0.0), p) - Fq(x - vec3(h, 0.0, 0.0), p),',
    '                  Fq(x + vec3(0.0, h, 0.0), p) - Fq(x - vec3(0.0, h, 0.0), p),',
    '                  Fq(x + vec3(0.0, 0.0, h), p) - Fq(x - vec3(0.0, 0.0, h), p)) / (2.0 * h);',
    '    p -= 0.5 * dt * g;',                      // backward in time: dp = +dt * dH/dx
    '    v = p - f * (1.0 + dot(l, p)) * l;',      //                  dx = -dt * dH/dp
    '    vec3 xn = x - dt * v;',
    '    if (x.z * xn.z < 0.0 && n < 1.5){',
    '      vec3 hit = mix(x, xn, x.z / (x.z - xn.z));',
    '      float rh = kerrR(hit);',
    '      if (rh > R_IN && rh < R_OUT){',
    '        vec3 vdir = normalize(vec3(-hit.y, hit.x, 0.0));',          // prograde orbit, same sense as the spin
    '        float om = sqrt(M) / (pow(rh, 1.5) + A * sqrt(M));',         // Kerr Keplerian angular velocity
    '        float beta = clamp(om * rh, 0.0, 0.75);',
    '        float gam = 1.0 / sqrt(1.0 - beta * beta);',
    '        float dop = 1.0 / (gam * (1.0 - beta * dot(vdir, normalize(v))));',
    '        vec3 rec = vec3(rh, atan(hit.y, hit.x), dop);',
    '        if (n < 0.5) hitA.xyz = rec; else hitB.xyz = rec;',
    '        n += 1.0;',
    '      }',
    '    }',
    '    x = xn;',
    '  }',
    '  hitA.w = n; hitB.w = hole;',
    '}',
    '',
    'vec4 disk(vec3 h){',
    '  float r = h.x, phi = h.y, dop = h.z;',
    '  float omega = 1.6 * pow(r, -1.5);',
    '  float sw = mod(phi + uAzim - omega * uTime, 6.2831853);',
    // Blend two noise samples a full turn apart so the pattern has no seam.
    '  vec2 q = vec2(r * 2.2, 0.0);',
    '  float s1 = fbm(vec2(q.x * 1.3, sw * 3.0 + q.x * 0.6));',
    '  float s2 = fbm(vec2(q.x * 1.3, (sw - 6.2831853) * 3.0 + q.x * 0.6));',
    '  float streaks = mix(s1, s2, sw / 6.2831853);',
    '  streaks = 0.35 + 0.9 * streaks * streaks;',
    '  float temp = pow(R_IN / r, 1.8) * sqrt(max(0.0, 1.0 - sqrt(R_IN / r))) * 6.0;',
    '  float I = temp * streaks * pow(dop, 2.5);',
    '  I *= smoothstep(R_OUT, R_OUT - 3.5, r) * smoothstep(R_IN, R_IN + 0.25, r);',
    '  vec3 hot = vec3(1.0, 0.93, 0.80), warm = vec3(1.0, 0.52, 0.16), cool = vec3(0.75, 0.18, 0.05);',
    '  vec3 col = mix(cool, warm, smoothstep(0.0, 0.6, I));',
    '  col = mix(col, hot, smoothstep(0.6, 2.2, I));',
    '  return vec4(col * I, clamp(I * 0.85, 0.0, 1.0));',
    '}',
    '',
    'vec4 shade(vec4 hitA, vec4 hitB){',
    '  vec2 uv = (gl_FragCoord.xy - 0.5 * uRes) / uRes.y;',
    '  vec3 col = vec3(0.0); float alpha = 0.0;',
    '  if (hitA.w > 0.5){ vec4 d = disk(hitA.xyz); col += (1.0 - alpha) * d.rgb; alpha += (1.0 - alpha) * d.a; }',
    '  if (hitA.w > 1.5){ vec4 d = disk(hitB.xyz); col += (1.0 - alpha) * d.rgb; alpha += (1.0 - alpha) * d.a; }',
    '  if (hitB.w > 0.5) alpha = 1.0;',
    '  col = 1.0 - exp(-col * 1.4);',
    // Soft round patch of dark space with faint stars (pure white sky once inverted in light mode).
    '  float ru = length(uv);',
    '  float space = 1.0 - smoothstep(0.34, 0.5, ru);',
    // Stars live on the sky sphere, so they turn with the view (they are not lensed).
    '  vec3 ro; vec3 sd = cameraRay(uv, ro);',
    '  float ca = cos(uAzim), sa = sin(uAzim);',
    '  sd.xy = mat2(ca, sa, -sa, ca) * sd.xy;',
    '  vec3 cell = floor(sd * 430.0);',
    '  float hs = hash(cell.xy + cell.z * vec2(17.13, -31.71));',
    '  float star = step(0.996, hs) * hash(cell.yx + cell.z * vec2(5.31, 9.17) + 7.0);',
    '  vec3 bg = vec3(0.035, 0.035, 0.045) * (1.0 - uLight) + vec3(0.8) * star * (1.0 - alpha);',
    '  col = col + (1.0 - alpha) * bg * space;',
    '  alpha = alpha + (1.0 - alpha) * space;',
    '  float fade = 1.0 - smoothstep(0.42, 0.5, ru);',
    '  vec4 o = vec4(col * fade, alpha * fade);',
    // White hole: invert lightness but keep hue (invert, then rotate hue 180 degrees).
    '  vec3 c = clamp(o.rgb / max(o.a, 1e-4), 0.0, 1.0);',
    '  vec3 inv = 1.0 - c;',
    '  inv = max(inv.r, max(inv.g, inv.b)) + min(inv.r, min(inv.g, inv.b)) - inv;',
    '  return mix(o, vec4(inv * o.a, o.a), uLight);',
    '}'
  ].join('\n');

  var VERT = 'attribute vec2 p; void main(){ gl_Position = vec4(p, 0.0, 1.0); }';
  var UV = 'vec2 uv = (gl_FragCoord.xy - 0.5 * uRes) / uRes.y;';
  var BAKE_A = COMMON + '\nvoid main(){ ' + UV + ' vec4 a, b; trace(uv, a, b); gl_FragColor = a; }';
  var BAKE_B = COMMON + '\nvoid main(){ ' + UV + ' vec4 a, b; trace(uv, a, b); gl_FragColor = b; }';
  var SHOW = COMMON + '\nuniform sampler2D uA, uB;\nvoid main(){ vec2 t = gl_FragCoord.xy / uRes; gl_FragColor = shade(texture2D(uA, t), texture2D(uB, t)); }';
  var DIRECT = COMMON + '\nvoid main(){ ' + UV + ' vec4 a, b; trace(uv, a, b); gl_FragColor = shade(a, b); }';

  function compile(type, src) {
    var s = gl.createShader(type);
    gl.shaderSource(s, src); gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) { console.error(gl.getShaderInfoLog(s)); return null; }
    return s;
  }
  function program(fragSrc) {
    var vs = compile(gl.VERTEX_SHADER, VERT), fs = compile(gl.FRAGMENT_SHADER, fragSrc);
    if (!vs || !fs) return null;
    var pr = gl.createProgram();
    gl.attachShader(pr, vs); gl.attachShader(pr, fs);
    gl.bindAttribLocation(pr, 0, 'p');
    gl.linkProgram(pr);
    if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) { console.error(gl.getProgramInfoLog(pr)); return null; }
    return { p: pr, uRes: gl.getUniformLocation(pr, 'uRes'), uTime: gl.getUniformLocation(pr, 'uTime'),
             uLight: gl.getUniformLocation(pr, 'uLight'),
             uElev: gl.getUniformLocation(pr, 'uElev'), uAzim: gl.getUniformLocation(pr, 'uAzim'),
             uA: gl.getUniformLocation(pr, 'uA'), uB: gl.getUniformLocation(pr, 'uB') };
  }

  var buf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buf);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);

  // --- Choose a mode: bake light paths into float textures, or trace every frame ---
  var texType = null;
  if (gl.getExtension('OES_texture_float')) { gl.getExtension('WEBGL_color_buffer_float'); texType = gl.FLOAT; }
  var half = gl.getExtension('OES_texture_half_float');
  if (half) gl.getExtension('EXT_color_buffer_half_float');

  function makeTarget(w, h, type) {
    var tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, w, h, 0, gl.RGBA, type, null);
    var fb = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
    var ok = gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE;
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    if (!ok) { gl.deleteTexture(tex); gl.deleteFramebuffer(fb); return null; }
    return { tex: tex, fb: fb };
  }
  function pickType() {
    var types = [];
    if (texType) types.push(texType);
    if (half) types.push(half.HALF_FLOAT_OES);
    for (var i = 0; i < types.length; i++) {
      var t = makeTarget(4, 4, types[i]);
      if (t) { gl.deleteTexture(t.tex); gl.deleteFramebuffer(t.fb); return types[i]; }
    }
    return null;
  }
  var bakeType = pickType();
  var bakeA = null, bakeB = null, show = null, direct = null;
  if (bakeType) {
    bakeA = program(BAKE_A); bakeB = program(BAKE_B); show = program(SHOW);
    if (!bakeA || !bakeB || !show) bakeType = null;
  }
  if (!bakeType) { direct = program(DIRECT); if (!direct) { giveUp(); return; } }

  // --- View: drag to rotate ----------------------------------------------------
  var ELEV0 = 0.17, ELEV_MAX = 1.45;
  canvas.title = 'Drag to rotate, double-click to reset';
  var elev = ELEV0, azim = 0, velE = 0, velA = 0, dragging = false, px = 0, py = 0, lastMove = 0;
  var tracedElev = null;       // elevation the baked light paths were traced for
  function interacting() { return dragging || Math.abs(velE) > 1e-4 || Math.abs(velA) > 1e-4; }
  function turn(dx, dy) {
    var k = 2.4 / Math.max(canvas.clientWidth, 1);   // a full-width drag turns ~140 degrees
    azim -= dx * k;
    elev = Math.max(-ELEV_MAX, Math.min(ELEV_MAX, elev + dy * k));
  }
  canvas.addEventListener('pointerdown', function (e) {
    dragging = true; px = e.clientX; py = e.clientY; velE = velA = 0; lastMove = performance.now();
    canvas.setPointerCapture(e.pointerId); canvas.classList.add('is-dragging'); kick();
  });
  canvas.addEventListener('pointermove', function (e) {
    if (!dragging) return;
    var now = performance.now(), dx = e.clientX - px, dy = e.clientY - py, dt = Math.max(now - lastMove, 1);
    px = e.clientX; py = e.clientY; lastMove = now;
    var e0 = elev, a0 = azim;
    turn(dx, dy);
    velA = 0.6 * velA + 0.4 * (azim - a0) / dt; velE = 0.6 * velE + 0.4 * (elev - e0) / dt;   // radians per ms
    kick();
  });
  function release() {
    if (!dragging) return;
    dragging = false; canvas.classList.remove('is-dragging');
    if (performance.now() - lastMove > 80 || reduceMotion) velA = velE = 0;   // let go without flicking
    kick();
  }
  canvas.addEventListener('pointerup', release);
  canvas.addEventListener('pointercancel', release);
  canvas.addEventListener('dblclick', function () { elev = ELEV0; azim = 0; velA = velE = 0; kick(); });

  // --- Sizing ------------------------------------------------------------------
  var MAX_PX = bakeType ? 760 : 360;      // tracing every frame is expensive: keep it small
  var W = 0, H = 0, targets = null, baked = 0, BAKE_SLICES = 6;
  var dragScale = 1, slowFrames = 0;      // lower the resolution while tilting if frames are slow
  function resize() {
    var w = canvas.clientWidth, h = canvas.clientHeight;
    var scale = Math.min(window.devicePixelRatio || 1, 1.5, MAX_PX / Math.max(w, h, 1)) * dragScale;
    var nw = Math.max(1, Math.round(w * scale)), nh = Math.max(1, Math.round(h * scale));
    if (nw === W && nh === H) return;
    W = nw; H = nh; canvas.width = W; canvas.height = H;
    if (bakeType) {
      if (targets) targets.forEach(function (t) { gl.deleteTexture(t.tex); gl.deleteFramebuffer(t.fb); });
      targets = [makeTarget(W, H, bakeType), makeTarget(W, H, bakeType)];
      if (!targets[0] || !targets[1]) {           // fall back to tracing every frame
        bakeType = null; targets = null; direct = program(DIRECT); MAX_PX = 360; W = H = 0; resize(); return;
      }
      baked = 0;
    }
  }

  // Bake the light paths a slice at a time so no single frame stalls for long.
  function bakeStep() {
    var y0 = Math.floor(H * baked / BAKE_SLICES), y1 = Math.floor(H * (baked + 1) / BAKE_SLICES);
    gl.enable(gl.SCISSOR_TEST);
    gl.scissor(0, y0, W, y1 - y0);
    gl.viewport(0, 0, W, H);
    [[bakeA, 0], [bakeB, 1]].forEach(function (pair) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, targets[pair[1]].fb);
      gl.useProgram(pair[0].p);
      gl.uniform2f(pair[0].uRes, W, H);
      gl.uniform1f(pair[0].uElev, elev);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    });
    gl.disable(gl.SCISSOR_TEST);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    baked++;
  }

  var reduceMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var everShown = false;

  // --- Light/dark: follow the site's theme toggle, or the system setting ---------
  var root = document.documentElement;
  var darkMq = window.matchMedia ? window.matchMedia('(prefers-color-scheme: dark)') : null;
  function isLight() {
    var t = root.getAttribute('data-theme');
    if (t === 'light' || t === 'dark') return t === 'light';
    return !(darkMq && darkMq.matches);
  }
  var darkLabel = canvas.getAttribute('aria-label') || '';
  var lightLabel = 'An animated white hole, a spinning black hole run backward in time: ' +
    'its disk drawn in warm ink, unwinding outward, on a white sky with dark stars';
  function label() { canvas.setAttribute('aria-label', lightTarget ? lightLabel : darkLabel); }
  var lightTarget = isLight() ? 1 : 0, light = lightTarget;
  label();
  function onTheme() { lightTarget = isLight() ? 1 : 0; if (reduceMotion) light = lightTarget; label(); kick(); }
  new MutationObserver(onTheme).observe(root, { attributes: true, attributeFilter: ['data-theme'] });
  if (darkMq && darkMq.addEventListener) darkMq.addEventListener('change', onTheme);

  // The disk clock runs forward for the black hole and backward for the white hole,
  // easing through zero when the theme switches.
  var clock = 8.0, prev = null;
  function render(now) {
    var dt = prev === null ? 0 : Math.min((now - prev) / 1000, 0.1);
    prev = now;
    if (light !== lightTarget) {
      light += Math.sign(lightTarget - light) * Math.min(Math.abs(lightTarget - light), dt / 0.6);
    }
    if (!reduceMotion) clock += dt * (1 - 2 * light);
    var t = clock;
    // Coast after a flick, slowing down smoothly.
    if (!dragging && (velA || velE)) {
      var ms = dt * 1000, decay = Math.exp(-ms / 350);
      azim += velA * ms; elev = Math.max(-ELEV_MAX, Math.min(ELEV_MAX, elev + velE * ms));
      velA *= decay; velE *= decay;
      if (Math.abs(velA) < 1e-4 && Math.abs(velE) < 1e-4) velA = velE = 0;
    }
    // Pick the resolution: drop it while tilting if frames are slow, restore it afterwards.
    if (interacting() && dt > 0.045) { if (++slowFrames > 2 && dragScale > 0.35) { dragScale *= 0.7; slowFrames = 0; } }
    else slowFrames = 0;
    if (!interacting()) dragScale = 1;
    resize();
    if (bakeType) {
      if (!everShown) {                    // first time: spread the tracing over a few frames
        if (baked < BAKE_SLICES) { bakeStep(); if (baked < BAKE_SLICES) return false; }
        tracedElev = elev;
      } else if (baked < BAKE_SLICES || elev !== tracedElev) {
        baked = 0; while (baked < BAKE_SLICES) bakeStep();   // re-trace everything now
        tracedElev = elev;
      }
      gl.viewport(0, 0, W, H);
      gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
      gl.useProgram(show.p);
      gl.uniform2f(show.uRes, W, H); gl.uniform1f(show.uTime, t); gl.uniform1f(show.uLight, light);
      gl.uniform1f(show.uElev, elev); gl.uniform1f(show.uAzim, azim);
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, targets[0].tex); gl.uniform1i(show.uA, 0);
      gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, targets[1].tex); gl.uniform1i(show.uB, 1);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    } else {
      gl.viewport(0, 0, W, H);
      gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
      gl.useProgram(direct.p);
      gl.uniform2f(direct.uRes, W, H); gl.uniform1f(direct.uTime, t); gl.uniform1f(direct.uLight, light);
      gl.uniform1f(direct.uElev, elev); gl.uniform1f(direct.uAzim, azim);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    }
    canvas.classList.add('is-ready'); everShown = true;
    return true;
  }

  var visible = true, running = false, last = 0;
  function loop(now) {
    if (!visible || document.hidden) { running = false; return; }
    var ready = baked >= BAKE_SLICES || !bakeType;
    if (!ready || reduceMotion || interacting()) {             // full frame rate while rotating
      var done = render(now);
      if (reduceMotion && done && !interacting()) { running = false; return; }   // one still frame is enough
    } else if (now - last > 1000 / 30) { last = now; render(now); }   // cap at 30 fps
    requestAnimationFrame(loop);
  }
  function kick() { if (!running) { running = true; requestAnimationFrame(loop); } }

  if ('IntersectionObserver' in window) {
    new IntersectionObserver(function (e) { visible = e[0].isIntersecting; if (visible) kick(); }).observe(canvas);
  }
  document.addEventListener('visibilitychange', kick);
  window.addEventListener('resize', kick);
  kick();
})();
