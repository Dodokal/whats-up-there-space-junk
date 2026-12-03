// globe.js — the three.js scene: Earth, stars, glow, orbit rings and ~35,000 dots.
import * as THREE from 'three';

const DEG = Math.PI / 180;

/** lat/lon (deg) + radius (Earth radii) → three.js position. Matches orbit.js axes. */
export function toScene(lat, lon, r = 1) {
  const cl = Math.cos(lat * DEG);
  return new THREE.Vector3(r * cl * Math.cos(lon * DEG), r * Math.sin(lat * DEG), -r * cl * Math.sin(lon * DEG));
}

/* ---------- Earth texture painted from country outlines ---------- */
export function paintEarth(world, { size = 2048, fill = () => null, highlight = ['Malawi', 'Ethiopia', 'Nepal'] } = {}) {
  const W = size, H = size / 2;
  const c = document.createElement('canvas'); c.width = W; c.height = H;
  const g = c.getContext('2d');
  const sea = g.createLinearGradient(0, 0, 0, H);
  sea.addColorStop(0, '#173a73'); sea.addColorStop(0.5, '#1d4a8a'); sea.addColorStop(1, '#173a73');
  g.fillStyle = sea; g.fillRect(0, 0, W, H);
  // faint graticule every 30°
  g.strokeStyle = 'rgba(255,255,255,.07)'; g.lineWidth = 1;
  for (let lon = -180; lon <= 180; lon += 30) { const x = (lon + 180) / 360 * W; g.beginPath(); g.moveTo(x, 0); g.lineTo(x, H); g.stroke(); }
  for (let lat = -60; lat <= 60; lat += 30) { const y = (90 - lat) / 180 * H; g.beginPath(); g.moveTo(0, y); g.lineTo(W, y); g.stroke(); }

  const X = lon => (lon + 180) / 360 * W, Y = lat => (90 - lat) / 180 * H;
  const unwrap = ring => {                     // fix rings that cross the date line
    const out = [[ring[0][0], ring[0][1]]];
    for (let i = 1; i < ring.length; i++) {
      let lon = ring[i][0]; const prev = out[i - 1][0];
      while (lon - prev > 180) lon -= 360;
      while (lon - prev < -180) lon += 360;
      out.push([lon, ring[i][1]]);
    }
    const f = out[0], l = out[out.length - 1];
    if (Math.abs(l[0] - f[0]) > 180) {        // ring wraps the whole globe (Antarctica): close via the pole
      const pole = out.reduce((s, p) => s + p[1], 0) < 0 ? -90 : 90;
      out.push([l[0], pole], [f[0], pole]);
    }
    return out;
  };
  const draw = (f, style, stroke) => {
    g.beginPath();
    for (const poly of f.polys) for (const ring of poly) {
      const r = unwrap(ring);
      for (const off of [-360, 0, 360]) {
        r.forEach(([lon, lat], i) => i ? g.lineTo(X(lon + off), Y(lat)) : g.moveTo(X(lon + off), Y(lat)));
        g.closePath();
      }
    }
    g.fillStyle = style; g.fill('evenodd');
    g.strokeStyle = stroke; g.lineWidth = size / 1400; g.stroke();
  };
  for (const f of world) draw(f, fill(f.name) || '#3d7f6b', 'rgba(10,16,48,.55)');
  for (const name of highlight || []) {        // our countries, filled in light gold
    const me = world.find(f => f.name === name);
    if (me) draw(me, '#ffe9a8', '#fff');
  }
  return c;
}

