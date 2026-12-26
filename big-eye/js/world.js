import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { P, S, mesh, ball, tube, bar, seeded } from './common.js';
import { brushed } from './paint.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const rnd = seeded(41);

// rubble heaps that the painted beds sit on; the same list gives the walking height
const mounds = [];
export const FLOOR = -11;
const mound = (u, v, t, radius) => { const p = P(u, v, t); mounds.push({ x: p.x, z: p.z, r: radius, h: Math.max(.3, p.y - .55) }); };
mound(340, 1665, 12, 4.2);   // lit bed
mound(540, 1850, 10.5, 2.8); // plaid bed
mound(915, 1680, 17, 3.2);   // dark bed
mound(1200, 1860, 11, 3);    // canopy bed
mound(60, 1600, 14, 4);
mound(800, 1930, 9.5, 2.4);
mound(1320, 1560, 20, 5);
mound(30, 1420, 24, 6);
for (let i = 0; i < 17; i++) {
  const a = i / 17 * Math.PI * 2 + rnd() * .25, d = 14 + rnd() * 8;
  const x = Math.cos(a) * d, z = Math.sin(a) * d - 16;
  if (Math.abs(x) < 10 && z > -12) continue;
  mounds.push({ x, z, r: 2.6 + rnd() * 2.2, h: -8 + rnd() * 9 });
}
mounds.push({ x: 0, z: -3, r: 4.5, h: .3 }, { x: -1.2, z: -8, r: 4, h: .5 }); // where you step in, and the way to the beds
export function ground(x, z) {
  let y = FLOOR;
  for (const m of mounds) {
    const d = ((x - m.x) ** 2 + (z - m.z) ** 2) / (m.r * m.r);
    if (d < 1) y = Math.max(y, FLOOR + (m.h - FLOOR) * Math.min(1, (1 - d) * 1.8));
  }
  return y;
}

function rock(detail, jitter) {
  const g = new THREE.IcosahedronGeometry(1, detail), p = g.attributes.position, v = V(0, 0, 0);
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    v.multiplyScalar(1 + jitter * Math.sin(v.x * 7.1 + v.y * 3.3) * Math.sin(v.z * 5.7 - v.y * 4.9));
    p.setXYZ(i, v.x, v.y, v.z);
  }
  g.computeVertexNormals();
  return g;
}

function rubble(scene) {
  const g = rock(2, .22), greys = ['#6f696b', '#7d7674', '#625e64'];
  greys.forEach((color, k) => {
    const n = 1700, inst = mesh(g, color, scene), o = new THREE.Object3D();
    const im = new THREE.InstancedMesh(g, inst.material, n);
    scene.remove(inst);
    for (let i = 0; i < n; i++) {
      const m = mounds[(i * 3 + k) % mounds.length], a = rnd() * Math.PI * 2, d = Math.sqrt(rnd()) * m.r;
      const x = m.x + Math.cos(a) * d, z = m.z + Math.sin(a) * d, s = .18 + rnd() * .34;
      o.position.set(x, ground(x, z) - s * .35, z);
      o.scale.set(s * (1 + rnd() * .6), s * (.55 + rnd() * .3), s);
      o.rotation.set(rnd() * .6 - .3, rnd() * 6, rnd() * .6 - .3);
      o.updateMatrix(); im.setMatrixAt(i, o.matrix);
    }
    im.castShadow = im.receiveShadow = true;
    scene.add(im);
  });
  // solid cores so there are no gaps between the stones
  for (const m of mounds) {
    const g = new THREE.CylinderGeometry(m.r * .58, m.r * .98, m.h - FLOOR, 18, 8), p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const k = 1 + .14 * wave(p.getX(i) * .9 + m.x, p.getY(i) * .7, p.getZ(i) * .9 + m.z);
      p.setXYZ(i, p.getX(i) * k, p.getY(i), p.getZ(i) * k);
    }
    g.computeVertexNormals();
    mesh(g, '#4d4950', scene).position.set(m.x, (m.h + FLOOR) / 2 - .25, m.z);
  }
}

