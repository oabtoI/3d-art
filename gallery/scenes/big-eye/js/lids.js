// Eyelids traced from the painting: smooth ribbons (dark line, teal, pale mint edge) that hug each eyeball and pinch
// into points, with short white lashes that sweep out and curl. To blink, the lid unrolls from the ribbon over the eye.
// Each lid is built three times (open, half, shut) and the three are blended.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { clay } from './common.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const N = 34, ROWS = 12;

// Painting pixels. Each lid is [top edge, bottom edge], both running from the same corner to the same corner.
// The number is the eye's x position in creature.js; eyes not listed have no lids, as painted.
export const TRACED = {
  10: [[[-150, 565], [-112, 450], [-30, 392], [60, 392], [128, 448], [165, 535], [188, 632]], [[-150, 565], [-105, 665], [-20, 718], [65, 718], [128, 682], [188, 632]]],
  222: [[[162, 298], [178, 248], [222, 226], [272, 244], [302, 312]], [[162, 298], [178, 334], [222, 348], [268, 340], [302, 312]]],
  530: [[[357, 682], [380, 622], [420, 562], [482, 520], [545, 520], [598, 550], [652, 598], [722, 614]], [[357, 682], [388, 742], [442, 794], [505, 820], [575, 802], [636, 752], [672, 668], [722, 614]]],
  288: [[[212, 640], [250, 606], [302, 600], [342, 632], [357, 682]], [[212, 640], [228, 694], [262, 722], [308, 724], [357, 682]]],
  1150: [[[925, 606], [980, 555], [1008, 478], [1048, 405], [1095, 345], [1126, 256], [1166, 312], [1250, 358], [1345, 402], [1388, 505]], [[925, 606], [985, 628], [1045, 668], [1112, 718], [1182, 752], [1240, 734], [1305, 674], [1360, 622], [1388, 505]]],
  1190: [[[1238, 842], [1178, 852], [1134, 900], [1122, 955], [1148, 1008]], [[1238, 842], [1258, 892], [1252, 950], [1214, 1000], [1148, 1008]]],
  240: [[[145, 1165], [156, 1112], [140, 1050], [163, 996], [214, 962], [286, 930]], [[145, 1165], [192, 1126], [250, 1112], [300, 1080], [308, 1005], [286, 930]]],
  322: [[[303, 1060], [296, 1105], [245, 1150], [220, 1212], [228, 1265], [272, 1312], [340, 1366]], [[303, 1060], [322, 1105], [372, 1132], [410, 1190], [412, 1250], [378, 1302], [340, 1366]]],
  1045: [[[850, 1162], [922, 1115], [1010, 1056], [1100, 1012], [1160, 1028], [1222, 1080], [1312, 1112]], [[850, 1162], [892, 1215], [962, 1265], [1052, 1274], [1150, 1228], [1232, 1162], [1312, 1112]]],
};
// the teal edges round the pink page with no eye in it
export const EDGES = [[[214, 640], [198, 560], [188, 455], [186, 376], [238, 328], [318, 330], [400, 386], [468, 440], [526, 512]]];

const smooth = pts => new THREE.CatmullRomCurve3(pts, false, 'centripetal').getSpacedPoints(N - 1);
// nothing may sink into the eyeball (a ball of radius r at the origin)
function over(p, r) {
  const d = (p.x * p.x + p.y * p.y) / (r * r);
  if (d < 1) p.z = Math.max(p.z, r * Math.sqrt(1 - d));
  return p;
}
// a tube along a curve, thick or thin along its length as width(0..1) says
function cord(curve, steps, radius, sides, width) {
  const g = new THREE.TubeGeometry(curve, steps, radius, sides, false), p = g.attributes.position, v = V();
  for (let i = 0; i <= steps; i++) {
    const mid = curve.getPointAt(i / steps), k = width(i / steps);
    for (let j = 0; j <= sides; j++) { const n = i * (sides + 1) + j; v.fromBufferAttribute(p, n).sub(mid).multiplyScalar(k).add(mid); p.setXYZ(n, v.x, v.y, v.z); }
  }
  return g;
}
function surface(rows) {
  const pos = [], index = [], n = rows[0].length;
  for (const row of rows) for (const p of row) pos.push(p.x, p.y, p.z);
  for (let j = 0; j < rows.length - 1; j++) for (let i = 0; i < n - 1; i++) { const a = j * n + i; index.push(a, a + 1, a + n, a + 1, a + n + 1, a + n); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(index); g.computeVertexNormals();
  const m = g.attributes.normal; // pinched rows have no direction of their own
  for (let i = 0; i < m.count; i++) if (Math.hypot(m.getX(i), m.getY(i), m.getZ(i)) < .5) m.setXYZ(i, 0, 0, 1);
  g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(pos.length / 3 * 2), 2));
  return g;
}

