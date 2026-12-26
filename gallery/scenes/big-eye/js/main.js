import * as THREE from 'three';
import { W, H, F, HORIZON, EYE, P } from './common.js';
import { creature } from './creature.js';
import { world } from './world.js';
import { finisher } from './finish.js';
import { air } from './air.js';
import { U, bakeTextures } from './detail.js';

const $ = id => document.getElementById(id), canvas = $('view');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio, 1));
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap;

const scene = new THREE.Scene();
scene.background = new THREE.Color('#2a1026');
const fog = new THREE.Fog('#2a1228', 24, 70);
scene.fog = fog;
scene.add(new THREE.HemisphereLight('#a890d0', '#1c0612', .3));
const sun = new THREE.DirectionalLight('#ffdcc4', 3.4);
sun.position.set(-9, 26, 8); sun.target.position.set(0, 0, -16);
sun.castShadow = true; sun.shadow.mapSize.set(1024, 1024); sun.shadow.bias = -.0005; sun.shadow.normalBias = .04;
Object.assign(sun.shadow.camera, { left: -24, right: 24, top: 24, bottom: -24, near: 1, far: 70 });
scene.add(sun, sun.target);
const beast = creature();
scene.add(world(), beast.root);

const camera = new THREE.PerspectiveCamera(60, 1, .1, 400);
camera.rotation.order = 'YXZ';
// where you are held inside the cave: well above the beds, facing the creature
const SPOT = new THREE.Vector3(0, 8, 0);
let inside = true, moving = !matchMedia('(prefers-reduced-motion: reduce)').matches;
let yaw = 0, pitch = 0;
const pos = SPOT.clone();

function frame() {
  const w = canvas.clientWidth, h = canvas.clientHeight;
  renderer.setSize(w, h, false);
  const size = renderer.getDrawingBufferSize(new THREE.Vector2());
  finish.size(size.x, size.y); tall.value = size.y;
  camera.aspect = w / h;
  if (inside) { camera.clearViewOffset(); camera.fov = 70; }
  else {
    // same viewpoint as the painting: level camera with the horizon low in the frame
    // framed a little wider than the canvas, so the finished wing tips are not cut off
    const full = HORIZON * 2, [u0, u1, v0, v1] = [-270, 1645, -240, H];
    const vh = Math.max(v1 - v0, (u1 - u0) * h / w), vw = vh * w / h, x = (u0 + u1 - vw) / 2, y = (v0 + v1 - vh) / 2, k = h / vh;
    Object.assign($('art').style, { left: -x * k + 'px', top: -y * k + 'px', width: W * k + 'px', height: H * k + 'px' });
    camera.fov = THREE.MathUtils.radToDeg(2 * Math.atan(HORIZON / F));
    camera.aspect = W / full;
    camera.setViewOffset(W, full, x, y, vw, vh);
  }
  camera.updateProjectionMatrix();
}
// the noise textures, the glass bulb the caustics come from, and a small painted sky for soft light and reflections
bakeTextures();
U.uBulb.value.copy(P(655, 1012, 18.6));
U.uAim.value.copy(P(345, 1600, 12)).sub(U.uBulb.value).normalize();
{
  const sky = new THREE.Scene();
  const ball = new THREE.Mesh(new THREE.SphereGeometry(10, 48, 32), new THREE.ShaderMaterial({ side: THREE.BackSide,
    vertexShader: 'varying vec3 d; void main(){ d = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: `varying vec3 d; void main(){ vec3 c = mix(vec3(.05, .012, .045), vec3(.2, .05, .16), smoothstep(-.6, .1, d.y));
      c += vec3(.5, .75, 1.) * pow(max(dot(d, normalize(vec3(.1, .75, -.65))), 0.), 14.) * 2.2;   // the moon
      c += vec3(1., .35, .6) * pow(max(dot(d, normalize(vec3(0., .2, -1.))), 0.), 5.) * .8;       // pink haze behind the creature
      c += vec3(1., .85, .7) * pow(max(dot(d, normalize(vec3(-.5, .65, .6))), 0.), 60.) * 3.;     // a small warm window of light
      gl_FragColor = vec4(c, 1.); }` }));
  sky.add(ball);
  scene.environment = new THREE.PMREMGenerator(renderer).fromScene(sky).texture;
  scene.environmentIntensity = .65;
}
const clock = U.uTime, tall = air(scene, clock), finish = finisher(renderer, scene, camera, sun);
new ResizeObserver(frame).observe(canvas);

function setInside(on) {
  inside = on;
  if (on) { $('mix').value = 0; $('art').style.opacity = 0; }
  pos.copy(on ? SPOT : new THREE.Vector3(0, EYE, 0)); yaw = pitch = 0;
  $('spot').setAttribute('aria-pressed', on); $('home').setAttribute('aria-pressed', !on);
  frame();
}
$('spot').onclick = () => setInside(true);
$('home').onclick = () => setInside(false);
$('play').textContent = moving ? 'Pause motion' : 'Play motion';
$('play').onclick = () => { moving = !moving; $('play').textContent = moving ? 'Pause motion' : 'Play motion'; };
$('mix').oninput = e => { if (inside) setInside(false); $('mix').value = e.target.value; $('art').style.opacity = e.target.value / 100; };

let drag = null;
canvas.onpointerdown = e => { if (!inside) setInside(true); drag = [e.clientX, e.clientY]; canvas.setPointerCapture(e.pointerId); canvas.focus(); };
canvas.onpointermove = e => {
  if (!drag) return;
  yaw += (e.clientX - drag[0]) * .004; pitch = THREE.MathUtils.clamp(pitch + (e.clientY - drag[1]) * .004, -1.45, 1.45);
  drag = [e.clientX, e.clientY];
};
canvas.onpointerup = canvas.onpointercancel = () => drag = null;
let time = 0, last = performance.now();
export function tick(now = performance.now()) {
  const dt = THREE.MathUtils.clamp((now - last) / 1000, 0, .05); last = now;
  if (moving) time += dt;
  renderer.shadowMap.autoUpdate = false; renderer.shadowMap.needsUpdate = (tick.n = (tick.n || 0) + 1) % 2 === 1;
  clock.value = time;
  camera.position.copy(pos); camera.rotation.set(pitch, yaw, 0);
  const noticed = beast.update(time, moving ? dt : 0, pos, inside);
  finish.draw();
  return noticed;
}
renderer.setAnimationLoop(tick);
window.scene3d = { tick, pos, look: (y, p) => { yaw = y; pitch = p; }, setInside, info: renderer.info };