// a pillow shaped like a soft box
function cushion(parent, x, y, z, w, h, d, color, ry = 0) {
  const g = new THREE.BoxGeometry(w, h, d, 10, 4, 10), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const a = p.getX(i) / (w / 2), b = p.getZ(i) / (d / 2);
    p.setY(i, p.getY(i) * (.45 + .55 * Math.sqrt(Math.max(0, (1 - a ** 4) * (1 - b ** 4)))));
  }
  g.computeVertexNormals();
  const m = mesh(g, color, parent); m.position.set(x, y, z); m.rotation.y = ry;
  return m;
}

// bed standing on y = 0, head at -x
export function bed({ w = 2.8, d = 1.8, frame = '#b9b3aa', sheet = '#cfc8bb', blanket = '#a89c98', spindles = 6 } = {}) {
  const g = new THREE.Group();
  for (const [x, top] of [[-w / 2, 1.35], [w / 2, .9]]) {
    for (const z of [-d / 2, d / 2]) { bar(g, V(x, 0, z), V(x, top, z), .06, frame); ball(g, V(x, top + .05, z), .09, .09, .09, frame, 10); }
    for (const y of [.45, top - .08]) bar(g, V(x, y, -d / 2), V(x, y, d / 2), .045, frame);
    for (let i = 1; i < spindles; i++) bar(g, V(x, .45, -d / 2 + d * i / spindles), V(x, top - .08, -d / 2 + d * i / spindles), .025, frame);
  }
  for (const z of [-d / 2, d / 2]) bar(g, V(-w / 2, .42, z), V(w / 2, .42, z), .07, frame);
  cushion(g, 0, .6, 0, w * .98, .4, d * .96, sheet);
  cushion(g, w * .16, .82, 0, w * .66, .24, d * 1.04, blanket, .04);
  cushion(g, -w * .33, .92, -d * .2, w * .24, .28, d * .44, sheet, .2);
  cushion(g, -w * .34, .9, d * .24, w * .22, .26, d * .4, sheet, -.15);
  return g;
}

function tower(parent, x, z, height, size) {
  const y0 = FLOOR - .4, c = '#77706b', q = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
  const at = (i, y) => V(x + q[i % 4][0] * size / 2, y, z + q[i % 4][1] * size / 2);
  height -= FLOOR; // the same top as before, now standing on the deep floor
  const levels = Math.ceil(height / 1.5), step = height / levels;
  for (let i = 0; i < 4; i++) {
    bar(parent, at(i, y0), at(i, y0 + height), .07, c);
    for (let l = 0; l < levels; l++) {
      bar(parent, at(i, y0 + (l + 1) * step), at(i + 1, y0 + (l + 1) * step), .05, c);
      bar(parent, at(i, y0 + l * step), at(i + 1, y0 + (l + 1) * step), .035, c);
    }
  }
}

function place(scene, obj, u, v, t, ry = 0, tilt = 0) {
  obj.position.copy(P(u, v, t)); obj.rotation.set(tilt, ry, 0, 'YXZ'); scene.add(obj);
  return obj;
}

// the cave is a dome centred under the creature
export const CAVE = { z: -16, radius: 29, height: 26 };
// irregular rocky noise, about -1 to 1, so no pattern repeats
const hash = (x, y, z) => { const n = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453; return n - Math.floor(n); };
function noise(x, y, z) {
  const i = Math.floor(x), j = Math.floor(y), k = Math.floor(z), mix = THREE.MathUtils.lerp;
  const a = THREE.MathUtils.smoothstep(x - i, 0, 1), b = THREE.MathUtils.smoothstep(y - j, 0, 1), c = THREE.MathUtils.smoothstep(z - k, 0, 1);
  const at = (p, q) => mix(hash(i, j + p, k + q), hash(i + 1, j + p, k + q), a);
  return mix(mix(at(0, 0), at(1, 0), b), mix(at(0, 1), at(1, 1), b), c) * 2 - 1;
}
const wave = (x, y, z) => noise(x, y, z) + .45 * noise(x * 2.3 + 5, y * 2.3, z * 2.3);

// the round hole in the roof, on the line of sight to the painting's top rock
export const HOLE = { at: P(690, 190, 28.6), radius: 7.6 };
const out = V(0, .78, -.63).normalize(), right = V(1, 0, 0), up = V(0, .63, .78).normalize();

