// Everything that is not a monitor: the broken wall, the wires, and the endless televisions.
import * as THREE from 'three';
import { V, px, K, M, add, loft, hash, scene3d } from './shapes.js';
import { F, touch, partAt, skinPoint, buildFigure } from './figure.js';
import { moveCord, moveSets, swingOf } from './motion.js';

// The edge of the hole, traced from the painting in pixels, clockwise from the top left. 'x' marks a crack, where one chunk of wall ends.
const HOLE = [[68,192],[100,165],[150,158],[190,115],[240,108],[300,112],[330,135],[362,146],[400,135],[450,110],[490,85],[510,55],[580,32,'x'],[615,38],[700,32],[780,35],[845,32],[870,12],[900,8],[930,20],[945,45],[955,68],[970,45],[985,14,'x'],[1005,38],[1060,50],[1110,55],[1160,48],[1230,52],[1290,58],[1340,45],[1395,42],[1430,55,'x'],[1455,90],[1495,130],[1510,170],[1545,200],[1555,258,'x'],[1520,305],[1515,360],[1500,400],[1492,470],[1485,525],[1540,560],[1590,600],[1575,640],[1560,700],[1525,752],[1560,800],[1600,840],[1612,870],[1605,920],[1575,970],[1543,1000],[1550,1050],[1535,1100],[1505,1130,'x'],[1445,1130],[1462,1172],[1350,1178],[1290,1182],[1217,1199],[1262,1246],[1310,1300,'x'],[1240,1296],[1150,1312],[1060,1342],[1030,1342],[990,1322],[930,1300],[870,1285],[820,1250],[780,1210],[740,1195],[700,1195],[650,1215],[600,1235],[525,1237,'x'],[500,1250],[440,1255],[400,1245],[350,1245],[332,1220],[300,1250],[268,1278,'x'],[265,1235],[200,1230],[140,1215],[110,1170],[106,1130],[124,1096],[60,1118],[12,1140,'x'],[70,1062],[118,1000],[100,975],[64,926,'x'],[100,910],[105,850],[75,790],[100,740],[130,690],[155,663],[130,620],[110,580],[75,520],[30,480],[4,455,'x'],[12,400],[30,330],[56,260]];

const smooth = t => t * t * (3 - 2 * t);
const noise = (x, y, s) => { const i = Math.floor(x), j = Math.floor(y), u = smooth(x - i), v = smooth(y - j), h = (a, b) => hash(a + s * 17, b - s * 9); return (h(i, j) * (1 - u) + h(i + 1, j) * u) * (1 - v) + (h(i, j + 1) * (1 - u) + h(i + 1, j + 1) * u) * v - .5; };
export const wallGroup = new THREE.Group(); scene3d.add(wallGroup);

