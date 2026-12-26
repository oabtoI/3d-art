import * as THREE from 'three';
import { W, H, F, HORIZON, EYE, planes, setLine, uTime, sunDir } from './common.js';
import { HEART } from './bulb.js';
import { makePost } from './post.js';
import { makeMirror } from './mirror.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { swirlWorld, gardenWorld, heightAt } from './worlds.js';

const $ = id => document.getElementById(id), canvas = $('view');
const renderer = new THREE.WebGLRenderer({ canvas, preserveDrawingBuffer: true });
let ratio = Math.min(devicePixelRatio, 1.5);
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap;
renderer.shadowMap.autoUpdate = false;          // the casters stand still, so shadows are redrawn only when the line moves
renderer.localClippingEnabled = true;

let line = 1001;
setLine(line);
const scene = new THREE.Scene();
scene.environment = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), .04).texture;
scene.environmentIntensity = .3;
scene.fog = new THREE.Fog('#8fb0aa', 28, 95);
scene.add(new THREE.HemisphereLight('#a8c8ff', '#3a281e', .8));
const sun = new THREE.DirectionalLight('#ffd488', 2.7);
sun.target.position.set(0, 0, -13); sun.position.copy(sunDir.value).multiplyScalar(30).add(sun.target.position);   // low sun from behind, to the right
sun.castShadow = true; sun.shadow.mapSize.set(4096, 4096); sun.shadow.radius = 5; sun.shadow.bias = -.0005; sun.shadow.normalBias = .05;
Object.assign(sun.shadow.camera, { left: -22, right: 22, top: 22, bottom: -22, near: 1, far: 70 });
const fill = new THREE.DirectionalLight('#ffd9c0', .55); fill.position.set(-8, 9, 12);
const rimLight = new THREE.DirectionalLight('#4a7cff', .9); rimLight.position.set(-12, 6, -20);
const lampLight = new THREE.PointLight('#ffa52a', 14, 14, 1.6); lampLight.position.copy(HEART);
const worlds = [swirlWorld(), gardenWorld()];
scene.add(fill, sun, sun.target, rimLight, lampLight, ...worlds);

const post = makePost(renderer, sun);
let mirror;
const camera = new THREE.PerspectiveCamera(60, 1, .1, 500);
camera.rotation.order = 'YXZ';

// where the cut meets the ground, so it can be seen and grabbed while walking
// along the cut: a white edge on the ground, and a face of earth where the garden's hills are sliced through
const strip = color => {
  const g = new THREE.BufferGeometry(), n = 481, idx = [];
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 6), 3));
  for (let i = 0; i < n - 1; i++) idx.push(i * 2, i * 2 + 2, i * 2 + 1, i * 2 + 1, i * 2 + 2, i * 2 + 3);
  g.setIndex(idx);
  const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide }));
  m.frustumCulled = false; scene.add(m);
  return m;
};
const groundSeam = strip('#ffffff'), cliff = strip('#2e2014');
const seamPoint = t => {
  const x = (line - W / 2) / F * t;
  return new THREE.Vector3(x, heightAt(x, -t) + .04, -t);
};
// "try moving me!" lettered on the floor like a road marking, on the open swirl side, ending at the line
const words = (() => {
  const c = document.createElement('canvas'); c.width = 1024; c.height = 180;
  const x = c.getContext('2d');
  x.font = '165px "Times New Roman", Times, serif'; x.fillStyle = '#fff'; x.textBaseline = 'middle'; x.textAlign = 'center';
  x.fillText('try moving me!', 512, 90, 1010);
  const map = new THREE.CanvasTexture(c); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 16;
  const geo = new THREE.PlaneGeometry(2.4, .77).translate(-1.35, 0, 0).rotateX(-Math.PI / 2);
  const mesh = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ map, color: new THREE.Color(1.5, 1.5, 1.5), transparent: true, depthWrite: false, fog: false }));
  mesh.renderOrder = 4; mesh.userData.noMirror = true; scene.add(mesh);
  return mesh;
})();
function moveLine(u) {
  line = THREE.MathUtils.clamp(u, 0, W);
  setLine(line);
  renderer.shadowMap.needsUpdate = true;
  const edge = groundSeam.geometry.attributes.position, face = cliff.geometry.attributes.position;
  const across = new THREE.Vector3(1, 0, (line - W / 2) / F).normalize().multiplyScalar(.035);
  for (let i = 0; i <= 480; i++) {
    const p = seamPoint(-90 + i * .375);
    edge.setXYZ(i * 2, p.x - across.x, p.y, p.z - across.z); edge.setXYZ(i * 2 + 1, p.x + across.x, p.y, p.z + across.z);
    face.setXYZ(i * 2, p.x, 0, p.z); face.setXYZ(i * 2 + 1, p.x, p.y - .04, p.z);
  }
  edge.needsUpdate = face.needsUpdate = true;
  words.position.copy(seamPoint(9.8)).y += .05;
  $('line').value = line;
  placeSeam();
}