// the space the moon takes up (with its bumps): no rock may pass through it, only press against it
const MOON = { r: HOLE.radius + .5, centre: HOLE.at.clone().addScaledVector(out, -1.5) };
function inMoon(p, room = 1.07) { // returns where p is in the moon's own space, or null if it is clear of it
  const d = p.clone().sub(MOON.centre), R = MOON.r * room;
  const a = d.dot(right) / R, b = d.dot(up) / R, c = d.dot(out) / (R * .55);
  return a * a + b * b + c * c < 1 ? { a, b, c, R } : null;
}
// does p hang across the moon as seen from where you stand? If so, how far off the line to its middle it is, and should be
const EYES = V(0, 8, 0);
function overMoon(p) {
  const to = MOON.centre.clone().sub(EYES), d = p.clone().sub(EYES), far = to.length();
  const angle = d.angleTo(to);
  to.divideScalar(far);
  const side = d.clone().addScaledVector(to, -d.dot(to)).normalize(), turn = Math.atan2(side.dot(up), side.dot(right));
  // lumpy: in some places the roof laps well over the moon, in others it barely touches
  const bite = noise(Math.cos(turn) * 2.6 + 3, Math.sin(turn) * 2.6, 4) * .6 + noise(Math.cos(turn) * 7, Math.sin(turn) * 7, 1) * .4;
  const edge = Math.asin(MOON.r * (.93 + .12 * THREE.MathUtils.clamp(bite * 1.8, -1, 1)) / far);
  return angle < edge && d.length() < far + 3 ? { to, d, edge } : null;
}
// slide any corner that is inside the moon outwards, across the hole, to its surface
function pressAgainstMoon(geometry, offset = V(0, 0, 0), trim = true) {
  const p = geometry.attributes.position, v = V(0, 0, 0);
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i).add(offset);
    const at = inMoon(v);
    if (at) {
      const now = Math.hypot(at.a, at.b) || 1e-6, wanted = Math.sqrt(1 - at.c * at.c);
      v.addScaledVector(right, at.a * (wanted / now - 1) * at.R).addScaledVector(up, at.b * (wanted / now - 1) * at.R);
    }
    const over = trim && overMoon(v);
    if (over) { // swing it outwards to the moon's outline
      const along = over.to.clone().multiplyScalar(over.d.dot(over.to)), side = over.d.clone().sub(along).normalize();
      v.copy(EYES).addScaledVector(over.to, Math.cos(over.edge) * over.d.length()).addScaledVector(side, Math.sin(over.edge) * over.d.length());
    }
    if (!at && !over) continue;
    v.sub(offset);
    p.setXYZ(i, v.x, v.y, v.z);
  }
  geometry.computeVertexNormals();
  return geometry;
}