/* ---------- the globe ---------- */
export function createGlobe(canvas, { onPick, onInteract } = {}) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
  const DPR = Math.min(window.devicePixelRatio || 1, 2);
  renderer.setPixelRatio(DPR);
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(38, 1, 0.01, 400);
  scene.add(new THREE.AmbientLight(0xffffff, 1.6));
  const sun = new THREE.DirectionalLight(0xffffff, 1.4);
  camera.add(sun); sun.position.set(-2, 2, 3); scene.add(camera);

  // Earth
  const texCache = new WeakMap();
  const earth = new THREE.Mesh(new THREE.SphereGeometry(1, 96, 64),
    new THREE.MeshPhongMaterial({ color: 0x1d4a8a, shininess: 6, specular: 0x223355 }));
  scene.add(earth);

  // soft blue atmosphere
  const glow = new THREE.Mesh(new THREE.SphereGeometry(1.07, 64, 48), new THREE.ShaderMaterial({
    side: THREE.BackSide, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: 'varying vec3 vN; void main(){ vN = normalize(normalMatrix*normal); gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.); }',
    fragmentShader: 'varying vec3 vN; void main(){ float i = pow(0.75 - dot(vN, vec3(0.,0.,1.)), 3.); gl_FragColor = vec4(0.35,0.6,1.,1.)*i; }',
  }));
  scene.add(glow);

  // stars
  {
    const n = 1800, p = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      const u = Math.random() * 2 - 1, t = Math.random() * Math.PI * 2, r = 150 + Math.random() * 60;
      const s = Math.sqrt(1 - u * u);
      p.set([r * s * Math.cos(t), r * u, r * s * Math.sin(t)], i * 3);
    }
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(p, 3));
    scene.add(new THREE.Points(geo, new THREE.PointsMaterial({ color: 0xcfd6ff, size: 1.3 * DPR, sizeAttenuation: false, transparent: true, opacity: 0.7 })));
  }

  // orbit-zone rings (equator plane), shown in chapter 2
  const rings = new THREE.Group(); rings.visible = false; scene.add(rings);
  const ringDefs = [[1 + 2000 / 6378, '#ffe9a8'], [1 + 20200 / 6378, '#ffe9a8'], [1 + 35786 / 6378, '#ffe9a8']];
  for (const [r, col] of ringDefs) {
    const pts = []; for (let i = 0; i <= 256; i++) { const t = i / 256 * Math.PI * 2; pts.push(new THREE.Vector3(r * Math.cos(t), 0, r * Math.sin(t))); }
    const line = new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints(pts),
      new THREE.LineDashedMaterial({ color: col, dashSize: 0.08 * r, gapSize: 0.05 * r, transparent: true, opacity: 0.85 }));
    line.computeLineDistances(); rings.add(line);
  }

  // dots
  let dots = null, N = 0, attrs = null;
  const dotMat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false,
    uniforms: { uScale: { value: 1 } },
    vertexShader: `
      attribute float size; attribute float alpha; attribute vec3 color;
      varying vec3 vC; varying float vA; uniform float uScale;
      void main(){
        vec4 mv = modelViewMatrix * vec4(position, 1.0);
        gl_Position = projectionMatrix * mv;
        gl_PointSize = alpha < 0.01 ? 0.0 : max(size * uScale / -mv.z, 1.6);
        vC = color; vA = alpha;
      }`,
    fragmentShader: `
      varying vec3 vC; varying float vA;
      void main(){
        float d = length(gl_PointCoord - 0.5);
        if (d > 0.5) discard;
        gl_FragColor = vec4(vC, vA * smoothstep(0.5, 0.32, d));
      }`,
  });

  function setObjects(n) {
    N = n;
    const geo = new THREE.BufferGeometry();
    attrs = {
      position: new THREE.BufferAttribute(new Float32Array(n * 3), 3),
      color: new THREE.BufferAttribute(new Float32Array(n * 3), 3),
      size: new THREE.BufferAttribute(new Float32Array(n).fill(2.4), 1),
      alpha: new THREE.BufferAttribute(new Float32Array(n).fill(1), 1),
    };
    for (const [k, a] of Object.entries(attrs)) { a.setUsage(THREE.DynamicDrawUsage); geo.setAttribute(k, a); }
    geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 50);
    dots = new THREE.Points(geo, dotMat); dots.renderOrder = 2; scene.add(dots);
    return { pos: attrs.position.array, col: attrs.color.array, size: attrs.size.array, alpha: attrs.alpha.array };
  }
  const touched = () => { for (const a of Object.values(attrs)) a.needsUpdate = true; };
  const touchPos = () => { attrs.position.needsUpdate = true; };

  /* ---------- camera: orbit around Earth ---------- */
  const view = { lon: 30, lat: 12, dist: 3.6, tLon: 30, tLat: 12, tDist: 3.6 };
  let shiftX = 0, shiftY = 0, W = 1, H = 1, lastTouch = -1e9;
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;

  function resize() {
    W = canvas.clientWidth; H = canvas.clientHeight;
    renderer.setSize(W, H, false);
    camera.aspect = W / H;
    const phone = W <= 760;
    shiftX = phone ? 0 : W * (W > 1100 ? 0.25 : 0.2);   // move Earth right, clear of the story column
    shiftY = 0;
    camera.setViewOffset(W, H, -shiftX, shiftY, W, H);
    camera.updateProjectionMatrix();
    dotMat.uniforms.uScale.value = 3.4 * DPR * Math.min(1.25, Math.max(0.75, H / 800));
  }
  new ResizeObserver(resize).observe(canvas); resize();

  // pointer: drag to spin (horizontal only on touch so the page can still scroll), tap to pick
  let drag = null;
  canvas.addEventListener('pointerdown', e => {
    drag = { x: e.clientX, y: e.clientY, lon: view.tLon, lat: view.tLat, moved: 0, touch: e.pointerType === 'touch' };
    if (!drag.touch) canvas.setPointerCapture(e.pointerId);
  });
  canvas.addEventListener('pointermove', e => {
    if (!drag) return;
    const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
    drag.moved = Math.max(drag.moved, Math.hypot(dx, dy));
    const k = 0.25 * view.dist / 3.6;
    view.tLon = drag.lon - dx * k;
    if (!drag.touch) view.tLat = Math.max(-80, Math.min(80, drag.lat + dy * k));
    lastTouch = performance.now(); onInteract && onInteract();
  });
  const up = e => {
    if (drag && drag.moved < 6) { const i = pick(e.clientX, e.clientY); onPick && onPick(i); }
    drag = null;
  };
  canvas.addEventListener('pointerup', up);
  canvas.addEventListener('pointercancel', () => { drag = null; });

  const tmp = new THREE.Vector3();
  function screenOf(v) {
    tmp.copy(v).project(camera);
    return { x: (tmp.x + 1) / 2 * W, y: (1 - tmp.y) / 2 * H, z: tmp.z };
  }
  function facing(v) {                          // is this point on the side of Earth we can see?
    const c = camera.position, d = tmp.copy(v).sub(c);
    const b = c.dot(d), dd = d.dot(d), cc = c.dot(c) - 1;
    const disc = b * b - dd * cc;                // ray from camera to point vs unit sphere
    if (disc < 0) return true;
    const t = (-b - Math.sqrt(disc)) / dd;
    return !(t > 0 && t < 1);
  }
  function pick(x, y) {
    if (!dots) return -1;
    const rect = canvas.getBoundingClientRect(); x -= rect.left; y -= rect.top;
    const p = attrs.position.array, al = attrs.alpha.array, v = new THREE.Vector3();
    let best = -1, bd = 14 * 14;
    for (let i = 0; i < N; i++) {
      if (al[i] < 0.3) continue;
      v.set(p[3 * i], p[3 * i + 1], p[3 * i + 2]);
      const s = screenOf(v); if (s.z > 1) continue;
      const d = (s.x - x) ** 2 + (s.y - y) ** 2;
      if (d < bd && facing(v)) { bd = d; best = i; }
    }
    return best;
  }

  /* ---------- loop ---------- */
  const frameFns = [];
  let selected = null;
  const selMesh = new THREE.Mesh(new THREE.RingGeometry(0.03, 0.042, 32),
    new THREE.MeshBasicMaterial({ color: 0xffe9a8, side: THREE.DoubleSide, transparent: true, depthTest: false }));
  selMesh.visible = false; selMesh.renderOrder = 3; scene.add(selMesh);

  function frame(t) {
    for (const f of frameFns) f(t);
    if (!reduce && performance.now() - lastTouch > 4000 && !drag) view.tLon += 0.02;
    view.lon += (view.tLon - view.lon) * 0.08; view.lat += (view.tLat - view.lat) * 0.08; view.dist += (view.tDist - view.dist) * 0.06;
    camera.position.copy(toScene(view.lat, view.lon, view.dist)); camera.lookAt(0, 0, 0);
    if (selected !== null && dots) {
      const p = attrs.position.array; selMesh.position.set(p[3 * selected], p[3 * selected + 1], p[3 * selected + 2]);
      selMesh.lookAt(camera.position); selMesh.scale.setScalar(view.dist / 3.6);
    }
    renderer.render(scene, camera);
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);

  return {
    setObjects, touched, touchPos, screenOf, facing, toScene,
    onFrame: f => frameFns.push(f),
    setEarth(c) {                               // one texture per painted canvas (WebGL2 textures can't change size)
      let t = texCache.get(c);
      if (!t) { t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = renderer.capabilities.getMaxAnisotropy(); texCache.set(c, t); }
      earth.material.map = t; earth.material.color.set(0xffffff); earth.material.needsUpdate = true;
    },
    zoom(d) {                                  // on tall phone screens step back so the whole Earth fits the width
      const a = W / H;
      if (W <= 760) d *= 1.12;
      if (a < 1) { const half = Math.atan(Math.tan(19 * DEG) * a); d = Math.max(d, d / 3.4 / Math.sin(0.85 * half)); }
      view.tDist = Math.max(1.6, Math.min(40, d));
    },
    zoomBy(f) { view.tDist = Math.max(1.3, Math.min(40, view.tDist * f)); lastTouch = performance.now(); },
    lookAt(lat, lon) { view.tLat = lat; view.tLon = lon; },
    showRings(on) { rings.visible = on; },
    ringRadii: ringDefs.map(r => r[0]),
    camera,
    select(i) { selected = i < 0 ? null : i; selMesh.visible = selected !== null; },
    get view() { return view; },
    get size() { return { W, H }; },
  };
}