function wall() {
  const n = HOLE.length, cuts = HOLE.map((p, i) => p[2] ? i : -1).filter(i => i >= 0), cx = 810, cy = 680;
  cuts.forEach((s, c) => {
    const e = cuts[(c + 1) % cuts.length], raw = []; for (let i = s; ; i = (i + 1) % n) { raw.push(HOLE[i]); if (i === e && raw.length > 1) break; }
    const line = []; for (let i = 0; i < raw.length - 1; i++) { const [a, b] = [raw[i], raw[i + 1]], m = Math.max(1, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / 16)); for (let j = 0; j < m; j++) line.push([a[0] + (b[0] - a[0]) * j / m, a[1] + (b[1] - a[1]) * j / m]); } line.push(raw.at(-1).slice(0, 2));
    const lift = (hash(c, 1) - .5) * .16, N = line.length;
    // rings across the wall: [pixels outward from the edge, distance from the eye]. The broken edge slopes from the back of the wall to its front.
    const rings = [[0, 4.42], [9, 4.3], [26, 4.14], [46, 4.04], [68, 4.0], [95, 4.0], [130, 4.02], [175, 4.03], [230, 4.04], [300, 4.05], [390, 4.05], [500, 4.03], [650, 4.02], [850, 4.0], [1100, 4.0], [1900, 4.0], [4200, 4.0], [4200, 4.5], [400, 4.5], [100, 4.5]], front = 17, pos = [], idx = [], col = [], hot = new THREE.Color('#ff4a70'), red = new THREE.Color('#7a1236'), black = new THREE.Color('#07030a'), tint = new THREE.Color();
    rings.forEach(([o, D], r) => line.forEach(([u, v], i) => {
      const dx = u - cx, dy = (v - cy) * 1.15, L = Math.hypot(dx, dy), k = o && r < front ? 1 + .5 * noise(u / 45, v / 45, r) : 1;
      // cracks: the ends of each chunk pull back a little and wander, matching the neighbour's side
      const end = i / (N - 1), away = Math.min(18, 3 + o * .035), wander = q => o * .13 * Math.sin(o * .021 + q * 2.1), side = ((1 - end) ** 6) * (away + wander(c)) - (end ** 6) * (away - wander((c + 1) % cuts.length)), t = [-dy / L, dx / L];
      const q = px(u + dx / L * o * k + t[0] * side, v + dy / L * o * k + t[1] * side, D + (r && r < front ? lift * Math.min(1, o / 40) + noise((u + dx / L * o) / 70, (v + dy / L * o) / 70, 3) * .16 + noise((u + dx / L * o) / 26, (v + dy / L * o) / 26, 5) * .05 : 0)); pos.push(q.x, q.y, q.z);
      const far = r < front ? o * (.75 + .9 * hash(i, r + c * 9)) : 900, glow = Math.exp(-((far / 30) ** 2)); tint.copy(black).lerp(red, Math.exp(-((far / 125) ** 1.3))).lerp(hot, glow * .85); col.push(tint.r, tint.g, tint.b); })); // hot where it broke, black further out
    const R = rings.length; for (let r = 0; r < R; r++) for (let i = 0; i < N - 1; i++) { const a = r * N + i, b = ((r + 1) % R) * N + i; idx.push(a, b, a + 1, a + 1, b, b + 1); }
    for (const i of [0, N - 1]) for (let r = 0; r < front - 1; r++) { const d = (r < 5 ? front + 2 : r < 10 ? front + 1 : front) * N + i; idx.push(r * N + i, (r + 1) * N + i, d); if (r === 4 || r === 9) idx.push((r + 1) * N + i, d, d - N); } // close the ends of the chunk
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx); const f = g.toNonIndexed(); f.computeVertexNormals(); add(f, M.wall, wallGroup).castShadow = false;
  });
}

const SKY = 34; // wires climb this high, far past the point where the haze swallows them
let cords = 0; const line = (pts, r = .0085, move = {}) => { const m = add(loft(pts, [r, r], { seg: Math.max(24, pts.length * 9), sides: 7 }), M.wire); moveCord(m, { swing: swingOf(++cords, .03), ...move }); return m; };
const grip = (u, v, w) => ({ grip: { at: skinPoint(u, v, w), part: partAt(u, v, w) } });
const up = (p, lean = 0, k = 1) => [V(p.x + lean * 9 + .5 * Math.sin(k * 5), SKY, p.z - 1.5), V(p.x + lean * 3.6 + .25 * Math.sin(k * 3), 13, p.z - .5), V(p.x + lean * 1.4 + .1 * Math.sin(k), 6, p.z - .1), V(p.x + lean * .4, p.y + 1.5, p.z)];