// a moon-like rock plugging the hole, leaving only a thin ring of light
function moonRock(scene) {
  const { r: R, centre } = MOON;
  // craters: across, up, size (the painting's hollows, then smaller ones)
  const craters = [[-.45, .12, .27], [.1, -.28, .36], [.42, .14, .19], [.64, .05, .14], [-.1, .45, .13], [-.6, -.38, .12], [.55, -.5, .11], [.2, .66, .09], [-.32, -.66, .08]]
    .map(([x, y, a]) => ({ c: V(x, y, Math.sqrt(1 - x * x - y * y)), a }));
  const g = new THREE.SphereGeometry(1, 180, 120), p = g.attributes.position, col = [], v = V(0, 0, 0);
  const stone = new THREE.Color('#54757e'), deep = new THREE.Color('#141c2a'), lip = new THREE.Color('#86bcb8'), c = new THREE.Color();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    let dent = 0, hollow = 0, rim = 0;
    for (const k of craters) {
      const d = v.angleTo(k.c) / k.a * (1 + .14 * noise(v.x * 7, v.y * 7, v.z * 7));
      if (d < 1) { const bowl = 1 - d ** 4; dent -= bowl * k.a * .34; hollow = Math.max(hollow, bowl); }
      const edge = Math.exp(-(((d - 1.08) / .16) ** 2));
      dent += edge * k.a * .09; rim = Math.max(rim, edge);
    }
    const grain = .03 * wave(v.x * 4, v.y * 4, v.z * 4) + .012 * noise(v.x * 16, v.y * 16, v.z * 16);
    c.copy(stone).offsetHSL(0, 0, wave(v.x * 2.5 + 9, v.y * 2.5, v.z * 2.5) * .06).lerp(lip, rim * .5).lerp(deep, hollow * .75);
    col.push(c.r, c.g, c.b);
    v.multiplyScalar(1 + dent + grain);
    p.setXYZ(i, v.x, v.y, v.z);
  }
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.computeVertexNormals();
  const moon = new THREE.Mesh(g, brushed(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .95 }), '#moon'));
  moon.position.copy(centre);
  moon.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(right, up, out.clone().negate()));
  moon.scale.set(R, R, R * .55);
  scene.add(moon);

  // the night outside, a ragged stone lip round the opening, and the light that spills in
  const sky = new THREE.Mesh(new THREE.CircleGeometry(HOLE.radius + 2.5, 64), new THREE.MeshBasicMaterial({ color: '#dfe8f5', fog: false, side: THREE.DoubleSide }));
  sky.position.copy(HOLE.at).addScaledVector(out, 2.2);
  sky.quaternion.setFromUnitVectors(V(0, 0, 1), out);
  scene.add(sky);
  const ring = [];
  for (let i = 0; i < 40; i++) {
    const a = i / 40 * Math.PI * 2, d = HOLE.radius + 1.05 + .25 * noise(i * .9, 3, 7);
    ring.push(HOLE.at.clone().addScaledVector(right, Math.cos(a) * d).addScaledVector(up, Math.sin(a) * d));
  }
  const lipGeo = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(ring, true), 160, 1.1, 9, true).toNonIndexed(), q = lipGeo.attributes.position;
  for (let i = 0; i < q.count; i++) {
    v.fromBufferAttribute(q, i);
    const n = noise(v.x * 1.1, v.y * 1.1, v.z * 1.1) * .3;
    q.setXYZ(i, v.x + n, v.y + n, v.z + n);
  }
  pressAgainstMoon(lipGeo);
  mesh(lipGeo, '#746e78', scene).castShadow = false;
  // jagged teeth of the roof biting over the moon's edge, where it jammed
  const inPlane = (a, d, depth) => HOLE.at.clone().addScaledVector(right, Math.cos(a) * d).addScaledVector(up, Math.sin(a) * d).addScaledVector(out, depth);
  // broken blocks of roof crushed up round its edge, with loose chips beside them
  const block = rock(1, .4).toNonIndexed(); block.computeVertexNormals();
  for (let i = 0; i < 46; i++) {
    const main = i < 22, a = i / (main ? 22 : 24) * Math.PI * 2 + .25 * noise(i * 1.7, 1, 2);
    const bite = (main ? .9 : 1.02) + .07 * noise(i * 2.3, 5, 1);
    const size = main ? 1.35 + .7 * noise(i, 8, 3) : .5 + .3 * noise(i, 2, 6);
    const m = new THREE.Object3D();
    m.position.copy(inPlane(a, R * bite, -1.5 - R * .55 * Math.sqrt(Math.max(0, 1 - bite * bite)) * .8));
    m.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(right, up, out)).multiply(new THREE.Quaternion().setFromAxisAngle(V(0, 0, 1), a));
    m.scale.set(size * 1.25, size * .8, size * .85);
    m.updateMatrix();
    mesh(pressAgainstMoon(block.clone().applyMatrix4(m.matrix)), main ? (i % 2 ? '#77717b' : '#69636d') : '#8a848d', scene);
  }
  // jaws of the roof clamped onto the moon: thick at the rim, resting on its face, unevenly spaced
  for (const [a, reach, thick] of [[.25, .74, 2.1], [1.2, .86, 1.3], [2.05, .68, 2.4], [2.75, .88, 1.1], [3.55, .8, 1.7], [4.5, .9, 1.4], [5.35, .76, 2]]) {
    const onFace = (r, lift) => inPlane(a, R * r, -1.5 - R * .55 * Math.sqrt(1 - r * r) - lift);
    const root = inPlane(a - .08, R * 1.2, -1.2), knuckle = onFace(.95, thick * 1.05), tip = onFace(reach - .08, thick * .62);
    for (const [from, to, fat] of [[root, knuckle, thick], [knuckle, tip, thick * .78]]) {
      const m = spike(scene, from, to, fat, '#8a848d');
      m.updateMatrix(); m.geometry.applyMatrix4(m.matrix); m.position.set(0, 0, 0); m.quaternion.identity();
      pressAgainstMoon(m.geometry, V(0, 0, 0), false);
    }
    const lump = mesh(block.clone(), '#8a848d', scene); // the knuckle
    lump.position.copy(knuckle); lump.rotation.set(a, a * 2.3, a * .7); lump.scale.setScalar(thick * .55);
    lump.updateMatrix(); lump.geometry.applyMatrix4(lump.matrix); lump.position.set(0, 0, 0); lump.rotation.set(0, 0, 0); lump.scale.setScalar(1);
    pressAgainstMoon(lump.geometry, V(0, 0, 0), false);
  }
  const spill = new THREE.PointLight('#ffb0d8', 160, 40, 2);
  spill.position.copy(HOLE.at).addScaledVector(out, .4); // behind the rock's face, so it only catches the rim
  scene.add(spill);
}

