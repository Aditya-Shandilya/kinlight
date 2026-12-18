// The island in 3D. It only draws: app.js tells it what is on the board and which spots can be picked.
// One unit is the side of a tile. Sand is at height 0, the tops of the tiles at LAND_Y.
import * as T from './three.module.min.js';
import { OrbitControls } from './OrbitControls.js';
import { COLORS, icon, badge } from './art.js';

const LAND_Y = .07, SEA_Y = -.2, TAU = Math.PI * 2;
const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
const ease = k => 1 - (1 - k) ** 3;
const bounce = k => { const n = 7.5625, d = 2.75; return k < 1 / d ? n * k * k : k < 2 / d ? n * (k -= 1.5 / d) * k + .75 : k < 2.5 / d ? n * (k -= 2.25 / d) * k + .9375 : n * (k -= 2.625 / d) * k + .984375; };
const random = seed => () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };

// ---------- building blocks ----------
const box = new T.BoxGeometry(1, 1, 1), ball = new T.IcosahedronGeometry(1, 1);
const tube = (sides, top = 1) => tube[sides + '/' + top] ??= new T.CylinderGeometry(top, 1, 1, sides);
const at = (x, y, z, sx = 1, sy = sx, sz = sx, ry = 0, rx = 0, rz = 0) =>
  new T.Matrix4().compose(new T.Vector3(x, y, z), new T.Quaternion().setFromEuler(new T.Euler(rx, ry, rz)), new T.Vector3(sx, sy, sz));

