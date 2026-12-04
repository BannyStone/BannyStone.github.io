// Animated black hole for the homepage: an original WebGL fragment shader.
// Light rays are traced backwards from the camera and bent by an approximate
// Schwarzschild gravity term; rays that cross the disk plane pick up the glow
// of a swirling, Doppler-beamed accretion disk. Empty space stays transparent
// so the page background shows through.
(function () {
  var canvas = document.querySelector('canvas[data-blackhole]');
  if (!canvas) return;

  var gl = canvas.getContext('webgl', { premultipliedAlpha: true, alpha: true, antialias: false });
  if (!gl) { canvas.closest('.hero').hidden = true; return; }

  var vert = 'attribute vec2 p; void main(){ gl_Position = vec4(p, 0.0, 1.0); }';

  var frag = [
    'precision highp float;',
    'uniform vec2 uRes;',
    'uniform float uTime;',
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
    'const float R_IN = 3.0;',   // inner edge of the disk (in units of the horizon radius)
    'const float R_OUT = 11.0;',  // outer edge
    '',
    // Disk emission at a hit point, as premultiplied rgb + alpha.
    'vec4 disk(vec3 hit, vec3 rayDir){',
    '  float r = length(hit.xz);',
    '  if (r < R_IN || r > R_OUT) return vec4(0.0);',
    '  float phi = atan(hit.z, hit.x);',
    '  float omega = 2.2 * pow(r, -1.5);',              // Keplerian: inner gas orbits faster
    '  float swirl = phi + omega * uTime;',
    '  vec2 q = vec2(r * 1.6, swirl * 3.0);',
    '  float streaks = fbm(vec2(q.x * 1.3, q.y * 1.0 + q.x * 0.6));',
    '  streaks = 0.35 + 0.9 * streaks * streaks;',
    // Temperature-like brightness profile, zero at the inner edge.
    '  float temp = pow(R_IN / r, 2.2) * sqrt(max(0.0, 1.0 - sqrt(R_IN / r))) * 4.2;',
    // Relativistic beaming: the side moving toward the camera is brighter.
    '  vec3 vdir = normalize(vec3(-hit.z, 0.0, hit.x));',
    '  float beta = clamp(sqrt(0.5 / r), 0.0, 0.6);',
    '  float gamma = 1.0 / sqrt(1.0 - beta * beta);',
    '  float g = 1.0 / (gamma * (1.0 - beta * dot(vdir, -rayDir)));',
    '  float I = temp * streaks * pow(g, 3.0);',
    '  float edge = smoothstep(R_OUT, R_OUT - 3.5, r) * smoothstep(R_IN, R_IN + 0.4, r);',
    '  I *= edge;',
    '  vec3 hot = vec3(1.0, 0.93, 0.80);',
    '  vec3 warm = vec3(1.0, 0.52, 0.16);',
    '  vec3 cool = vec3(0.75, 0.18, 0.05);',
    '  vec3 col = mix(cool, warm, smoothstep(0.0, 0.6, I));',
    '  col = mix(col, hot, smoothstep(0.6, 2.2, I));',
    '  float a = clamp(I * 0.85, 0.0, 1.0);',
    '  return vec4(col * I, a);',
    '}',
    '',
    'void main(){',
    '  vec2 uv = (gl_FragCoord.xy - 0.5 * uRes) / uRes.y;',
    // Camera slightly above the disk plane, gently tilted.
    '  float elev = 0.16;',
    '  float camDist = 26.0;',
    '  vec3 ro = camDist * vec3(0.0, sin(elev), -cos(elev));',
    '  vec3 fw = normalize(-ro);',
    '  vec3 right = normalize(cross(vec3(0.0, 1.0, 0.0), fw));',
    '  vec3 up = cross(fw, right);',
    '  float roll = -0.28;',
    '  vec2 ruv = mat2(cos(roll), -sin(roll), sin(roll), cos(roll)) * uv;',
    '  vec3 rd = normalize(fw + 0.78 * (ruv.x * right + ruv.y * up));',
    '',
    '  vec3 pos = ro, vel = rd;',
    '  float h2 = dot(cross(pos, vel), cross(pos, vel));',
    '  vec3 col = vec3(0.0);',
    '  float alpha = 0.0;',
    '  for (int i = 0; i < 260; i++){',
    '    float r2 = dot(pos, pos);',
    '    float r = sqrt(r2);',
    '    if (r < 1.0){ alpha = 1.0; break; }',                         // fell into the horizon
    '    if (r > camDist + 4.0 && dot(pos, vel) > 0.0) break;',         // escaped
    '    float dt = clamp(0.09 * (r - 0.7), 0.025, 1.2);',
    '    vec3 acc = -1.5 * h2 * pos / (r2 * r2 * r);',
    '    vel += acc * dt;',
    '    vec3 np = pos + vel * dt;',
    '    if (pos.y * np.y < 0.0){',
    '      vec3 hit = mix(pos, np, pos.y / (pos.y - np.y));',
    '      vec4 d = disk(hit, normalize(vel));',
    '      col += (1.0 - alpha) * d.rgb;',
    '      alpha += (1.0 - alpha) * d.a;',
    '      if (alpha > 0.995) break;',
    '    }',
    '    pos = np;',
    '  }',
    '  col = 1.0 - exp(-col * 1.4);',                                   // soft tone map
    // A soft, round patch of dark space with faint stars behind the hole, so it reads
    // the same on light and dark pages; it fades out before the canvas edge.
    '  float ru = length(uv);',
    '  float space = 1.0 - smoothstep(0.34, 0.5, ru);',
    '  vec2 sp = gl_FragCoord.xy / uRes.y * 260.0;',
    '  float star = step(0.996, hash(floor(sp))) * hash(floor(sp) + 7.0);',
    '  vec3 bg = vec3(0.035, 0.035, 0.045) + vec3(0.8) * star * (1.0 - alpha);',
    '  col = col + (1.0 - alpha) * bg * space;',
    '  alpha = alpha + (1.0 - alpha) * space;',
    '  float fade = 1.0 - smoothstep(0.42, 0.5, ru);',
    '  col *= fade; alpha *= fade;',
    '  gl_FragColor = vec4(col, alpha);',
    '}'
  ].join('\n');

  function compile(type, src) {
    var s = gl.createShader(type);
    gl.shaderSource(s, src);
    gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) { console.error(gl.getShaderInfoLog(s)); return null; }
    return s;
  }
  var vs = compile(gl.VERTEX_SHADER, vert), fs = compile(gl.FRAGMENT_SHADER, frag);
  if (!vs || !fs) { canvas.closest('.hero').hidden = true; return; }
  var prog = gl.createProgram();
  gl.attachShader(prog, vs); gl.attachShader(prog, fs); gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) { canvas.closest('.hero').hidden = true; return; }
  gl.useProgram(prog);

  var buf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buf);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  var loc = gl.getAttribLocation(prog, 'p');
  gl.enableVertexAttribArray(loc);
  gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
  var uRes = gl.getUniformLocation(prog, 'uRes'), uTime = gl.getUniformLocation(prog, 'uTime');

  // Keep the pixel count modest: this is a background flourish, not a benchmark.
  var MAX_PX = 720;
  function resize() {
    var w = canvas.clientWidth, h = canvas.clientHeight;
    var scale = Math.min(window.devicePixelRatio || 1, 1.5, MAX_PX / Math.max(w, h, 1));
    var W = Math.max(1, Math.round(w * scale)), H = Math.max(1, Math.round(h * scale));
    if (canvas.width !== W || canvas.height !== H) { canvas.width = W; canvas.height = H; }
    gl.viewport(0, 0, W, H);
    gl.uniform2f(uRes, W, H);
  }

  var reduceMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var visible = true, running = false, start = performance.now(), last = 0;

  function draw(now) {
    resize();
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.uniform1f(uTime, reduceMotion ? 8.0 : (now - start) / 1000);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }
  function loop(now) {
    if (!visible || document.hidden) { running = false; return; }
    if (now - last > 1000 / 30) { last = now; draw(now); }     // cap at 30 fps
    requestAnimationFrame(loop);
  }
  function kick() { if (!running && !reduceMotion) { running = true; requestAnimationFrame(loop); } }

  draw(performance.now());
  if (reduceMotion) { window.addEventListener('resize', function () { draw(performance.now()); }); return; }

  if ('IntersectionObserver' in window) {
    new IntersectionObserver(function (entries) {
      visible = entries[0].isIntersecting;
      if (visible) kick();
    }).observe(canvas);
  }
  document.addEventListener('visibilitychange', kick);
  kick();
})();