let walking = false, flying = false, yaw = 0, pitch = 0;
const pos = new THREE.Vector3(0, EYE, 0), keys = new Set();
let fit = { x: 0, k: 1 };           // painting pixel -> screen pixel in the painting view

function placeSeam() {
  $('seam').hidden = walking;
  groundSeam.visible = walking;
  $('seam').style.left = (line - fit.x) * fit.k + 'px';
}
function frame() {
  const w = canvas.clientWidth, h = canvas.clientHeight;
  renderer.setPixelRatio(ratio); renderer.setSize(w, h, false);
  post.size(w, h, ratio); mirror?.size(Math.round(w * ratio), Math.round(h * ratio));
  camera.aspect = w / h;
  if (walking) { camera.clearViewOffset(); camera.fov = 70; }
  else {
    // the painting's viewpoint: a level camera with the horizon where the painting has it
    const full = HORIZON * 2;
    const vh = Math.max(H, W * h / w), vw = vh * w / h, x = (W - vw) / 2, y = (H - vh) / 2, k = h / vh;
    fit = { x, k };
    Object.assign($('art').style, { left: -x * k + 'px', top: -y * k + 'px', width: W * k + 'px', height: H * k + 'px' });
    camera.fov = THREE.MathUtils.radToDeg(2 * Math.atan(HORIZON / F));
    camera.aspect = W / full;
    camera.setViewOffset(W, full, x, y, vw, vh);
  }
  camera.updateProjectionMatrix();
  placeSeam();
}
new ResizeObserver(frame).observe(canvas);

function setWalking(on) {
  walking = on;
  if (on) { $('mix').value = 0; $('art').style.opacity = 0; pos.set(0, EYE, -3); yaw = 0; pitch = .05; canvas.focus(); }
  else { pos.set(0, EYE, 0); yaw = pitch = 0; setFlying(false); }
  $('walk').textContent = on ? 'Step out' : 'Walk in';
  frame();
}
function setFlying(on) { flying = on; $('fly').setAttribute('aria-pressed', on); if (on && !walking) setWalking(true); }
$('walk').onclick = () => setWalking(!walking);
$('fly').onclick = () => { setFlying(!flying); canvas.focus(); };
$('home').onclick = () => setWalking(false);
$('line').oninput = e => moveLine(+e.target.value);
$('mix').oninput = e => { const v = e.target.value; if (walking) setWalking(false); $('mix').value = v; $('art').style.opacity = v / 100; };