/** Collects many small shapes into one mesh, so a whole island is a single draw. */
class Kit {
  constructor() { this.pos = []; this.nor = []; this.col = []; }
  add(shape, color, matrix, tint = 0) {
    const g = (shape.index ? shape.toNonIndexed() : shape.clone()).applyMatrix4(matrix); g.computeVertexNormals();
    const c = new T.Color(color); if (tint) c.offsetHSL(0, 0, tint);
    for (const v of g.attributes.position.array) this.pos.push(v);
    for (const v of g.attributes.normal.array) this.nor.push(v);
    for (let i = g.attributes.position.count; i--;) this.col.push(c.r, c.g, c.b);
    g.dispose(); return this;
  }
  geometry() {
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(this.pos, 3));
    g.setAttribute('normal', new T.Float32BufferAttribute(this.nor, 3));
    g.setAttribute('color', new T.Float32BufferAttribute(this.col, 3));
    return g;
  }
}
const matte = new T.MeshLambertMaterial({ vertexColors: true }), bright = new T.MeshBasicMaterial({ vertexColors: true });
// Number tiles: depth is tested as if they stood a little nearer, so trees on the same hex never cover the pips.
const face = new T.MeshBasicMaterial({ vertexColors: true });
face.onBeforeCompile = s => { s.vertexShader = s.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\n  vec4 nearer = projectionMatrix * (mvPosition + vec4(0., 0., .6, 0.)); gl_Position.z = nearer.z / nearer.w * gl_Position.w;'); };
function solid(kit, lit = null) {
  const g = new T.Group(), m = new T.Mesh(kit.geometry(), matte); m.castShadow = m.receiveShadow = true; g.add(m);
  if (lit) g.add(new T.Mesh(lit.geometry(), bright));
  return g;
}

// ---------- scenery ----------
const GROUND = { timber: '#3d9a63', reed: '#93b749', honey: '#f3bb3c', copper: '#c96a42', salt: '#dde7f3' };
const pine = (k, x, z, s, r) => {
  const t = (r() - .5) * .07, a = r() * TAU;
  k.add(tube(5), '#6d4226', at(x, LAND_Y + .05 * s, z, .035 * s, .14 * s, .035 * s));
  k.add(tube(6, 0), '#23764f', at(x, LAND_Y + .22 * s, z, .17 * s, .28 * s, .17 * s, a), t);
  k.add(tube(6, 0), '#38936a', at(x, LAND_Y + .39 * s, z, .125 * s, .26 * s, .125 * s, a + .5), t);
};
const SCENE = {
  timber(k, x, z, r) { for (let i = 0; i < 9; i++) { const a = i / 9 * TAU + r() * .35, d = .5 + r() * .17; pine(k, x + Math.cos(a) * d, z + Math.sin(a) * d, .85 + r() * .5, r); } },
  reed(k, x, z, r) {
    k.add(tube(9), '#4aa9b5', at(x, LAND_Y + .006, z, .5, .02, .42, r() * 3));
    k.add(tube(9), '#79cdd0', at(x - .05, LAND_Y + .012, z - .04, .33, .02, .26, r() * 3));
    for (let i = 0; i < 13; i++) {
      const a = i / 13 * TAU + r() * .3, d = .48 + r() * .18, h = .24 + r() * .16, X = x + Math.cos(a) * d, Z = z + Math.sin(a) * d, l = (r() - .5) * .3;
      k.add(tube(4), '#5d8a2a', at(X, LAND_Y + h / 2, Z, .012, h, .012, 0, l)).add(tube(6), '#84492a', at(X, LAND_Y + h, Z + l * h * .5, .028, .12, .028, 0, l));
    }
  },
  honey(k, x, z, r) {
    const a0 = r() * TAU;
    for (let j = 0; j < 2; j++) {
      const a = a0 + j * 2.6, X = x + Math.cos(a) * .52, Z = z + Math.sin(a) * .52;
      for (let i = 0; i < 4; i++) k.add(tube(8, .86), i % 2 ? '#e2962c' : '#f0b04a', at(X, LAND_Y + .05 + i * .075, Z, .17 - i * .032, .08, .17 - i * .032));
      k.add(ball, '#4c2a10', at(X + Math.cos(a) * .14, LAND_Y + .08, Z + Math.sin(a) * .14, .04));
    }
    for (let i = 0; i < 22; i++) {
      const a = r() * TAU, d = .34 + r() * .4, X = x + Math.cos(a) * d, Z = z + Math.sin(a) * d, h = .06 + r() * .05;
      k.add(tube(3), '#6f9a2f', at(X, LAND_Y + h / 2, Z, .008, h, .008)).add(ball, ['#ffffff', '#f0567a', '#ff8f3f'][i % 3], at(X, LAND_Y + h, Z, .033, .022, .033));
    }
  },
  copper(k, x, z, r) {
    const a0 = r() * TAU;
    for (let i = 0; i < 4; i++) {
      const a = a0 + i * 1.5 + r() * .3, X = x + Math.cos(a) * .5, Z = z + Math.sin(a) * .5, h = .38 + r() * .32, w = .2 + r() * .07, y = r() * 3;
      k.add(tube(5, 0), '#9b4a2c', at(X, LAND_Y + h / 2, Z, w, h, w, y), (r() - .5) * .06).add(tube(5, 0), '#ffd2b0', at(X, LAND_Y + h * .83, Z, w * .37, h * .37, w * .37, y));
    }
    for (let i = 0; i < 7; i++) { const a = r() * TAU, d = .35 + r() * .35; k.add(ball, '#f09a5f', at(x + Math.cos(a) * d, LAND_Y + .02, z + Math.sin(a) * d, .03 + r() * .025)); }
  },
  salt(k, x, z, r) {
    for (let i = 0; i < 10; i++) {
      const a = i / 10 * TAU + r() * .4, d = .46 + r() * .2, h = .16 + r() * .32, w = .055 + r() * .04, X = x + Math.cos(a) * d, Z = z + Math.sin(a) * d, lx = (r() - .5) * .5, lz = (r() - .5) * .5;
      k.add(tube(6, .8), i % 3 ? '#f7fbff' : '#b9d3ee', at(X, LAND_Y + h / 2, Z, w, h, w, r(), lx, lz)).add(tube(6, 0), '#ffffff', at(X + -lz * h * .9, LAND_Y + h * 1.12, Z + lx * h * .9, w * .8, .1, w * .8, r(), lx, lz));
    }
    k.add(tube(8, .7), '#ffffff', at(x, LAND_Y + .01, z, .36, .05, .3));
  },
};

// ---------- pieces ----------
function hearth(p) {
  const c = COLORS[p], k = new Kit(), l = new Kit();
  k.add(box, '#ffffff', at(0, .025, 0, .42, .05, .38)).add(box, '#fff4e2', at(0, .15, 0, .34, .22, .3)).add(tube(4, 0), c, at(0, .36, 0, .33, .24, .31, Math.PI / 4));
  k.add(box, '#ffffff', at(.1, .4, .04, .06, .16, .06));
  for (const s of [-1, 1]) { l.add(box, '#ffb83d', at(s * .08, .15, s * .151, .09, .11, .012)); l.add(box, '#ffb83d', at(s * .171, .16, 0, .012, .09, .09)); }
  return solid(k, l);
}
function hall(p) {
  const c = COLORS[p], k = new Kit(), l = new Kit();
  k.add(box, '#ffffff', at(0, .025, 0, .6, .05, .44)).add(box, '#fff4e2', at(-.11, .15, 0, .34, .24, .34)).add(tube(4, 0), c, at(-.11, .38, 0, .33, .25, .33, Math.PI / 4));
  k.add(box, '#fff4e2', at(.15, .28, 0, .24, .5, .26)).add(box, c, at(.15, .52, 0, .28, .05, .3)).add(tube(4, 0), c, at(.15, .7, 0, .25, .34, .26, Math.PI / 4));
  k.add(tube(4), '#ffffff', at(.15, .95, 0, .012, .22, .012)).add(box, c, at(.21, 1, 0, .12, .08, .012));
  for (const s of [-1, 1]) { l.add(box, '#ffb83d', at(-.11, .15, s * .172, .12, .14, .012)); for (const y of [.2, .4]) l.add(box, '#ffb83d', at(.15, y, s * .132, .08, .1, .012)); l.add(box, '#ffb83d', at(.271, .4, 0, .012, .1, .08)); }
  return solid(k, l);
}
function trail(p) {
  const k = new Kit(), l = new Kit();
  k.add(box, '#ffffff', at(0, .025, 0, .68, .05, .26)).add(box, COLORS[p], at(0, .05, 0, .64, .06, .18));
  for (const s of [-1, 1]) { k.add(box, '#4a2c22', at(s * .2, .13, s * .115, .02, .2, .02)).add(tube(4, 0), '#4a2c22', at(s * .2, .285, s * .115, .05, .04, .05, Math.PI / 4)); l.add(box, '#ffdf80', at(s * .2, .235, s * .115, .05, .065, .05)); }
  return solid(k, l);
}
function lighthouse(owner) {
  const on = owner !== undefined, c = on ? COLORS[owner] : '#8ba3ab', k = new Kit(), l = new Kit();
  k.add(tube(8), '#8d8577', at(0, .03, 0, .24, .1, .24)).add(tube(10, .72), '#ffffff', at(0, .36, 0, .15, .6, .15));
  for (const [y, w] of [[.2, .149], [.44, .13]]) k.add(tube(10, .92), c, at(0, y, 0, w, .1, w));
  k.add(tube(10), '#3c5059', at(0, .67, 0, .15, .03, .15)).add(tube(8, 0), on ? c : '#3c5059', at(0, .88, 0, .13, .13, .13));
  (on ? l : k).add(tube(8), on ? '#ffe27a' : '#526a73', at(0, .75, 0, .08, .14, .08));
  const g = solid(k, on ? l : null);
  if (on) {
    const beam = new T.Group(), cone = new T.ConeGeometry(.2, 1.7, 14, 1, true).translate(0, -.85, 0).rotateZ(Math.PI / 2);
    const m = new T.MeshBasicMaterial({ color: '#ffe79a', transparent: true, opacity: .2, depthWrite: false, side: T.DoubleSide });
    beam.add(new T.Mesh(cone, m), new T.Mesh(cone.clone().rotateY(Math.PI), m)); beam.position.y = .75; g.add(beam); g.userData.beam = beam;
  }
  return g;
}
const PIPS = { 1: [[0, 0]], 2: [[-1, 1], [1, -1]], 3: [[-1, 1], [0, 0], [1, -1]], 4: [[-1, 1], [1, 1], [-1, -1], [1, -1]], 5: [[-1, 1], [1, 1], [0, 0], [-1, -1], [1, -1]], 6: [[-1, 1.1], [1, 1.1], [-1, 0], [1, 0], [-1, -1.1], [1, -1.1]] };
function token(n) {
  const k = new Kit().add(box, '#ffffff', at(0, 0, 0, .42, .42, .07)).add(box, '#c9dade', at(0, 0, -.02, .46, .46, .05));
  for (const [x, y] of PIPS[n]) k.add(tube(10), '#17323c', at(x * .115, y * .115, .037, .045, .012, .045, 0, Math.PI / 2));
  return k.geometry();
}
const FACES = { 1: [0, 0, 1], 6: [0, 0, -1], 2: [1, 0, 0], 5: [-1, 0, 0], 3: [0, 1, 0], 4: [0, -1, 0] };
function dieShape() {
  const k = new Kit().add(box, '#ffffff', at(0, 0, 0, 1));
  for (const [n, f] of Object.entries(FACES)) {
    const q = new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 0, 1), new T.Vector3(...f));
    for (const [x, y] of PIPS[n]) k.add(tube(12), '#e5344e', at(x * .25, y * .25, .5, .095, .02, .095, 0, Math.PI / 2).premultiply(new T.Matrix4().makeRotationFromQuaternion(q)));
  }
  return k.geometry();
}

