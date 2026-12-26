import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { scene3d, FOV, W, H } from './shapes.js';
import { buildMonitors } from './monitors3d.js';
import { buildCave, wallGroup } from './cave.js';
import { pose } from './motion.js';
import { lightScene } from './light.js';
import { loadSaved } from './saved.js';

const $ = id => document.getElementById(id), stage = $('stage');
const renderer = new THREE.WebGLRenderer({ canvas: $('view') });
renderer.shadowMap.enabled = true; renderer.shadowMap.autoUpdate = false; /* shadows refresh every other frame */ renderer.toneMapping = THREE.NoToneMapping;
const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(FOV, W / H, .05, 60);
await loadSaved(new URL('../shapes.bin', import.meta.url)); // ready-made shapes, when there are any
const made = buildMonitors(); buildCave(made); scene.add(scene3d);
const light = lightScene(renderer, scene, camera, made);

const orbit = new OrbitControls(camera, renderer.domElement);
Object.assign(orbit, { enableDamping: true, dampingFactor: .08, rotateSpeed: .5, enablePan: false, minDistance: 2.2, maxDistance: 9, minAzimuthAngle: -1.1, maxAzimuthAngle: 1.1, minPolarAngle: .7, maxPolarAngle: 1.8 });
// Stepping through the hole: the camera glides in among the televisions, and out again
const outside = { near: 2.2, far: 9, turn: 1.1, low: .7, high: 1.8 }, within = { near: 1.5, far: 3.2, turn: .55, low: 1.15, high: 1.8 }, limits = l => Object.assign(orbit, { minDistance: l.near, maxDistance: l.far, minAzimuthAngle: -l.turn, maxAzimuthAngle: l.turn, minPolarAngle: l.low, maxPolarAngle: l.high });
let inside = false, wide = 0, glide = null, drift = 0; const sway = new THREE.Vector3(), mouse = new THREE.Vector2(), eased = new THREE.Vector2(), side = new THREE.Vector3();
function leave() { glide = null; inside = false; wide = 0; $('step').textContent = 'Step inside'; limits(outside); orbit.enabled = true; sway.set(0, 0, 0); resize(false); }
function step(into) { overlay(0); camera.position.sub(sway); sway.set(0, 0, 0); inside = into; $('step').textContent = into ? 'Step out' : 'Step inside'; orbit.enabled = false;
  const to = into ? [new THREE.Vector3(-.1, -.3, -3.95), new THREE.Vector3(.22, -.55, -6.8)] : [new THREE.Vector3(), new THREE.Vector3(0, 0, -6)]; glide = { t: 0, from: [camera.position.clone(), orbit.target.clone(), wide], to: [...to, into ? 1 : 0] };
  if (still.matches) glide.t = 1; }
function move(dt) { // everything the camera does by itself; taken off again before the drag controls run, so the two never fight
  camera.position.sub(sway); sway.set(0, 0, 0);
  if (glide) { glide.t = Math.min(1, glide.t + dt / 3.2); const k = glide.t * glide.t * glide.t * (glide.t * (glide.t * 6 - 15) + 10); camera.position.lerpVectors(glide.from[0], glide.to[0], k); orbit.target.lerpVectors(glide.from[1], glide.to[1], k); wide = glide.from[2] + (glide.to[2] - glide.from[2]) * k; resize(false); camera.lookAt(orbit.target); dirty = true; if (glide.t === 1) { limits(inside ? within : outside); orbit.enabled = true; glide = null; } }
  else orbit.update();
  const want = playing && !still.matches && +$('mix').value === 0 ? 1 : 0; drift += (want - drift) * Math.min(1, dt * 1.5); eased.lerp(mouse, Math.min(1, dt * 2.5));
  if (drift > .002) { const far = inside ? .5 : 1; side.setFromMatrixColumn(camera.matrix, 0); sway.copy(side).multiplyScalar((eased.x * .2 + .05 * Math.sin(clock * .21)) * far).add(new THREE.Vector3(0, (eased.y * .13 + .035 * Math.sin(clock * .29 + 1)) * far, .06 * Math.sin(clock * .17) * far)).multiplyScalar(drift); camera.position.add(sway); camera.lookAt(orbit.target); dirty = true; } }
