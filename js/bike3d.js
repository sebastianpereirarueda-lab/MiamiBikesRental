/* 3D bikes in the "Our Bikes" section.
 * Each bike is its own photo as a studio shot (assets/bikes3d/<bike>.webp, with its floor shadow and reflection),
 * given depth by a depth map (<bike>-depth.webp) and turned gently. Move the mouse over it, or drag it sideways.
 * A bike with "spin" in js/site-data.js uses real walk-around frames instead and turns all the way round.
 * No library: plain WebGL. One hidden drawing surface serves every bike, and only bikes on screen are drawn.
 * Without WebGL, with "reduce motion" on, or if anything here fails, the still picture stays in place. */
(function () {
  const stages = [...document.querySelectorAll("[data-bike3d]")];
  const calm = window.matchMedia("(prefers-reduced-motion: reduce)");
  if (!stages.length || calm.matches || !("IntersectionObserver" in window)) return;

  const surface = document.createElement("canvas");
  const options = { alpha: true, antialias: true, premultipliedAlpha: true };
  const gl2 = surface.getContext("webgl2", options);
  const gl = gl2 || surface.getContext("webgl", options);
  if (!gl || !gl.getParameter(gl.MAX_VERTEX_TEXTURE_IMAGE_UNITS)) return;

  const VERT = `
    attribute vec2 uv; uniform sampler2D depth; uniform vec2 size, stage, centre; uniform float yaw, pitch, relief;
    varying vec2 vUv;
    void main() {
      vUv = uv;
      vec3 p = vec3((uv.x - .5) * size.x, (.5 - uv.y) * size.y, (texture2D(depth, uv).r - .5) * relief * size.x);
      float c = cos(yaw), s = sin(yaw), cp = cos(pitch), sp = sin(pitch);
      p = vec3(c * p.x + s * p.z, p.y, c * p.z - s * p.x);
      p = vec3(p.x, cp * p.y - sp * p.z, cp * p.z + sp * p.y);
      float cam = 3.4 * max(size.x, size.y), w = (cam - p.z) / cam;
      vec2 at = centre + p.xy / w;
      gl_Position = vec4(at / stage * 2. * w, -p.z / cam * w, w);
    }`;
  const FRAG = `
    precision mediump float;
    uniform sampler2D photo; uniform float light; varying vec2 vUv;
    void main() {
      vec4 c = texture2D(photo, vUv);
      float glow = 1. + .10 * smoothstep(.45, 0., abs(vUv.x - light)); // a soft light that passes over as it turns
      gl_FragColor = vec4(min(c.rgb * glow, vec3(c.a)), c.a);
    }`;
  const shader = (type, src) => {
    const s = gl.createShader(type);
    gl.shaderSource(s, src);
    gl.compileShader(s);
    return s;
  };
  const prog = gl.createProgram();
  gl.attachShader(prog, shader(gl.VERTEX_SHADER, VERT));
  gl.attachShader(prog, shader(gl.FRAGMENT_SHADER, FRAG));
  gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return;
  gl.useProgram(prog);
  const U = {};
  "photo depth size stage centre yaw pitch relief light".split(" ").forEach((n) => (U[n] = gl.getUniformLocation(prog, n)));

  // One shared grid, stretched over each photo.
  const N = 90;
  const points = [];
  const faces = [];
  for (let y = 0; y <= N; y++) for (let x = 0; x <= N; x++) points.push(x / N, y / N);
  for (let y = 0; y < N; y++)
    for (let x = 0; x < N; x++) {
      const i = y * (N + 1) + x;
      faces.push(i, i + 1, i + N + 1, i + 1, i + N + 2, i + N + 1);
    }
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(points), gl.STATIC_DRAW);
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(faces), gl.STATIC_DRAW);
  const at = gl.getAttribLocation(prog, "uv");
  gl.enableVertexAttribArray(at);
  gl.vertexAttribPointer(at, 2, gl.FLOAT, false, 0, 0);
  gl.enable(gl.BLEND);
  gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  gl.uniform1i(U.photo, 0);
  gl.uniform1i(U.depth, 1);

  const load = (src) =>
    new Promise((ok, no) => {
      const i = new Image();
      i.onload = () => ok(i);
      i.onerror = no;
      i.src = src;
    });
  const texture = (img, sharp) => {
    const t = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    if (sharp && gl2) { // clean edges when the picture is drawn small
      gl.generateMipmap(gl.TEXTURE_2D);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
      const fine = gl.getExtension("EXT_texture_filter_anisotropic");
      if (fine) gl.texParameterf(gl.TEXTURE_2D, fine.TEXTURE_MAX_ANISOTROPY_EXT, 8);
    }
    return t;
  };

  const SWING = 0.13; // how far a bike turns by itself, in radians: small on purpose, so the photo never looks bent
  const REACH = 0.24; // how far a visitor can turn it
  const bikes = stages.map((el, i) => ({
    el, i, img: el.querySelector(".cut"), spin: Number(el.dataset.spinFrames) || 0,
    relief: Number(el.dataset.relief) || 0.3, seen: false, turn: 0, want: null, hold: 0,
  }));

  const addCanvas = (b) => {
    b.canvas = document.createElement("canvas");
    b.canvas.className = "bike3d";
    b.canvas.setAttribute("aria-hidden", "true");
    b.ctx = b.canvas.getContext("2d");
    b.img.after(b.canvas);
  };

  // Walk-around frames: 01.jpg, 02.jpg… in the bike's "spin" folder, filling the stage.
  const startSpin = async (b) => {
    const names = Array.from({ length: b.spin }, (_, n) => `${b.el.dataset.spin}${String(n + 1).padStart(2, "0")}.jpg`);
    b.frames = await Promise.all(names.map(load));
    addCanvas(b);
    b.at = 0;
    b.photo = true;
  };
  const drawSpin = (b, now) => {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const W = Math.round(b.el.clientWidth * dpr), H = Math.round(b.el.clientHeight * dpr);
    if (b.canvas.width !== W || b.canvas.height !== H) { b.canvas.width = W; b.canvas.height = H; }
    const step = Math.min(now - (b.last || now), 60);
    b.last = now;
    if (b.want === null) b.at += (step / 14000) * b.spin; // one slow turn every 14 seconds
    else b.at += ((b.want - (b.from || 0)) / (2 * REACH)) * b.spin, b.from = b.want;
    if (b.want === null) b.from = undefined;
    const f = b.frames[((Math.round(b.at) % b.spin) + b.spin) % b.spin];
    const k = Math.max(W / f.naturalWidth, H / f.naturalHeight), w = f.naturalWidth * k, h = f.naturalHeight * k;
    b.ctx.drawImage(f, (W - w) / 2, (H - h) / 2, w, h);
    if (!b.live) { b.live = true; b.el.classList.add("is-3d"); }
  };

  const start = async (b) => {
    if (b.started) return;
    b.started = true;
    try {
      if (b.spin) return await startSpin(b);
      const [photo, depth] = await Promise.all([load(b.img.currentSrc || b.img.src), load(b.el.dataset.bike3d)]);
      b.photo = texture(photo, true);
      b.depth = texture(depth);
      b.ratio = photo.naturalWidth / photo.naturalHeight;
      addCanvas(b);
    } catch (e) {
      b.photo = null; // the still picture stays
    }
  };

  const draw = (b, now) => {
    if (b.spin) return drawSpin(b, now);
    const box = b.el.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const W = Math.round(b.el.clientWidth * dpr), H = Math.round(b.el.clientHeight * dpr);
    if (!W || !H || !box.width) return;
    if (b.canvas.width !== W || b.canvas.height !== H) { b.canvas.width = W; b.canvas.height = H; }
    // Same place and size as the still picture (object-fit: contain, bottom centre).
    const iw = b.img.offsetWidth * dpr, ih = b.img.offsetHeight * dpr;
    const w = Math.min(iw, ih * b.ratio), h = w / b.ratio;
    const cx = (b.img.offsetLeft + b.img.offsetWidth / 2) * dpr - W / 2;
    const cy = H / 2 - ((b.img.offsetTop + b.img.offsetHeight) * dpr - h / 2);

    const t = now / 1000 + b.i * 1.7;
    const idle = Math.sin(t * 0.55) * SWING;
    b.hold += ((b.want === null ? 0 : 1) - b.hold) * 0.07;
    if (b.want !== null) b.turn += (b.want - b.turn) * 0.12;
    const yaw = idle * (1 - b.hold) + b.turn * b.hold;

    if (surface.width < W || surface.height < H) {
      surface.width = Math.max(surface.width, W);
      surface.height = Math.max(surface.height, H);
    }
    gl.viewport(0, surface.height - H, W, H);
    gl.enable(gl.SCISSOR_TEST);
    gl.scissor(0, surface.height - H, W, H);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, b.photo);
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, b.depth);
    gl.uniform2f(U.size, w, h);
    gl.uniform2f(U.stage, W, H);
    gl.uniform2f(U.centre, cx, cy);
    gl.uniform1f(U.yaw, yaw);
    gl.uniform1f(U.pitch, 0);
    gl.uniform1f(U.relief, b.relief);
    gl.uniform1f(U.light, 0.5 - (yaw / REACH) * 0.75);
    gl.drawElements(gl.TRIANGLES, faces.length, gl.UNSIGNED_SHORT, 0);
    b.ctx.clearRect(0, 0, W, H);
    b.ctx.drawImage(surface, 0, 0, W, H, 0, 0, W, H);
    if (!b.live) { b.live = true; b.el.classList.add("is-3d"); }
  };

  let running = false;
  const frame = (now) => {
    const active = bikes.filter((b) => b.seen && b.photo);
    try {
      active.forEach((b) => draw(b, now));
    } catch (e) {
      return stop();
    }
    running = !document.hidden && bikes.some((b) => b.seen);
    if (running) requestAnimationFrame(frame);
  };
  const wake = () => { if (!running && !stopped) { running = true; requestAnimationFrame(frame); } };
  let stopped = false;
  const stop = () => { // back to the still pictures
    stopped = true;
    running = false;
    bikes.forEach((b) => { b.seen = false; b.photo = null; b.el.classList.remove("is-3d"); if (b.canvas) b.canvas.remove(); });
    io.disconnect();
  };
  const io = new IntersectionObserver(
    (list) => list.forEach((en) => {
      const b = bikes.find((x) => x.el === en.target);
      b.seen = en.isIntersecting && !stopped;
      if (b.seen) { start(b); wake(); }
    }),
    { rootMargin: "120px" }
  );
  bikes.forEach((b) => io.observe(b.el));
  document.addEventListener("visibilitychange", () => !document.hidden && wake());
  surface.addEventListener("webglcontextlost", stop);
  if (calm.addEventListener) calm.addEventListener("change", () => calm.matches && stop());

  // Turning by hand: follow the mouse, or drag sideways with a finger (up and down still scrolls the page).
  bikes.forEach((b) => {
    let from = null, moved = 0;
    b.el.addEventListener("pointerdown", (e) => {
      if (e.pointerType !== "mouse") { from = { x: e.clientX, turn: b.turn * b.hold }; moved = 0; }
    });
    b.el.addEventListener("pointermove", (e) => {
      const wide = b.el.clientWidth;
      if (e.pointerType === "mouse") b.want = ((e.clientX - b.el.getBoundingClientRect().left) / wide - 0.5) * 2 * REACH;
      else if (from) {
        moved = Math.max(moved, Math.abs(e.clientX - from.x));
        b.want = Math.max(-REACH, Math.min(REACH, from.turn + ((e.clientX - from.x) / wide) * 2.2 * REACH));
      }
    });
    const release = () => { b.want = null; from = null; };
    ["pointerleave", "pointerup", "pointercancel"].forEach((n) => b.el.addEventListener(n, release));
    // A drag is not a tap: don't open the bike's page after turning it.
    b.el.addEventListener("click", (e) => { if (moved > 10) { e.preventDefault(); e.stopImmediatePropagation(); } moved = 0; }, true);
    b.el.addEventListener("dragstart", (e) => e.preventDefault());
  });
})();