const ray = new THREE.Raycaster(), ground = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), hit = new THREE.Vector3();
const local = e => { const r = canvas.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
function overSeam(e) {
  const [x, y] = local(e);
  ray.setFromCamera(new THREE.Vector2(x / canvas.clientWidth * 2 - 1, 1 - y / canvas.clientHeight * 2), camera);
  if (ray.intersectObject(words).length) return true;          // the words are a handle too
  if (!walking) return Math.abs(x - (line - fit.x) * fit.k) < 22;
  for (let t = -45; t < 45; t += .4) {
    const q = seamPoint(t).project(camera);
    if (q.z < 1 && Math.hypot((q.x + 1) / 2 * canvas.clientWidth - x, (1 - q.y) / 2 * canvas.clientHeight - y) < 18) return true;
  }
  return false;
}
function dragLine(e) {
  const [x, y] = local(e);
  if (!walking) return moveLine(x / fit.k + fit.x);
  ray.setFromCamera(new THREE.Vector2(x / canvas.clientWidth * 2 - 1, 1 - y / canvas.clientHeight * 2), camera);
  if (ray.ray.intersectPlane(ground, hit) && Math.abs(hit.z) > 1.5) moveLine(W / 2 + F * hit.x / -hit.z);
}

let drag = null;
canvas.onpointerdown = e => {
  canvas.setPointerCapture(e.pointerId); canvas.focus();
  drag = { line: overSeam(e), x: e.clientX, y: e.clientY };
};
canvas.onpointermove = e => {
  if (!drag) { canvas.style.cursor = overSeam(e) ? 'ew-resize' : ''; return; }
  if (drag.line) return dragLine(e);
  const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
  if (!walking) { if (Math.hypot(dx, dy) < 5) return; setWalking(true); }
  yaw += dx * .004; pitch = THREE.MathUtils.clamp(pitch + dy * .004, -1.45, 1.45);
  drag.x = e.clientX; drag.y = e.clientY;
};
canvas.onpointerup = canvas.onpointercancel = () => drag = null;
const MOVES = ['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space', 'KeyC', 'ShiftLeft', 'ShiftRight'];
addEventListener('keydown', e => {
  if (e.metaKey || e.ctrlKey || e.altKey || e.target.tagName === 'INPUT' || (e.code === 'Space' && e.target.tagName === 'BUTTON')) return;
  if (e.code === 'KeyF') { setFlying(!flying); return; }
  if (!MOVES.includes(e.code)) return;
  e.preventDefault();
  if (!walking && !e.code.startsWith('Shift')) setWalking(true);
  keys.add(e.code);
});
addEventListener('keyup', e => keys.delete(e.code));
addEventListener('blur', () => keys.clear());

const has = (...k) => k.some(c => keys.has(c));
function move(dt) {
  if (!walking) return;
  const speed = (has('ShiftLeft', 'ShiftRight') ? 11 : 5) * dt;
  const f = has('KeyW', 'ArrowUp') - has('KeyS', 'ArrowDown'), r = has('KeyD', 'ArrowRight') - has('KeyA', 'ArrowLeft');
  const tilt = flying ? pitch : 0, len = Math.hypot(f, r) || 1;
  pos.x += (-Math.sin(yaw) * Math.cos(tilt) * f + Math.cos(yaw) * r) / len * speed;
  pos.z += (-Math.cos(yaw) * Math.cos(tilt) * f - Math.sin(yaw) * r) / len * speed;
  const d = Math.hypot(pos.x, pos.z + 14);
  if (d > 50) { pos.x *= 50 / d; pos.z = (pos.z + 14) * 50 / d - 14; }
  const floor = pos.x + (line - W / 2) / F * pos.z > 0 ? heightAt(pos.x, pos.z) : 0;
  if (flying) pos.y = THREE.MathUtils.clamp(pos.y + Math.sin(tilt) * f / len * speed + (has('Space') - has('KeyC')) * speed, floor + .5, 30);
  else pos.y += (floor + EYE - pos.y) * Math.min(1, dt * 9);
}

let last = performance.now(), time = 0, slow = 0, frames = 0;
let moving = !matchMedia('(prefers-reduced-motion: reduce)').matches;
$('play').textContent = moving ? 'Pause motion' : 'Play motion';
$('play').onclick = () => { moving = !moving; $('play').textContent = moving ? 'Pause motion' : 'Play motion'; };
function tick(now = performance.now()) {
  const raw = (now - last) / 1000, dt = THREE.MathUtils.clamp(raw, 0, .05); last = now;
  // if it keeps running slowly, draw a little less sharply
  if (raw < .25 && ratio > 1) { slow += raw; if (++frames === 90) { if (slow / frames > .024) { ratio = 1; frame(); } slow = frames = 0; } }
  if (moving) time += dt;
  uTime.value = time;
  const glow = 1 + .07 * Math.sin(time * 2.1) + .04 * Math.sin(time * 17) * Math.max(0, Math.sin(time * .9));
  lampLight.intensity = 14 * glow;
  for (const w of worlds) w.userData.update(time, glow);
  move(dt);
  camera.position.copy(pos); camera.rotation.set(pitch, yaw, 0);
  camera.updateMatrixWorld();
  mirror.render(camera);
  post.render(scene, camera, (line - W / 2) / F);
}
for (const o of [groundSeam, cliff]) o.userData.noMirror = true;
mirror = makeMirror(renderer, scene);
frame();
moveLine(line);
// open a step to one side and above, so the depth of the model shows at once
setWalking(true); pos.set(-4.5, 3.9, -3.2); yaw = -.45; pitch = -.2;
renderer.setAnimationLoop(tick);
window.scene3d = { tick, pos, moveLine, setWalking, look: (y, p) => { yaw = y; pitch = p; }, info: renderer.info, step: s => { time += s; } };