function wires() {
  const W3 = (pts, D = F) => pts.map(([u, v, d = 0]) => px(u, v, D + d));
  // onto the body: the last pixel lands on the skin, and the wire carries on inside it
  const into = (u, v) => { let w = touch(u, v); for (let i = 0; w === null && i < 60; i++) { u += (1045 - u) * .03; v += (885 - v) * .03; w = touch(u, v); } w ??= 0; const D = F - w * K * F; return Object.assign([px(u, v, D - .004), px(u, v + 6, D + .07)], grip(u, v, w)); };
  const drop = (pts, end, k = 1) => { const p = W3(pts); const e = into(...end); line([...up(p[0], 0, k), ...p, ...e], undefined, { grip: e.grip }); };
  drop([[1018,10,1],[1000,110,.8],[945,210,.6],[920,290,.5],[918,340,.5],[930,392,.5],[952,445,.5],[980,520,.4],[970,590,.3],[1010,650,.2],[1055,705,.1],[1110,750,.05],[1143,795,0]], [1140,858], 1);
  drop([[1037,10,1.1],[1022,180,.8],[1030,260,.6],[1055,370,.4],[1110,480,.2],[1135,530,.1],[1115,590,.1],[1045,675,0],[995,735,0],[966,785,0]], [952,836], 2);
  drop([[964,10,1.2],[968,100,1],[990,200,.8],[1000,290,.6],[1022,360,.5],[1015,450,.4],[1025,560,.3],[1042,680,.2],[1078,755,.1]], [1082,812], 3);
  drop([[1006,10,1.2],[1002,200,.9],[992,390,.7],[985,520,.6],[985,620,.4],[970,700,.2],[940,770,.05]], [914,848], 4);
  drop([[976,10,1.3],[980,220,1],[976,450,.6],[985,590,.4],[1003,655,.3],[1013,725,.15]], [1004,800], 5);
  { const p = W3([[780,20,.9],[800,110,.8],[890,165,.7],[960,220,.6],[1000,265,.6],[1060,288,.7],[1190,292,1.1],[1290,262,1.7],[1370,150,2.2]]); line([...up(p[0], 0, 6), ...p, ...up(p.at(-1), .2, 7).reverse()]); }
  // sideways, passing behind other monitors before they climb or sink into the pile
  { const p = W3([[1420,300,1.1],[1372,600,.9],[1335,770,.3],[1310,860,.05],[1265,893,0]]); const e = into(1200, 950); line([...up(p[0], .1, 8), ...p, ...e], undefined, { grip: e.grip }); }
  { const p = W3([[1205,905,-.2],[1265,893,-.35],[1340,878,-.8],[1410,885,-1.25],[1500,920,-1.38],[1620,915,-1.3],[1760,960,-1.2]]); const e = into(1174, 918); line([...[...e].reverse(), ...p, V(5.6, -1.6, -6), V(8, -3.4, -7.5)], undefined, { grip: e.grip }); }
  line([px(900, 880, F), ...W3([[850,868,.2],[790,892,.45],[700,930,.85],[610,1040,1.2]]), V(-1.2, -3.4, -8)], undefined, grip(900, 880, 0)); line([px(878, 903, F), ...W3([[830,893,.2],[770,884,.45],[680,900,.9],[560,1020,1.3]]), V(-1.8, -3.4, -8.2)], undefined, grip(878, 903, 0));
  line([px(1078, 890, F), px(1066, 1000, F), px(1052, 1100, F), px(1066, 1190, F), V(1.1, -3.3, -6.4)], undefined, grip(1078, 890, 0));
}

// Hang the painted monitors: each cord meets the casing at the pixel where it is painted, or at the middle of the top
function hang(made) {
  const ray = new THREE.Raycaster(), seen = { price: [[380,360], [[402,300],[405,220],[395,150]]], midEye: [[571,548], [[569,450]]], rightEye: [[1302,214], [[1288,160]]], lipsEyes: [[803,322], []], giantEye: [[60,480], [[14,380],[-50,230]]] }; scene3d.updateMatrixWorld(true);
  const lean = { giantEye: -.2, closedEye: -.12, forSale: .4, cornerBlank: .2, lowBlank: .5 };
  for (const name of ['closedEye', 'topEye', 'price', 'giantEye', 'midEye', 'lipsEyes', 'sayHello', 'topLips', 'cornerBlank', 'rightEye', 'sideBlank', 'dollar', 'forSale']) {
    const { g, m } = made[name], s = seen[name]; let hit; if (s) { ray.set(V(0, 0, 0), px(...s[0], 1).normalize()); hit = ray.intersectObject(g, true)[0]; }
    if (!hit) { const f = g.localToWorld(V(0, m.h, -m.d * .55)), t = g.localToWorld(V(0, 0, -m.d * .55)); ray.set(f, t.sub(f).normalize()); hit = ray.intersectObject(g, true)[0]; } if (!hit) continue;
    const p = hit.point, D = -p.z, n = hit.face.normal.clone().transformDirection(g.matrixWorld); if (n.y < 0) n.negate();
    const plug = add(new THREE.CylinderGeometry(.05, .065, .03, 24), M.wire); plug.position.copy(p); plug.quaternion.setFromUnitVectors(V(0, 1, 0), n);
    g.attach(plug); const swing = swingOf(cords + 50); Object.assign(made[name], { plug: p.clone(), swing }); const mids = (s?.[1] ?? []).map(q => px(...q, D)), top = mids.at(-1) ?? p; line([...up(top, lean[name] ?? 0, p.x * 3), ...mids.reverse(), p.clone().addScaledVector(n, .1), p.clone().addScaledVector(n, -.03)], .0095, { swing, follow: q => Math.min(1, 1 - (q.y - p.y) / SKY) });
  }
}