const bulge = v => 1 + .11 * wave(v.x * 4, v.y * 4, v.z * 4) + .035 * wave(v.z * 11, v.x * 11, v.y * 11);
// a jagged spike of rock from a to b, thick at a
function spike(parent, a, b, radius, color) {
  const d = b.clone().sub(a), g = new THREE.CylinderGeometry(radius * .06, radius, d.length(), 9, 7), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const k = 1 + .3 * wave(p.getX(i) * 2.2 + a.x, p.getY(i) * 1.4, p.getZ(i) * 2.2 + a.z);
    p.setXYZ(i, p.getX(i) * k, p.getY(i), p.getZ(i) * k);
  }
  const flat = g.toNonIndexed(); flat.computeVertexNormals();
  const m = mesh(flat, color, parent);
  m.position.copy(a).addScaledVector(d, .5);
  m.quaternion.setFromUnitVectors(V(0, 1, 0), d.normalize());
  return m;
}

// height of the roof above a spot on the floor
export const roof = (x, z) => CAVE.height * Math.sqrt(Math.max(0, 1 - (x * x + (z - CAVE.z) ** 2) / CAVE.radius ** 2));

function cavern(scene) {
  const g = new THREE.IcosahedronGeometry(1, 44), p = g.attributes.position, v = V(0, 0, 0);
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    const k = bulge(v);
    p.setXYZ(i, v.x * k * CAVE.radius, v.y * k * CAVE.height, v.z * k * CAVE.radius);
  }
  const keep = [], mid = V(0, 0, 0), corner = V(0, 0, 0);
  for (let i = 0; i < p.count; i += 3) {
    mid.set(0, 0, 0);
    for (let j = 0; j < 3; j++) mid.add(corner.fromBufferAttribute(p, i + j));
    mid.divideScalar(3);
    if (mid.y < FLOOR - 4) continue; // under the floor
    mid.z += CAVE.z; mid.sub(HOLE.at);
    const along = mid.dot(out);
    if (Math.abs(along) > 9 || mid.addScaledVector(out, -along).length() > HOLE.radius + .7)
      for (let j = 0; j < 3; j++) keep.push(p.getX(i + j), p.getY(i + j), p.getZ(i + j));
  }
  g.setAttribute('position', new THREE.Float32BufferAttribute(keep, 3));
  g.deleteAttribute('uv'); g.deleteAttribute('normal');
  pressAgainstMoon(g, V(0, 0, CAVE.z));
  const shell = new THREE.Mesh(g, brushed(new THREE.MeshStandardMaterial({ color: '#3a1430', roughness: 1, flatShading: true, side: THREE.DoubleSide }), '#shell'));
  shell.position.z = CAVE.z;
  scene.add(shell); // no shadows from the shell, or nothing inside would be lit

  // keep the view from the painting spot clear
  const clear = (x, z) => !(Math.abs(x) < 11 && z > -13);
  for (let i = 0; i < 90; i++) {
    const a = rnd() * Math.PI * 2, d = 7 + rnd() * 19, x = Math.cos(a) * d, z = CAVE.z + Math.sin(a) * d, top = roof(x, z) + .8;
    const length = Math.min(1.5 + rnd() * 5, top - 17 + d * .35);
    if (!clear(x, z) || length <= 1 || V(x, top, z).distanceTo(HOLE.at) <= HOLE.radius + 4) continue;
    const from = V(x, top, z), to = V(x + rnd() - .5, top - length, z + rnd() - .5), thick = .4 + rnd() * 1.1;
    // leave out any stalactite that would run into the moon
    if ([0, .2, .4, .6, .8, 1].every(f => { const at = from.clone().lerp(to, f); return !inMoon(at, 1.07 + thick / MOON.r) && !overMoon(at); })) spike(scene, from, to, thick, i % 2 ? '#69636d' : '#757079');
  }
  // stalagmites and fallen boulders round the foot of the wall
  const boulder = rock(2, .25);
  for (let i = 0; i < 70; i++) {
    const a = i / 70 * Math.PI * 2 + rnd() * .1, d = CAVE.radius - 4 - rnd() * 3, x = Math.cos(a) * d, z = CAVE.z + Math.sin(a) * d;
    if (!clear(x, z)) continue;
    if (i % 3) spike(scene, V(x, FLOOR - .5, z), V(x * .97, FLOOR + 2 + rnd() * 9, CAVE.z + (z - CAVE.z) * .97), 1 + rnd() * 1.6, '#645f68');
    const m = mesh(boulder, '#6a656d', scene);
    m.position.set(x, FLOOR + .3, z); m.scale.set(1.5 + rnd() * 2, 1 + rnd() * 2.2, 1.5 + rnd() * 2); m.rotation.y = rnd() * 6;
  }
}

