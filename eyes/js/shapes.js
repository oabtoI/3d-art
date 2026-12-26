// Modelling helpers. Positions are written in painting pixels plus a distance, so everything starts on top of the painting.
import * as THREE from 'three';
export const V = (x, y, z) => new THREE.Vector3(x, y, z);
export const W = 1642, H = 1368, FOV = 50, K = 2 * Math.tan(FOV * Math.PI / 360) / H;
export const px = (u, v, D) => V((u - W / 2) * K * D, (H / 2 - v) * K * D, -D);
export const scene3d = new THREE.Group();
export const hash = (a, b = 0) => { const s = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return s - Math.floor(s); };

const clay = (name, color, extra) => new THREE.MeshStandardMaterial({ name, color, roughness: .92, side: THREE.DoubleSide, ...extra });
export const M = { wall: clay('wall', '#ffffff', { flatShading: true, vertexColors: true }), case: clay('case', '#2a4796', { roughness: .5 }), hand: clay('hand', '#86c4c4', { vertexColors: true, roughness: .45 }), screen: clay('screen', '#86c4de', { roughness: .2 }), drawn: clay('drawn', '#86c8ee', { vertexColors: true, roughness: .24 }), body: clay('body', '#74bdb6', { vertexColors: true, roughness: .42 }), lash: clay('lash', '#0b1238', { roughness: .6, transparent: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.ZeroFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor }) /* solid and dark; it leaves the outline channel alone, so no pale line is drawn round it */, wire: clay('wire', '#5f86b8'), back: clay('back', '#1c2c5c') };
export function add(geo, mat, parent = scene3d) { const m = new THREE.Mesh(geo, mat); m.castShadow = m.receiveShadow = true; parent.add(m); return m; }

// A tube whose thickness changes along its length, with flat cut ends. squash < 1 flattens it front to back.
export function loft(points, radii, { seg = 48, sides = 28, squash = 1, caps = true } = {}) {
  const c = new THREE.CatmullRomCurve3(points), f = c.computeFrenetFrames(seg), pos = [], idx = [], R = new THREE.SplineCurve(radii.map((r, i) => new THREE.Vector2(i / (radii.length - 1), r)));
  let n = V(0, 0, 1);
  for (let i = 0; i <= seg; i++) { const t = i / seg, p = c.getPoint(t), T = c.getTangent(t); n = n.clone().addScaledVector(T, -n.dot(T)).normalize(); const b = V(0, 0, 0).crossVectors(T, n), r = Math.max(.001, R.getPoint(t).y);
    for (let j = 0; j < sides; j++) { const a = j / sides * Math.PI * 2, q = p.clone().addScaledVector(n, Math.cos(a) * r * squash).addScaledVector(b, Math.sin(a) * r); pos.push(q.x, q.y, q.z); } }
  for (let i = 0; i < seg; i++) for (let j = 0; j < sides; j++) { const a = i * sides + j, b = i * sides + (j + 1) % sides; idx.push(a, b, a + sides, b, b + sides, a + sides); }
  if (caps) for (const e of [0, seg]) { const s = pos.length / 3, q = c.getPoint(e / seg); for (let j = 0; j < sides; j++) { const k = (e * sides + j) * 3; pos.push(pos[k], pos[k + 1], pos[k + 2]); } pos.push(q.x, q.y, q.z); for (let j = 0; j < sides; j++) e ? idx.push(s + j, s + (j + 1) % sides, s + sides) : idx.push(s + (j + 1) % sides, s + j, s + sides); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); return g;
}
