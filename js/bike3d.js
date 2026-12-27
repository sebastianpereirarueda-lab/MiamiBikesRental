/* 3D bikes in the "Our Bikes" section.
 * Each bike is its own photo, cut out (assets/bikes3d/<bike>-cut.webp), pushed into relief by a depth map
 * (<bike>-depth.webp) and swayed slowly. Move the mouse over it, or drag it sideways, to turn it.
 * No library: plain WebGL. One hidden drawing surface serves every bike, and only bikes on screen are drawn.
 * Without WebGL, with "reduce motion" on, or if anything here fails, the still cut-out stays in place. */
(function () {
  const stages = [...document.querySelectorAll("[data-bike3d]")];
  const calm = window.matchMedia("(prefers-reduced-motion: reduce)");
  if (!stages.length || calm.matches || !("IntersectionObserver" in window)) return;

  const surface = document.createElement("canvas");
  const gl = surface.getContext("webgl", { alpha: true, antialias: true, premultipliedAlpha: true });
  if (!gl || !gl.getParameter(gl.MAX_VERTEX_TEXTURE_IMAGE_UNITS)) return;

  const VERT = `
    attribute vec2 uv; uniform sampler2D depth; uniform vec2 size, stage, centre; uniform float yaw, pitch, relief, bob;
    varying vec2 vUv;
    void main() {
      vUv = uv;
      vec3 p = vec3((uv.x - .5) * size.x, (.5 - uv.y) * size.y, (texture2D(depth, uv).r - .5) * relief * size.x);
      float c = cos(yaw), s = sin(yaw), cp = cos(pitch), sp = sin(pitch);
      p = vec3(c * p.x + s * p.z, p.y, c * p.z - s * p.x);
      p = vec3(p.x, cp * p.y - sp * p.z, cp * p.z + sp * p.y);
      float cam = 3.4 * max(size.x, size.y), w = (cam - p.z) / cam;
      vec2 at = centre + vec2(p.x, p.y + bob) / w;
      gl_Position = vec4(at / stage * 2. * w, -p.z / cam * w, w);
    }`;
  const FRAG = `
    precision mediump float;
    uniform sampler2D photo, depth; uniform float yaw, pass, light, relief; varying vec2 vUv;
    void main() {
      vec4 c = texture2D(photo, vUv);
      if (pass < .5 ? c.a < .6 : c.a >= .6 || c.a < .01) discard;
      vec2 e = vec2(.008, 0.);
      vec3 n = normalize(vec3(texture2D(depth, vUv - e.xy).r - texture2D(depth, vUv + e.xy).r,
                              texture2D(depth, vUv + e.yx).r - texture2D(depth, vUv - e.yx).r, .10));
      vec3 l = normalize(vec3(light, .55, .8));
      float d = max(dot(n, l), 0.), s = pow(max(dot(n, normalize(l + vec3(0., 0., 1.))), 0.), 18.);
      vec3 rgb = c.rgb * (.80 + .34 * d) + c.a * vec3(1., .72, .5) * s * .05;
      gl_FragColor = vec4(min(rgb, vec3(c.a)), c.a);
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
  "photo depth size stage centre yaw pitch relief bob pass light".split(" ").forEach((n) => (U[n] = gl.getUniformLocation(prog, n)));

  // One shared grid, stretched over each photo.
  const N = 180;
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
  gl.enable(gl.DEPTH_TEST);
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
  const texture = (img) => {
    const t = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    return t;
  };

  const SWING = 0.36; // how far a bike turns by itself, in radians (about 20 degrees each way)
  const REACH = 0.46; // how far a visitor can turn it
  const bikes = stages.map((el, i) => ({
    el, i, img: el.querySelector(".cut"), shadow: el.querySelector(".stage-shadow"),
    relief: Number(el.dataset.relief) || 0.3, seen: false, turn: 0, want: null, hold: 0,
  }));

  const start = async (b) => {
    if (b.started) return;
    b.started = true;
    try {
      const [photo, depth] = await Promise.all([load(b.img.currentSrc || b.img.src), load(b.el.dataset.bike3d)]);
      b.photo = texture(photo);
      b.depth = texture(depth);
      b.ratio = photo.naturalWidth / photo.naturalHeight;
      b.canvas = document.createElement("canvas");
      b.canvas.className = "bike3d";
      b.canvas.setAttribute("aria-hidden", "true");
      b.ctx = b.canvas.getContext("2d");
      b.img.after(b.canvas);
    } catch (e) {
      b.photo = null; // the still picture stays
    }
  };

  const draw = (b, now) => {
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
    const bob = (Math.sin(t * 1.1) * 0.5 + 0.5) * h * 0.018;

    if (surface.width < W || surface.height < H) {
      surface.width = Math.max(surface.width, W);
      surface.height = Math.max(surface.height, H);
    }
    gl.viewport(0, surface.height - H, W, H);
    gl.enable(gl.SCISSOR_TEST);
    gl.scissor(0, surface.height - H, W, H);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, b.photo);
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, b.depth);
    gl.uniform2f(U.size, w, h);
    gl.uniform2f(U.stage, W, H);
    gl.uniform2f(U.centre, cx, cy);
    gl.uniform1f(U.yaw, yaw);
    gl.uniform1f(U.pitch, 0.03 + Math.sin(t * 0.4) * 0.015);
    gl.uniform1f(U.relief, b.relief);
    gl.uniform1f(U.bob, bob);
    gl.uniform1f(U.light, 0.9 - yaw * 2.6);
    // Solid parts first, then glass and soft edges over them.
    gl.depthMask(true);
    gl.uniform1f(U.pass, 0);
    gl.drawElements(gl.TRIANGLES, faces.length, gl.UNSIGNED_SHORT, 0);
    gl.depthMask(false);
    gl.uniform1f(U.pass, 1);
    gl.drawElements(gl.TRIANGLES, faces.length, gl.UNSIGNED_SHORT, 0);
    gl.depthMask(true);
    b.ctx.clearRect(0, 0, W, H);
    b.ctx.drawImage(surface, 0, 0, W, H, 0, 0, W, H);
    if (b.shadow) b.shadow.style.transform = `translateX(${(-yaw * 6).toFixed(2)}%) scale(${(1 - Math.abs(yaw) * 0.18 - bob / h * 3).toFixed(3)}, 1)`;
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