// which way is away from the eye, across the ribbon, at a point of its edge
function outwards(curve, s, centre) {
  const t = curve.getTangentAt(s), out = V(-t.y, t.x, 0).normalize();
  if (out.dot(curve.getPointAt(s).clone().sub(centre)) < 0) out.negate();
  return out;
}
// manga falsies: long pointed clumps with fine short hairs between, curling up and flicking out at the outer corner
function fringe(curve, home, { upper, size, width, centre, outer, k }) {
  const long = THREE.MathUtils.clamp(.42 + size * .58, .55, 1.3) * (upper ? 1 : .45);
  const count = Math.max(4, Math.round(home.getLength() / (long * (upper ? .62 : 1.1)))), out = []; // from the open lid, so all three states match
  const chance = (n, seed) => { const x = Math.sin(n * 91.7 + seed * 47.3 + (upper ? 0 : 13)) * 43758.5453; return x - Math.floor(x); };
  const at = s => {
    const away = outwards(curve, s, centre);
    return { away, root: curve.getPointAt(s).addScaledVector(away, width * .7) };
  };
  // one hair from a root: arches out towards the viewer, then curves away, back and outward from the eye. No sideways bend
  const sweep = (root, dir, len) => [root,
    root.clone().addScaledVector(dir, len * .14).add(V(0, 0, len * .42)),
    root.clone().addScaledVector(dir, len * .66).add(V(0, 0, len * .62)),
    root.clone().addScaledVector(dir, len * 1.02).add(V(0, 0, len * .06))];
  const hair = (pts, thick) => cord(new THREE.CubicBezierCurve3(...pts), 10, thick, 5, f => 1 - .96 * f ** 1.3);
  const aim = (s, seed) => {
    const { away, root } = at(s);
    // 0 at the inner corner, 1 at the outer one
    const side = THREE.MathUtils.clamp((root.x - centre.x) * outer / (size * 1.6 || 1) + .5, 0, 1);
    const radial = root.clone().sub(centre).setZ(0).normalize(); // fanned evenly out from the eye
    const open = away.clone().lerp(radial, .55).normalize();
    const dir = open.lerp(V(radial.x * .8, -1, 0).normalize(), k).normalize(); // shut, they hang down, still spread
    return { dir, side, len: long * (.55 + .6 * side ** 1.3) * (.9 + .2 * chance(seed, 2)) };
  };
  const step = .9 / count;
  for (let n = 0; n < count; n++) {
    const s = .05 + step * (n + .5), tip = aim(s, n), main = sweep(at(s).root, tip.dir, tip.len);
    out.push(hair(main, width * .72));
    for (const off of [-.2, .2]) { // two more roots joining the same point make a wedge-shaped clump
      const { root } = at(THREE.MathUtils.clamp(s + off * step, 0, 1)), end = main[3];
      out.push(hair([root, root.clone().lerp(main[1], .8), main[2].clone().lerp(end, .15), end.clone().lerp(main[2], .12)], width * .52));
    }
    for (const off of [.5]) { // short fine hairs in the gap
      const t = THREE.MathUtils.clamp(s + off * step, 0, 1), fine = aim(t, n + off);
      out.push(hair(sweep(at(t).root, fine.dir, fine.len * .42), width * .22));
    }
  }
  return out;
}
// the painted ribbon itself: [dark line, teal band, mint edge]
function ribbon(curve, width, centre) {
  const taper = f => .35 + .65 * Math.sin(Math.PI * Math.min(.94, Math.max(.06, f))) ** .5;
  const shifted = by => new THREE.CatmullRomCurve3(Array.from({ length: N }, (_, i) => { const s = i / (N - 1); return curve.getPointAt(s).addScaledVector(outwards(curve, s, centre), by * taper(s)); }), false, 'centripetal');
  return [cord(shifted(-width * .9), N * 2, width * .55, 8, taper), cord(curve, N * 2, width, 10, taper), cord(shifted(width * .95), N * 2, width * .42, 8, taper)];
}
const COLOURS = ['#6f6668', '#c9c6bd', '#mint', '#e6f4f0', '#7d6f74']; // line, lid, edge, lashes, flesh behind