export function world() {
  const scene = new THREE.Group();
  const floor = mesh(new THREE.CircleGeometry(CAVE.radius + 2, 64), '#46434a', scene);
  floor.rotation.x = -Math.PI / 2;
  floor.position.set(0, FLOOR, CAVE.z);
  rubble(scene);
  cavern(scene);
  moonRock(scene);

  // the four painted beds
  place(scene, bed({ w: 2.5, d: 1.7, sheet: '#ded8c6', blanket: '#d3cbb4' }), 335, 1700, 12, -.5, .12);
  place(scene, bed({ w: 1.9, d: 1.5, blanket: '#978489', spindles: 8 }), 545, 1855, 10.5, -1.25, .08);
  place(scene, bed({ w: 2, d: 1.3, frame: '#6a666d', sheet: '#66626a', blanket: '#56525b' }), 915, 1680, 17, -1.1);
  const canopy = place(scene, bed({ w: 2, d: 1.3, frame: '#8d857e', blanket: '#8e8689' }), 1200, 1850, 11, .25);
  for (const x of [-1.05, 1.05]) for (const z of [-.7, .7]) bar(canopy, V(x, -1, z), V(x, 2.3, z), .045, '#8d857e');
  for (const z of [-.7, .7]) bar(canopy, V(-1.05, 2.3, z), V(1.05, 2.3, z), .04, '#8d857e');
  cushion(canopy, .2, 2.2, 0, 1.7, .5, 1.5, '#8a8086', .2);

  // posts and sagging ropes
  const posts = [[770, 1665, 1900, 11.5], [930, 1780, 1980, 10], [1075, 1575, 1880, 11]];
  for (const [u, top, bottom, t] of posts) { bar(scene, P(u, bottom, t), P(u, top, t), .09, '#a39a90', .06); ball(scene, P(u, top - 8, t), .12, .16, .12, '#a39a90', 12); }
  for (const [a, b] of [[[780, 1690, 11.5], [930, 1795, 10]], [[930, 1800, 10], [1075, 1700, 11]], [[775, 1720, 11.5], [1070, 1760, 11]]]) {
    const p = P(...a), q = P(...b), m = p.clone().lerp(q, .5); m.y -= .45;
    tube(scene, [p, m, q], .035, '#8c5f64');
  }

  // toy bear peeking over the lit bed
  const bear = new THREE.Group(), c = '#8a7f86';
  ball(bear, V(0, 0, 0), .36, .32, .3, c); ball(bear, V(0, -.5, 0), .34, .4, .28, c);
  for (const x of [-.27, .27]) { ball(bear, V(x, .27, 0), .14, .14, .09, c, 14); ball(bear, V(x * .4, .04, .28), .035, .035, .035, '#222228', 8); }
  ball(bear, V(0, -.08, .28), .12, .09, .08, '#a59aa0', 12);
  place(scene, bear, 592, 1645, 12.6, .15);

  // wooden scaffolds
  for (const [u, t, h, s] of [[110, 19, 5, 1.6], [200, 22, 3.5, 1.3], [1200, 20, 5.2, 2], [1330, 17, 4.6, 1.7]]) { const p = P(u, 1400, t); tower(scene, p.x, p.z, h, s); }

  // loose pillows and broken rails around the foreground
  for (const [u, v, t, s, color] of [[120, 1760, 10, 1.3, '#8b8286'], [230, 1900, 9, 1.1, '#9a918c'], [700, 1780, 11, 1, '#8b8286'], [1290, 1680, 13, 1.4, '#948a80'], [470, 1505, 14, 1.8, '#a9a293'], [1150, 1760, 10.5, .9, '#b0a9a0'], [100, 1560, 14, 1.2, '#7c7178']])
    cushion(scene, ...P(u, v, t).toArray(), s, s * .4, s * .7, color, rnd() * 3).rotation.z = rnd() * .5 - .25;
  for (const [a, b] of [[[320, 1730, 9.6], [500, 1830, 9.4]], [[330, 1790, 9.6], [490, 1760, 9.4]], [[590, 1800, 11], [680, 1760, 11.5]]]) bar(scene, P(...a), P(...b), .05, '#b9b3aa');

  // beds heaped on the deep floor, tipped and piled on one another
  const covers = ['#80767c', '#8b8178', '#a39a8d', '#75707a', '#96858a'];
  const spare = (x, y, z, tip) => {
    const b = bed({ w: 2 + rnd() * .9, frame: '#8f8983', sheet: '#98918c', blanket: covers[Math.floor(rnd() * covers.length)], spindles: 4 });
    b.position.set(x, y, z);
    b.rotation.set((rnd() - .5) * tip, rnd() * 6, (rnd() - .5) * tip);
    scene.add(b);
  };
  for (let i = 0; i < 90; i++) {
    const a = rnd() * Math.PI * 2, d = Math.sqrt(rnd()) * 22, x = Math.cos(a) * d, z = CAVE.z + Math.sin(a) * d;
    const y = ground(x, z);
    if (y < FLOOR + 3) spare(x, FLOOR + rnd() * (i % 3 ? .5 : 2), z, .8);
  }
  // and more caught on the sides of the rubble stacks
  for (const m of mounds) for (let i = 0; i < 2; i++) {
    const a = rnd() * Math.PI * 2, x = m.x + Math.cos(a) * m.r * .82, z = m.z + Math.sin(a) * m.r * .82;
    if (z < -6) spare(x, ground(x, z) - .2, z, .7);
  }

  // more beds and ruins, out to the cave walls
  for (let i = 8; i < mounds.length - 2; i++) {
    const m = mounds[i];
    const b = bed({ frame: '#8f8983', sheet: '#98918c', blanket: i % 2 ? '#80767c' : '#8b8178', spindles: 4 });
    b.position.set(m.x, m.h - .1, m.z);
    b.rotation.set(rnd() * .3 - .15, rnd() * 6, rnd() * .3 - .15);
    scene.add(b);
    if (i % 3 === 0) tower(scene, m.x + m.r * .7, m.z, 3 + rnd() * 4, 1.2 + rnd());
  }
  join(scene);
  return scene;
}

function join(scene) {
  scene.updateMatrixWorld(true);
  const sets = new Map();
  scene.traverse(o => {
    const t = o.material;
    if (o.isMesh && !o.isInstancedMesh && t.isMeshStandardMaterial && !t.vertexColors && !t.flatShading) sets.set(t, [...(sets.get(t) ?? []), o]);
  });
  for (const [material, list] of sets) {
    const geos = list.map(m => (m.geometry.index ? m.geometry.toNonIndexed() : m.geometry.clone()).applyMatrix4(m.matrixWorld));
    for (const m of list) m.removeFromParent();
    const one = new THREE.Mesh(mergeGeometries(geos), material);
    one.castShadow = one.receiveShadow = true;
    scene.add(one);
  }
}