// ---------- the board ----------
export function createBoard(host, { onPick, onFail, dock }) {
  const renderer = new T.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
  const small = matchMedia('(pointer: coarse)').matches;
  let ratio = Math.min(devicePixelRatio, 2);
  renderer.setPixelRatio(ratio); renderer.shadowMap.enabled = true; renderer.shadowMap.type = T.PCFSoftShadowMap; renderer.shadowMap.autoUpdate = false;
  const canvas = renderer.domElement; canvas.setAttribute('aria-hidden', 'true');
  const keys = document.createElement('div'); keys.className = 'sr'; // the same spots, for keyboards and screen readers
  host.append(canvas, keys);

  const scene = new T.Scene(), camera = new T.PerspectiveCamera(34, 1, .1, 260); scene.add(camera);
  const HORIZON = '#f6b98a';
  scene.add(new T.HemisphereLight('#dfeeff', '#b08a70', 1.5));
  const sun = new T.DirectionalLight('#ffdcae', 1.75); sun.castShadow = true; sun.shadow.mapSize.setScalar(small ? 1024 : 2048); sun.shadow.bias = -.0006; sun.shadow.normalBias = .02; scene.add(sun, sun.target);

  scene.add(new T.Mesh(new T.SphereGeometry(200, 24, 12), new T.ShaderMaterial({
    side: T.BackSide, depthWrite: false, uniforms: { a: { value: new T.Color(HORIZON) }, b: { value: new T.Color('#df7f86') }, c: { value: new T.Color('#2a5a85') } },
    vertexShader: 'varying float h; void main(){ h = normalize(position).y; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: 'uniform vec3 a, b, c; varying float h; void main(){ gl_FragColor = vec4(mix(mix(a, b, smoothstep(0., .14, h)), c, smoothstep(.1, .5, h)), 1.);\n#include <colorspace_fragment>\n}',
  })));
  const sea = new T.ShaderMaterial({
    uniforms: { time: { value: 0 }, shore: { value: null }, mid: { value: new T.Vector2() }, span: { value: 1 }, deep: { value: new T.Color('#0f6473') }, shallow: { value: new T.Color('#45b3b3') }, far: { value: new T.Color(HORIZON) } },
    vertexShader: 'varying vec2 p; void main(){ p = position.xz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    // "shore" holds 1 on land fading to 0 out at sea, which gives shallows and a moving line of foam.
    fragmentShader: `uniform float time, span; uniform vec2 mid; uniform sampler2D shore; uniform vec3 deep, shallow, far; varying vec2 p;
      void main(){
        vec2 u = (p - mid) / span + .5; float inside = step(0., u.x) * step(u.x, 1.) * step(0., u.y) * step(u.y, 1.);
        float s = texture2D(shore, vec2(u.x, 1. - u.y)).r * inside;
        float w = sin(p.x * 2.1 + time * .8 + sin(p.y * 1.7 + time * .5) * 1.4) * sin(p.y * 2.6 - time * .6 + sin(p.x * 1.3) * 1.2);
        vec3 c = mix(deep, shallow, smoothstep(.02, .85, s) * .9) + w * .012;
        float near = 1. - smoothstep(9., 30., length(p - mid));
        c = mix(c, vec3(.85, .95, .9), smoothstep(.965, .998, w) * .22 * near);
        float edge = s + w * .035, roll = fract(time * .11 + s * 2.2);
        c = mix(c, vec3(1.), smoothstep(.885, .91, edge) * .7);
        c = mix(c, vec3(1.), smoothstep(.93, 1., roll) * smoothstep(.25, .75, s) * .28);
        c = mix(c, far, smoothstep(24., 110., length(p - mid)) * .92);
        gl_FragColor = vec4(c, 1.);\n#include <colorspace_fragment>\n}`,
  });
  const water = new T.Mesh(new T.CircleGeometry(190, 48).rotateX(-Math.PI / 2), sea); water.position.y = SEA_Y; scene.add(water);

  const picture = (draw, size = 128) => { const c = document.createElement('canvas'); c.width = c.height = size; const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; draw(c.getContext('2d'), size, t); return t; };
  const fromSvg = s => picture((x, n, t) => { const i = new Image(); i.onload = () => { x.drawImage(i, 0, 0, n, n); t.needsUpdate = true; wakeUp(); }; i.src = 'data:image/svg+xml,' + encodeURIComponent(s.replace('<svg', '<svg xmlns="http://www.w3.org/2000/svg"')); });
  const iconTex = {}, badgeTex = {};
  const glowTex = picture((x, n) => { const g = x.createRadialGradient(n / 2, n / 2, 0, n / 2, n / 2, n / 2); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(.25, 'rgba(255,214,120,.85)'); g.addColorStop(1, 'rgba(255,150,60,0)'); x.fillStyle = g; x.fillRect(0, 0, n, n); });
  const sprite = (map, size, more = {}) => { const s = new T.Sprite(new T.SpriteMaterial({ map, depthWrite: false, ...more })); s.scale.setScalar(size); return s; };

  const controls = new OrbitControls(camera, canvas);
  Object.assign(controls, { enableDamping: !still, dampingFactor: .09, maxPolarAngle: 1.28, minPolarAngle: .08, screenSpacePanning: false, rotateSpeed: .7 });
  let moved = false; controls.addEventListener('start', () => { moved = true; }); controls.addEventListener('change', () => wakeUp());

  let G = null, signature = '', land = null, pieces = new Map(), tokens = [], spots = [], marks = new T.Group(), hover = null, sel = null, lastEvent = null;
  let bounds = { x: 0, z: 0, w: 1, d: 1, r: 5 }, fog = null, fogAt = null, active = true, dead = false, dirty = true;
  const fx = new Set(), tokenShape = {}; scene.add(marks);
  const wakeUp = () => { dirty = true; };
  /** Runs step(0..1) over some seconds, then done. */
  const play = (secs, step, done = () => {}, wait = 0) => { if (still) { step(1); done(); wakeUp(); return; } step(0); fx.add({ from: performance.now() + wait * 1000, secs, step, done }); };
  const tint = (c, o) => new T.MeshBasicMaterial({ color: c, transparent: true, opacity: o, depthWrite: false, depthTest: false });

  const discard = o => { o.removeFromParent(); o.traverse(x => { if (x.isMesh && x.geometry !== box && !Object.values(tokenShape).includes(x.geometry) && !x.userData.shared) x.geometry.dispose(); if (x.material && x.material !== matte && x.material !== bright && x.material !== face) x.material.dispose(); }); };

  function raiseLand() {
    if (land) discard(land); for (const p of pieces.values()) discard(p.o); pieces.clear(); tokens = []; if (fog) discard(fog); fog = null; fogAt = null; fx.clear();
    const { tiles } = G.board, k = new Kit(), r = random(Math.round(tiles.reduce((n, t) => n * 31 + t.q * 7 + t.r * 13 + t.n, 7) % 1e9));
    for (const t of tiles) {
      k.add(tube(6, .9), '#e8c78c', at(t.x, -.2, t.y, 1.3, .4, 1.3)).add(tube(6, .965), GROUND[t.t], at(t.x, LAND_Y / 2, t.y, .925, LAND_Y, .925), (r() - .5) * .035);
      SCENE[t.t](k, t.x, t.y, r);
    }
    land = solid(k); scene.add(land);
    const xs = tiles.map(t => t.x), zs = tiles.map(t => t.y), x0 = Math.min(...xs) - 1, x1 = Math.max(...xs) + 1, z0 = Math.min(...zs) - 1.1, z1 = Math.max(...zs) + 1.1;
    bounds = { x: (x0 + x1) / 2, z: (z0 + z1) / 2, w: x1 - x0, d: z1 - z0, r: Math.hypot(x1 - x0, z1 - z0) / 2 };
    for (const t of tiles) {
      const m = new T.Mesh(tokenShape[t.n] ??= token(t.n), face); m.position.set(t.x, LAND_Y + .3, t.y); m.rotation.order = 'YXZ'; m.castShadow = true; land.add(m); tokens.push(m);
    }
    sea.uniforms.shore.value?.dispose(); const span = sea.uniforms.span.value = Math.max(bounds.w, bounds.d) + 7; sea.uniforms.mid.value.set(bounds.x, bounds.z);
    sea.uniforms.shore.value = picture((x, n) => {
      x.fillStyle = '#000'; x.fillRect(0, 0, n, n); x.globalCompositeOperation = 'lighten';
      for (const t of tiles) { const X = ((t.x - bounds.x) / span + .5) * n, Y = ((t.y - bounds.z) / span + .5) * n, R = 2.7 / span * n, g = x.createRadialGradient(X, Y, R * .4, X, Y, R); g.addColorStop(0, '#fff'); g.addColorStop(1, '#000'); x.fillStyle = g; x.beginPath(); x.arc(X, Y, R, 0, TAU); x.fill(); }
    }, 512);
    sea.uniforms.shore.value.colorSpace = T.NoColorSpace;
    const R = bounds.r + 1; sun.target.position.set(bounds.x, 0, bounds.z);
    Object.assign(sun.shadow.camera, { left: -R, right: R, top: R, bottom: -R, near: 1, far: 40 }); sun.shadow.camera.updateProjectionMatrix();
    moved = false; tall = dock.offsetHeight; fit();
  }
  /** Turns the island to suit the screen and steps back until all of it is in view. */
  function fit(smooth = false) {
    const w = host.clientWidth, h = host.clientHeight; if (!w || !h || !G) return;
    const side = bounds.w > bounds.d !== w > h, az = side ? Math.PI / 2 : 0, el = w > h ? .86 : 1.02;
    // Low evening sun over the viewer's left shoulder, so the sides you see are lit.
    sun.position.set(bounds.x + Math.sin(az - .95) * 11, 12, bounds.z + Math.cos(az - .95) * 11); renderer.shadowMap.needsUpdate = true;
    const [up, down] = margin(h), top = 1 - 2 * up / h, low = 1 - 2 * down / h, wasAt = camera.position.clone(), wasTo = controls.target.clone(), middle = new T.Vector3(bounds.x, 0, bounds.z);
    aimView();
    const dir = new T.Vector3(Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el)), v = new T.Vector3();
    const pts = G.board.verts.flatMap(p => [[p.x, 0, p.y], [p.x, .9, p.y]]);
    let d = 20;
    for (let turn = 0; turn < 4; turn++) { // find the distance, then slide the island to the middle of the gap, and repeat
      let lo = 3, hi = 90, y0, y1;
      const look = () => { camera.position.copy(middle).addScaledVector(dir, d); camera.lookAt(middle); camera.updateMatrixWorld(); y0 = 9; y1 = -9; let x = 0; for (const p of pts) { v.set(...p).project(camera); x = Math.max(x, Math.abs(v.x)); y0 = Math.min(y0, v.y); y1 = Math.max(y1, v.y); } return x; };
      for (let i = 0; i < 18; i++) { d = (lo + hi) / 2; if (look() < .95 && y1 - y0 < top + low) hi = d; else lo = d; }
      d = hi; look();
      const off = ((y0 + y1) - (top - low)) / 2 * d * Math.tan(camera.fov * Math.PI / 360) * h / (h - up - down) / Math.sin(el);
      middle.x -= Math.sin(az) * off; middle.z -= Math.cos(az) * off;
    }
    const goal = middle.clone().addScaledVector(dir, d), hi = d; home.copy(middle);
    const mine = ++sweep;
    if (smooth && !still) play(.7, k => { if (moved || mine !== sweep) return; const e = ease(k); controls.target.lerpVectors(wasTo, middle, e); camera.position.lerpVectors(wasAt, goal, e); });
    else { controls.target.copy(middle); camera.position.copy(goal); }
    controls.minDistance = 3.2; controls.maxDistance = hi * 1.6; controls.update(); wakeUp();
  }
  // The picture fills the screen; these are the parts covered by the player bar and the dock.
  let tall = 0, lastW = 0, sweep = 0; const home = new T.Vector3();
  const margin = h => [Math.min(138, h * .3), Math.min(tall + 28, h * .5)];
  function aimView() { const w = host.clientWidth, h = host.clientHeight, [a, b] = margin(h), full = h - a - b; camera.aspect = w / full; camera.setViewOffset(w, full, 0, -a, w, h); }
  function measure() { // the dock only ever pushes the view when it grows, so the island never bobs about
    const h = dock.offsetHeight; host.parentElement.style.setProperty('--dock', h + 'px');
    if (h > tall + 2) { tall = h; if (moved) { aimView(); wakeUp(); } else fit(true); }
  }
  const dockWatcher = new ResizeObserver(measure); dockWatcher.observe(dock);
  function resize() {
    const w = host.clientWidth, h = host.clientHeight; if (!w || !h) return;
    renderer.setSize(w, h, false);
    if (w !== lastW) { lastW = w; tall = dock.offsetHeight; } aimView(); if (!moved) fit(); wakeUp();
  }
  const watcher = new ResizeObserver(resize); watcher.observe(host);

  function puffs() {
    const g = new T.Group(), r = random(5), m = new T.MeshLambertMaterial({ color: '#8fa3b5', transparent: true, opacity: .86 });
    for (let i = 0; i < 13; i++) {
      const a = i / 13 * TAU * 2, d = i < 9 ? .56 : .3, p = new T.Mesh(ball, m); p.userData.shared = true;
      p.scale.set(.23 + r() * .12, .14 + r() * .07, .23 + r() * .12); p.position.set(Math.cos(a) * d, i < 9 ? .3 + r() * .1 : .62, Math.sin(a) * d); p.userData.a = r() * TAU; g.add(p);
    }
    return g;
  }
  function piece(key, look, make, place, isNew) {
    const old = pieces.get(key); if (old?.look === look) return;
    if (old) discard(old.o);
    const o = make(); place(o); scene.add(o); pieces.set(key, { o, look }); renderer.shadowMap.needsUpdate = true;
    const y = o.position.y;
    if (isNew) play(.8, k => { o.position.y = y + (1 - bounce(k)) * 1.5; o.scale.setScalar(.6 + .4 * ease(k)); renderer.shadowMap.needsUpdate = true; });
  }
  function update(game, o) {
    if (dead) return;
    G = game; const b = G.board, sig = b.tiles.map(t => `${t.q},${t.r},${t.t[0]}${t.n}`).join(';') + b.beacons;
    if (sig !== signature) { signature = sig; raiseLand(); lastEvent = null; }
    const fresh = lastEvent !== null && G.eventNo > lastEvent; lastEvent = G.eventNo;
    const want = new Set();
    for (const e in G.e) {
      const A = b.verts[b.edges[e].a], B = b.verts[b.edges[e].b]; want.add('e' + e);
      piece('e' + e, G.e[e], () => trail(G.e[e]), t => { t.position.set((A.x + B.x) / 2, 0, (A.y + B.y) / 2); t.rotation.y = Math.atan2(A.y - B.y, B.x - A.x); }, fresh && o.fresh.has('e' + e));
    }
    for (const v in G.v) {
      const { p, l } = G.v[v], P = b.verts[v]; want.add('v' + v);
      piece('v' + v, p + '/' + l, () => {
        const g = (l === 2 ? hall : hearth)(p), s = sprite(badgeTex[p] ??= fromSvg(badge(p, 128)), .3); s.position.y = l === 2 ? 1.48 : .8; g.add(s); return g;
      }, g => { g.position.set(P.x, 0, P.y); g.children[0].scale.setScalar(1.22); g.children[1].scale.setScalar(1.22); }, fresh && o.fresh.has('v' + v));
    }
    for (const v of b.beacons) { want.add('b' + v); piece('b' + v, String(G.lit[v]), () => lighthouse(G.lit[v]), g => g.position.set(b.verts[v].x, 0, b.verts[v].y), fresh && o.fresh.has('v' + v)); }
    for (const [k, p] of pieces) if (!want.has(k)) { discard(p.o); pieces.delete(k); renderer.shadowMap.needsUpdate = true; }

    if (!fog) { fog = puffs(); scene.add(fog); }
    if (fogAt !== G.fog) {
      const t = b.tiles[G.fog], from = fog.position.clone(), to = new T.Vector3(t.x, 0, t.y);
      if (fogAt === null || !fresh) fog.position.copy(to); else play(1.3, k => { const e = k * k * (3 - 2 * k); fog.position.lerpVectors(from, to, e); fog.position.y = Math.sin(e * Math.PI) * .9; });
      fogAt = G.fog;
    }
    if (fresh && o.woke) awaken(o.woke);
    setSpots(o.spots, o.sel); setTimeout(measure); renderer.shadowMap.needsUpdate = true; wakeUp();
  }
  function awaken(n) {
    G.board.tiles.forEach((t, i) => {
      if (t.n !== n || i === G.fog) return;
      const m = new T.Mesh(new T.CylinderGeometry(.95, .95, .5, 6, 1, true), new T.MeshBasicMaterial({ color: '#ffe68a', transparent: true, depthWrite: false, side: T.DoubleSide, blending: T.AdditiveBlending }));
      m.position.set(t.x, LAND_Y + .25, t.y); scene.add(m); const y = tokens[i].position.y;
      play(1.7, k => { m.material.opacity = .55 * (1 - k); m.scale.y = .3 + k * 1.6; tokens[i].position.y = y + Math.abs(Math.sin(k * Math.PI * 2)) * .28 * (1 - k); }, () => { tokens[i].position.y = y; discard(m); });
      for (const v of t.vs) for (let c = 0; c < (G.v[v]?.l ?? 0); c++) {
        const s = sprite(iconTex[t.t] ??= fromSvg(icon(t.t, 128)), .01, { depthTest: false }), V = G.board.verts[v]; scene.add(s); s.renderOrder = 8;
        play(1.3, k => { const e = ease(k); s.position.set(t.x + (V.x - t.x) * e, .5 + Math.sin(k * Math.PI) * 1.1 + c * .12, t.y + (V.y - t.y) * e); s.scale.setScalar(.42 * Math.min(1, k * 6) * (k > .85 ? (1 - k) / .15 : 1) + .001); }, () => discard(s), .25 + c * .16);
      }
    });
  }

  // ---------- picking ----------
  const ring = new T.RingGeometry(.13, .2, 28).rotateX(-Math.PI / 2), wide = new T.RingGeometry(.33, .41, 32).rotateX(-Math.PI / 2), hex = new T.RingGeometry(.76, .92, 6, 1, Math.PI / 6).rotateX(-Math.PI / 2), bar = new T.BoxGeometry(.6, .02, .13);
  function setSpots(list, chosen) {
    sel = chosen; hover = null; for (const m of [...marks.children]) { m.removeFromParent(); m.material.dispose(); }
    spots = list.map(s => {
      const b = G.board, big = s.kind === 'hall'; let x, z, reach, m;
      if (s.kind === 'e') {
        const A = b.verts[b.edges[s.id].a], B = b.verts[b.edges[s.id].b]; x = (A.x + B.x) / 2; z = (A.y + B.y) / 2; reach = .5;
        m = new T.Mesh(bar, tint('#ffffff', .75)); m.rotation.y = Math.atan2(A.y - B.y, B.x - A.x);
      } else if (s.kind === 't') { ({ x, y: z } = b.tiles[s.id]); reach = .95; m = new T.Mesh(hex, tint('#ffffff', .6)); }
      else { ({ x, y: z } = b.verts[s.id]); reach = .52; m = new T.Mesh(big ? wide : ring, tint('#ffffff', .9)); }
      m.position.set(x, LAND_Y + .06, z); m.renderOrder = 5; marks.add(m); return { ...s, x, z, reach, m };
    });
    keys.replaceChildren(...spots.map(s => {
      const k = document.createElement('button'); k.type = 'button'; k.textContent = s.label;
      k.onfocus = () => { hover = s; wakeUp(); }; k.onblur = () => { hover = null; wakeUp(); }; k.onclick = () => onPick(s.id); return k;
    }));
  }
  const ray = new T.Raycaster(), floor = new T.Plane(new T.Vector3(0, 1, 0), -LAND_Y), hit = new T.Vector3();
  function under(e) {
    const r = canvas.getBoundingClientRect(); ray.setFromCamera(new T.Vector2((e.clientX - r.left) / r.width * 2 - 1, 1 - (e.clientY - r.top) / r.height * 2), camera);
    if (!ray.ray.intersectPlane(floor, hit)) return null;
    let best = null, near = Infinity; for (const s of spots) { const d = Math.hypot(s.x - hit.x, s.z - hit.z); if (d < s.reach && d < near) { near = d; best = s; } }
    return best;
  }
  let down = null; const fingers = new Set();
  canvas.addEventListener('pointerdown', e => { fingers.add(e.pointerId); down = fingers.size === 1 && e.button === 0 ? [e.clientX, e.clientY] : null; });
  canvas.addEventListener('pointermove', e => {
    if (down && Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 9) down = null;
    if (e.pointerType === 'touch' || e.buttons) return;
    const s = under(e); if (s !== hover) { hover = s; wakeUp(); } canvas.style.cursor = s ? 'pointer' : 'grab';
  });
  canvas.addEventListener('pointerleave', () => { if (hover) { hover = null; wakeUp(); } });
  for (const t of ['pointerup', 'pointercancel']) addEventListener(t, e => {
    if (!fingers.delete(e.pointerId)) return;
    const s = t === 'pointerup' && down && under(e); down = null; if (s) onPick(s.id);
  });

  // ---------- moments ----------
  const dieGeo = dieShape(), dice = [0, 1].map(() => { const d = new T.Mesh(dieGeo, matte); d.visible = false; camera.add(d); return d; });
  function roll(values) {
    if (dead || !active) return;
    values.forEach((n, i) => {
      const d = dice[i], s = i ? 1 : -1, end = new T.Quaternion().setFromEuler(new T.Euler(.32, -.3 * s, .08 * s)).multiply(new T.Quaternion().setFromUnitVectors(new T.Vector3(...FACES[n]), new T.Vector3(0, 0, 1)));
      const axis = new T.Vector3(Math.random() - .5, Math.random() + .3, Math.random() - .5).normalize(), q = new T.Quaternion();
      d.visible = true; d.userData.no = (d.userData.no || 0) + 1; const no = d.userData.no;
      play(2.3, k => {
        if (d.userData.no !== no) return;
        const a = Math.min(1, k / .42), e = ease(a); d.quaternion.copy(end).premultiply(q.setFromAxisAngle(axis, (1 - e) * 15));
        d.position.set(s * (.25 + (1 - e) * 1.1), .12 + bounce(a) * -.1 + (1 - bounce(a)) * 1.3, -5); d.scale.setScalar(.3 * (k > .88 ? Math.max(.001, (1 - k) / .12) : 1));
      }, () => { if (d.userData.no === no) d.visible = false; });
    });
  }
  /** Sky lanterns: a few for a reunion, many for a win. */
  function celebrate(count) {
    if (dead || still || !G) return;
    for (let i = 0; i < count; i++) {
      const t = G.board.tiles[Math.floor(Math.random() * G.board.tiles.length)], s = sprite(glowTex, .5), x = t.x + Math.random() - .5, z = t.y + Math.random() - .5, sway = Math.random() * TAU, up = 4 + Math.random() * 5;
      s.visible = false; scene.add(s);
      play(5 + Math.random() * 3, k => { s.visible = k > 0; s.position.set(x + Math.sin(sway + k * 5) * .4, .3 + k * up, z + Math.cos(sway + k * 4) * .4); s.material.opacity = Math.min(1, k * 8) * (1 - k); }, () => discard(s), Math.random() * (count > 40 ? 5 : 1.5));
    }
  }

  // ---------- the clockwork ----------
  let before = performance.now(), drawn = 0, clock = 0, slow = 0, counted = 0;
  const sunny = new T.Color('#ffd65c'), coral = new T.Color('#ff5f52'), white = new T.Color('#ffffff');
  function frame(now) {
    if (dead) return; requestAnimationFrame(frame);
    if (!active || document.hidden || !G) { before = now; return; }
    if (!still || fx.size) { if (!fx.size && !dirty && now - drawn < 32) return; } else if (!dirty) return; // calm seas only need 30 pictures a second
    const gap = (now - before) / 1000, dt = Math.min(.5, gap); before = now; drawn = now; dirty = false; clock += dt;
    if (gap < .5 && fx.size) { slow += gap; if (++counted === 50) { if (slow / 50 > .042) easeOff(); slow = counted = 0; } }
    controls.target.set(Math.max(home.x - bounds.w / 2, Math.min(home.x + bounds.w / 2, controls.target.x)), 0, Math.max(home.z - bounds.d / 2, Math.min(home.z + bounds.d / 2, controls.target.z)));
    controls.update();
    for (const f of [...fx]) { // by the real clock, so nothing piles up while the tab is in the background
      const t = (now - f.from) / 1000; if (t < 0) continue; const k = Math.min(1, t / f.secs); f.step(k); if (k === 1) { fx.delete(f); f.done(); } }
    if (!still) sea.uniforms.time.value = clock;
    const yaw = controls.getAzimuthalAngle(), lean = -(Math.PI / 2 - controls.getPolarAngle()) * .8; for (const t of tokens) t.rotation.set(lean, yaw, 0);
    if (!still) { for (const p of pieces.values()) if (p.o.userData.beam) p.o.userData.beam.rotation.y = clock * .7; if (fog) for (const p of fog.children) p.position.y += Math.sin(clock * 1.1 + p.userData.a) * .0006; }
    const beat = still ? .5 : (Math.sin(clock * 4) + 1) / 2;
    for (const s of spots) { const hot = s === hover || s.id === sel; s.m.material.color.copy(hot ? sunny : s.kind === 'v' || s.kind === 'hall' ? coral : white); s.m.material.opacity = hot ? 1 : .45 + beat * .45; const z = hot ? 1.3 : .92 + beat * .14; s.m.scale.set(s.kind === 'e' || s.kind === 't' ? 1 : z, 1, s.kind === 't' ? 1 : z); }
    renderer.render(scene, camera);
  }
  function easeOff() { // slower devices: first fewer pixels, then no shadows
    if (ratio > 1) { ratio = 1; renderer.setPixelRatio(1); resize(); } else if (sun.castShadow) sun.castShadow = false;
  }
  canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); destroy(); onFail(); });
  function destroy() { dead = true; watcher.disconnect(); dockWatcher.disconnect(); controls.dispose(); renderer.dispose(); canvas.remove(); keys.remove(); }
  requestAnimationFrame(frame); resize();

  return {
    update, roll, celebrate, destroy,
    setActive(on) { if (on && !active) { before = performance.now(); wakeUp(); } active = on; },
    zoom(f) { if (f < .1) { moved = false; fit(true); return; } const v = camera.position.clone().sub(controls.target); v.setLength(Math.max(controls.minDistance, Math.min(controls.maxDistance, v.length() / f))); camera.position.copy(controls.target).add(v); moved = true; wakeUp(); },
    info: () => ({ calls: renderer.info.render.calls, triangles: renderer.info.render.triangles, ratio, shadows: sun.castShadow, pieces: pieces.size, geometries: renderer.info.memory.geometries }),
    screen(id) { const s = spots.find(x => x.id === id); if (!s) return null; const v = new T.Vector3(s.x, LAND_Y, s.z).project(camera), r = canvas.getBoundingClientRect(); return [r.left + (v.x + 1) / 2 * r.width, r.top + (1 - v.y) / 2 * r.height]; },
  };
}