function mesh(parent, geometry, color) {
  const m = new THREE.Mesh(geometry, clay(color));
  m.castShadow = m.receiveShadow = true;
  parent.add(m);
  return m;
}

// one edge of one lid at one moment (k: 0 open, 1 shut)
function lid(rim, meet, k, { upper, r, width, size, centre, outer }) {
  const moved = rim.map((p, i) => over(p.clone().lerp(meet[i], k), r));
  const skin = surface(Array.from({ length: ROWS + 1 }, (_, j) => rim.map((p, i) => over(p.clone().lerp(moved[i], j / ROWS), r))));
  const edge = new THREE.CatmullRomCurve3(moved, false, 'centripetal');
  const [line, band, mint] = ribbon(edge, width, centre);
  return [line, mergeGeometries([band, skin]), mint, mergeGeometries(fringe(edge, new THREE.CatmullRomCurve3(rim, false, 'centripetal'), { upper, size, width, centre, outer, k }))];
}

// top, bottom: the two traced edges, in the eye's own space; the eyeball has radius size at the origin
export function eyelids(parent, top, bottom, { size, outer }) {
  const r = size * 1.1, width = Math.min(.1, .03 + size * .06), centre = V();
  const [up, down] = [top, bottom].map(pts => smooth(pts).map(p => over(p, r)));
  const a = up[0], b = up[N - 1], chord = a.clone().add(b).multiplyScalar(.5);
  // where the lids meet: corner to corner, sagging across the lower middle of the eye
  const meet = Array.from({ length: N }, (_, i) => {
    const s = i / (N - 1), w = Math.sin(Math.PI * s), p = a.clone().lerp(b, s);
    p.x += (centre.x - chord.x) * w; p.y += (centre.y - size * .25 - chord.y) * w;
    return over(p, r);
  });
  const states = [0, .5, 1].map(k => {
    const parts = [up, down].map((rim, i) => lid(rim, meet, k, { upper: i === 0, r, width, size, centre, outer }));
    return [0, 1, 2, 3].map(j => mergeGeometries(parts.map(p => p[j])));
  });
  // dark flesh tucked between the ribbon and the back of the eyeball
  const loop = [...up, ...down.slice().reverse()];
  mesh(parent, surface([loop, loop.map(p => V(p.x * .45, p.y * .45, -size * .55))]), COLOURS[4]);
  return [0, 1, 2, 3].map(j => {
    const g = states[0][j];
    for (const name of ['position', 'normal']) g.morphAttributes[name] = [states[1][j].attributes[name], states[2][j].attributes[name]];
    return mesh(parent, g, COLOURS[j]);
  });
}

// a painted teal edge with no eye behind it
export function trim(parent, pts, centre, outer) {
  const curve = new THREE.CatmullRomCurve3(pts, false, 'centripetal'), width = .07;
  const [line, band, mint] = ribbon(curve, width, centre);
  [line, band, mint].forEach((g, j) => mesh(parent, g, COLOURS[j]));
  mesh(parent, mergeGeometries(fringe(curve, curve, { upper: true, size: .6, width, centre, outer, k: 0 })), COLOURS[3]);
}

// shut: 0 open, 1 closed
export function close(meshes, shut) {
  for (const m of meshes) { m.morphTargetInfluences[0] = shut < .5 ? shut * 2 : 2 - shut * 2; m.morphTargetInfluences[1] = shut < .5 ? 0 : shut * 2 - 1; }
}