const still = matchMedia('(prefers-reduced-motion: reduce)');
stage.addEventListener('pointermove', e => { if (e.pointerType === 'mouse') { const b = stage.getBoundingClientRect(); mouse.set((e.clientX - b.left) / b.width * 2 - 1, 1 - (e.clientY - b.top) / b.height * 2); } }); stage.addEventListener('pointerleave', () => mouse.set(0, 0));
let dirty = true; orbit.addEventListener('change', () => { dirty = true; });
function look(x = 0, y = 0, z = 0) { leave(); camera.position.set(x, y, z); orbit.target.set(0, 0, -6); orbit.enableDamping = false; orbit.update(); orbit.enableDamping = true; dirty = true; }
function overlay(v) { $('art').style.opacity = v / 100; $('mix').value = v; }
$('home').onclick = () => look(); $('left').onclick = () => { overlay(0); look(-2.6, .4, -.9); }; $('right').onclick = () => { overlay(0); look(2.6, .4, -.9); }; $('above').onclick = () => { overlay(0); look(0, 2.4, -.8); };
$('wall').onclick = () => { wallGroup.visible = !wallGroup.visible; $('wall').textContent = wallGroup.visible ? 'Hide wall' : 'Show wall'; dirty = true; };
$('step').onclick = () => step(!inside); $('full').onclick = () => { document.fullscreenElement ? document.exitFullscreen() : stage.requestFullscreen?.().catch(() => {}); }; if (!document.fullscreenEnabled) $('full').hidden = true;
$('mix').oninput = e => { look(); overlay(e.target.value); };
orbit.addEventListener('start', () => overlay(0));

let sharp = 1.5, slow = 0, seen = -40;
function keepPace(gap) { // if the picture cannot keep up, make it a little less sharp instead of jerky
  if (gap > .12 || sharp <= 1 || ++seen < 1) return; slow += gap; if (seen < 45) return; if (slow / seen > .022) { sharp -= .25; seen = -20; resize(); } else seen = 0; slow = 0; }
function resize(size = true) { // the painting's full frame always fits; any extra room shows more of the wall
  const w = stage.clientWidth, h = stage.clientHeight, a = w / h, t = Math.tan(FOV * Math.PI / 360); camera.aspect = a; camera.fov = a >= W / H ? FOV : 2 * Math.atan(t * (W / H) / a) * 180 / Math.PI; camera.fov += wide * (Math.min(74, camera.fov + 14) - camera.fov); camera.updateProjectionMatrix();
  if (!size) return; renderer.setPixelRatio(Math.min(sharp, devicePixelRatio)); renderer.setSize(w, h, false); light.size(w, h, renderer.getPixelRatio()); dirty = true; }
new ResizeObserver(() => resize()).observe(stage); resize(); look();
// the clock only runs while motion is on; people who ask their system for less motion start with it paused
let playing = !matchMedia('(prefers-reduced-motion: reduce)').matches, clock = 0, last = 0, frame = 1; const label = () => { $('play').textContent = playing ? 'Pause motion' : 'Play motion'; }; label(); pose(0, made);
$('play').onclick = () => { playing = !playing; label(); };
renderer.setAnimationLoop(now => { const dt = Math.min(.1, (now - last) / 1000); keepPace((now - last) / 1000); last = now; move(dt); if (playing) { clock += dt; pose(clock, made); light.breathe(clock); dirty = true; } if (dirty) { dirty = false; renderer.shadowMap.needsUpdate = !playing || ++frame % 2 === 0; light.draw(); } });
document.body.classList.add('ready'); window.scene3d = { pose: (t, lids) => pose(t, made, lids), made, camera, look, step, move, scene, renderer, orbit, overlay, light };