// One simple television, used thousands of times
function tvShape(n) {
  const build = (rings, close) => { const pos = [], idx = []; for (const [k, z, r] of rings) for (let i = 0; i < n; i++) { const a = (i + .5) / n * Math.PI * 2, c = Math.cos(a), d = Math.sin(a), e = Math.pow(Math.pow(Math.abs(c), r) + Math.pow(Math.abs(d), r), -1 / r); pos.push(c * e * k * .5, d * e * k * .4, z); }
    for (let j = 0; j < rings.length - 1; j++) for (let i = 0; i < n; i++) { const a = j * n + i, b = j * n + (i + 1) % n; idx.push(a, a + n, b, b, a + n, b + n); } if (close) { const j = (rings.length - 1) * n; pos.push(0, 0, rings.at(-1)[1] + close); for (let i = 0; i < n; i++) idx.push(j + i, pos.length / 3 - 1, j + (i + 1) % n); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); return g; };
  const box = build([[.84, -.02, 7], [.84, .012, 7], [.98, .012, 11], [1, 0, 11], [1, -.12, 11], [.95, -.14, 11], [.93, -.3, 11], [.72, -.62, 8]], -.001).toNonIndexed(); box.computeVertexNormals(); const glass = build([[.85, -.015, 7], [.8, .012, 6], [.66, .05, 4], [.45, .08, 3], [.22, .097, 2]], .003); glass.computeVertexNormals(); return [box, glass];
}
function televisions() {
  let at = []; const q = new THREE.Quaternion(), e = new THREE.Euler(), put = (x, y, z, s, rx, ry, rz, k) => { q.setFromEuler(e.set(rx, ry, rz, 'YXZ')); at.push(new THREE.Matrix4().compose(V(x, y, z), q.clone(), V(s * (1 + .35 * (hash(k, 1) - .5)), s * (1 + .3 * (hash(k, 2) - .5)), s * (.85 + .4 * hash(k, 3))))); };
  let k = 0; const swell = (x, z) => .32 * Math.sin(x * .7 + z * .35) + .25 * Math.sin(z * .9 - x * .4) + .75 * Math.min(1, Math.max(0, (Math.abs(x) - 2) / 2.4)) * Math.min(1, Math.max(0, (-z - 6.5) / 2.5));
  // the ground: heaps of sets, layer on layer, running back until the haze hides them
  for (let z = -5.5; z > -34; z -= .5 + .028 * Math.abs(z)) { const gap = .56 + .026 * Math.abs(z), half = 5 + Math.abs(z) * 1.05; for (let x = -half; x < half; x += gap) for (let layer = 0; layer < 2; layer++) { k++; const X = x + (hash(k, 4) - .5) * gap, s = (.62 + .45 * hash(k, 6)) * (1 + Math.abs(z) * .018), Z = Math.min(z + (hash(k, 5) - .5) * gap, -4.62 - s * .78), bed = Math.max(0, 1 - Math.hypot(Math.max(0, Math.abs(X + .1) - 1.5), Math.max(0, Math.abs(Z + 5.9) - .9)) / .6), y0 = -2.62 + swell(X, Z) - layer * .42 + .22 * hash(k, 7), y = y0 + (Math.min(y0, -2.98 - s * .36) - y0) * bed /* a hollow for the figure to kneel in */ - (X > -1.8 && X < .4 && Z > -6.9 && Z < -5.9 ? .3 : 0) /* and room for the far foot */, D = -Z, u = 821 + X / (K * D), v = 684 - (y + s * .5) / (K * D);
    if (D < 6.7 && v < 1235 && u > 20 && u < 1620) continue; // leave the monitors that are in the painting uncovered
    put(X, y, Z, s, -1.5 * hash(k, 8) + .15, (hash(k, 9) - .5) * 2.6, (hash(k, 10) - .5) * 1.7, k); } }
  // more sets hanging in the dark behind, in the gaps where the painting has dim boxes
  const ground = at, swings = []; at = []; const hangs = y => { const w = swingOf(k, .045); swings.push(w); return { swing: w, follow: q => Math.min(1, 1 - (q.y - y) / SKY) }; };
  const far = [[140, 455, 8.2, .95], [400, 225, 8.6, 1], [548, 405, 8.4, 1.05], [640, 462, 9, .9], [420, 720, 8.6, 1.2], [600, 800, 9.4, 1.1], [735, 565, 8.8, .9], [1128, 420, 8.4, .8], [1262, 120, 9, 1.1], [1335, 800, 8.8, 1], [300, 640, 9.6, 1.1], [870, 700, 12, 1.1], [1180, 760, 11, 1.1], [240, 60, 10, 1.2], [760, 190, 11.5, 1.1], [1180, 480, 12.5, 1.2]];
  for (const [u, v, D, s] of far) { k++; const p = px(u, v, D); put(p.x, p.y, p.z, s, .25 * hash(k, 1), (hash(k, 2) - .5) * 1.3, (hash(k, 3) - .5) * .5, k); line([...up(p.clone().add(V(0, .3 * s, -.15 * s)), 0, k), p.clone().add(V(0, .3 * s, -.2 * s)), p.clone().add(V(0, 0, -.2 * s))], .0095, hangs(p.y)); }
  for (let i = 0; i < 90; i++) { k++; const D = 11 + 16 * hash(k, 1), x = (hash(k, 2) - .5) * D * 2.3, y = -.6 + (hash(k, 3)) * D * .62; if (Math.abs(x / D - .12) < .12) continue; const s = .9 + .5 * hash(k, 4), p = V(x, y, -D); put(x, y, -D, s, .2, (hash(k, 5) - .5) * 1.6, (hash(k, 6) - .5) * .6, k); line([...up(p, 0, k), p], .011, hangs(p.y)); }
  const deep = a => a.elements[14] < -11.5; // sets far back in the haze get by with fewer corners and cast no shadow
  for (const [list, n, sw] of [[ground.filter(a => !deep(a)), 24], [ground.filter(deep), 12], [at, 20, swings]]) for (const [g, m] of [M.case, M.screen].map((m, i) => [tvShape(n)[i], m])) { const t = new THREE.InstancedMesh(g, m, list.length); list.forEach((a, i) => { t.setMatrixAt(i, a); if (m === M.screen) { const on = hash(i, 71 + n), b = on > .8 ? 1 : on > .45 ? .5 : .16; const c = new THREE.Color(); hash(i, 73 + n) > .9 && b > .3 ? c.setRGB(3.4 * b, .34 * b, .8 * b) : c.setRGB(b * .85, b, b); t.setColorAt(i, c); /* now and then a rose one */ } }); /* some sets are on, most are dim */ if (sw) moveSets(t, sw); t.castShadow = n > 12; t.receiveShadow = true; t.frustumCulled = false; scene3d.add(t); }
  const floor = add(new THREE.PlaneGeometry(160, 90), M.back); floor.rotation.x = -Math.PI / 2; floor.position.set(0, -3.3, -46); floor.castShadow = false;
}
export function buildCave(made) { wall(); buildFigure(); wires(); hang(made); televisions(); }
