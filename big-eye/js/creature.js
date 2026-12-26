import * as THREE from 'three';
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { TessellateModifier } from 'three/addons/modifiers/TessellateModifier.js';
import { beat, bend, flapShadow } from './flap.js';
import { eyelids, trim, TRACED, EDGES, close as blink } from './lids.js';
import { P, S, W, F, HORIZON, EYE, mesh, ball, tube, bar } from './common.js';

const RIM_DARK = '#887d7e', WING = '#9b8f8a', WING2 = '#aea29b', VEIN = '#6f6668', RIM = '#c9c6bd', WHITE = '#dedbd2', IRIS = '#6f7f80', PUPIL = '#26272b';

// every traced outline, so the flesh can swell between its edges
const outlines = [];
const tessellate = new TessellateModifier(.7, 6);
// how far a spot of the painting is pushed back (+) or swells forward (-): plump between the edges, folded out from the body
function relief(u, v) {
  let swell = 0;
  for (const o of outlines) {
    if (u < o.box[0] || u > o.box[1] || v < o.box[2] || v > o.box[3]) continue;
    let inside = false, near = 1e9;
    for (let i = 0, j = o.pts.length - 1; i < o.pts.length; j = i++) {
      const a = o.pts[i], b = o.pts[j];
      if ((a.y > v) !== (b.y > v) && u < (b.x - a.x) * (v - a.y) / (b.y - a.y) + a.x) inside = !inside;
      const dx = b.x - a.x, dy = b.y - a.y, k = Math.max(0, Math.min(1, ((u - a.x) * dx + (v - a.y) * dy) / (dx * dx + dy * dy || 1)));
      near = Math.min(near, Math.hypot(u - a.x - dx * k, v - a.y - dy * k));
    }
    if (inside) { const k = Math.min(1, near / 140); swell = Math.max(swell, Math.sqrt(k * (2 - k))); }
  }
  const fold = Math.sin(Math.atan2(v - 1030, u - 660) * 15) * THREE.MathUtils.smoothstep(Math.hypot(u - 660, v - 1030), 80, 420);
  return -1.25 * swell + .34 * fold;
}

// a thin slab with the traced outline, bowed gently back towards its tips
function slab(parent, pts, t, color, thick = .16, swells = true) {
  const shape = new THREE.Shape();
  const v = pts.map(([u, w]) => P(u, w, t));
  shape.moveTo(v[0].x, v[0].y);
  shape.splineThru(v.slice(1).concat(v[0]).map(p => new THREE.Vector2(p.x, p.y)));
  const around = new THREE.SplineCurve([...pts, pts[0]].map(([u, w]) => new THREE.Vector2(u, w))).getPoints(pts.length * 6), us = around.map(p => p.x), vs = around.map(p => p.y);
  if (swells) outlines.push({ pts: around, box: [Math.min(...us), Math.max(...us), Math.min(...vs), Math.max(...vs)] });
  let g = new THREE.ExtrudeGeometry(shape, { depth: thick, bevelEnabled: true, bevelSize: .06, bevelThickness: .06, bevelSegments: 2, curveSegments: 6 });
  g = tessellate.modify(g); g.deleteAttribute('normal'); g.deleteAttribute('uv'); g = mergeVertices(g, 1e-3);
  g.translate(0, 0, -t - thick);
  const a = g.attributes.position;
  for (let i = 0; i < a.count; i++) {
    const k = -a.getZ(i) / t;
    a.setXY(i, a.getX(i) * k, EYE + (a.getY(i) - EYE) * k);
  }
  g.computeVertexNormals();
  return mesh(g, color, parent);
}

// a rib that tapers from one end to the other
function rib(parent, pts, from, to, color) {
  const q = new THREE.CatmullRomCurve3(pts, false, 'centripetal').getPoints(14);
  for (let i = 0; i < 14; i++) {
    const r0 = from + (to - from) * i / 14, r1 = from + (to - from) * (i + 1) / 14;
    bar(parent, q[i], q[i + 1], r0, color, r1);
    ball(parent, q[i + 1], r1, r1, r1, color, 8);
  }
}

// far side of a wing piece: a ridge round the edge, spars fanning out from the body end, and side veins
function wingBack(parent, pts, t, thick) {
  const at = ([u, v], d = .1) => P(u, v, t + thick + d);
  const mid = pts.reduce((m, [u, v]) => [m[0] + u / pts.length, m[1] + v / pts.length], [0, 0]);
  const mix = (a, b, k) => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k];
  const far = p => Math.hypot(p[0] - 660, p[1] - 1030);
  mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map(p => at(mix(p, mid, .04), .02)), true, 'centripetal'), pts.length * 12, .12, 8, true), VEIN, parent);
  const base = mix(pts.reduce((a, b) => far(b) < far(a) ? b : a), mid, .15);
  for (const p of pts) {
    const tip = mix(p, mid, .12);
    if (Math.hypot(tip[0] - base[0], tip[1] - base[1]) < 90) continue;
    const bend = mix(mix(base, tip, .5), mid, .25);
    rib(parent, [at(base), at(bend, .16), at(tip, .04)], .14, .03, VEIN);
    for (const [k, side] of [[.35, 1], [.65, -1]]) {
      const a = mix(mix(base, bend, k), mix(bend, tip, k), k), along = [tip[0] - base[0], tip[1] - base[1]];
      const end = mix([a[0] + along[0] * .16 - side * along[1] * .14, a[1] + along[1] * .16 + side * along[0] * .14], mid, .1);
      rib(parent, [at(a), at(mix(a, end, .55), .12), at(end, .03)], .06, .015, RIM_DARK);
    }
  }
}

export function creature() {
  outlines.length = 0;
  const root = new THREE.Group(), left = new THREE.Group(), right = new THREE.Group(), eyes = [];
  const wing = (g, at) => { g.position.copy(at); root.add(g); const inner = new THREE.Group(); inner.position.copy(at).negate(); g.add(inner); return inner; };
  const L = wing(left, P(560, 1040, 19)), R = wing(right, P(770, 1030, 19));
  const vein = (parent, pts, t, r = .08) => tube(parent, pts.map(([u, v]) => P(u, v, t - .14)), r, VEIN);

  const wingPiece = (parent, pts, t, color) => { slab(parent, pts, t, color, .6); wingBack(parent, pts, t, .6); };
  // left wing
  wingPiece(L, [[-170, -90], [-20, -30], [110, 170], [185, 330], [120, 370], [-30, 330], [-150, 160]], 20.4, WING);
  wingPiece(L, [[180, 370], [300, 330], [430, 400], [520, 520], [440, 600], [330, 560], [230, 500]], 20.1, WING2);
  wingPiece(L, [[-250, 610], [-70, 690], [140, 720], [330, 700], [560, 790], [600, 960], [580, 1030], [420, 940], [190, 860], [-30, 850], [-190, 770]], 19.7, WING);
  wingPiece(L, [[-220, 920], [-70, 855], [150, 850], [290, 880], [250, 960], [80, 1010], [-70, 1070], [-200, 1040]], 20.2, WING2);
  wingPiece(L, [[540, 440], [640, 500], [650, 640], [620, 800], [600, 900], [540, 860], [520, 690]], 20.6, WING2);
  for (const l of [[[570, 990], [440, 830], [300, 750], [60, 760]], [[570, 1000], [400, 900], [200, 830], [30, 850]], [[570, 960], [590, 800], [570, 640], [560, 500]], [[460, 700], [380, 560], [260, 420]], [[0, 180], [90, 260], [150, 340]]]) vein(L, l, 19.7);
  // right wing
  wingPiece(R, [[720, 1040], [760, 870], [850, 690], [990, 560], [1010, 700], [960, 880], [860, 1010]], 19.4, WING2);
  wingPiece(R, [[730, 1070], [900, 930], [1080, 800], [1280, 775], [1470, 720], [1600, 760], [1550, 950], [1400, 1070], [1220, 1110], [1000, 1110], [820, 1100]], 19.8, WING);
  wingPiece(R, [[1200, 10], [1310, -130], [1500, -200], [1570, -50], [1520, 230], [1410, 420], [1290, 470], [1210, 380], [1260, 200]], 20.5, WING);
  wingPiece(R, [[1240, 700], [1390, 610], [1550, 520], [1590, 660], [1480, 870], [1280, 900]], 20.2, WING2);
  wingPiece(R, [[880, 640], [960, 470], [1060, 400], [1040, 620], [980, 760]], 20.7, WING);
  for (const l of [[[750, 1040], [860, 860], [960, 700], [1000, 590]], [[760, 1060], [950, 930], [1150, 850], [1360, 860]], [[780, 1080], [1000, 1050], [1200, 1040], [1360, 990]], [[1375, 40], [1280, 180], [1250, 330]]]) vein(R, l, 19.4);

  for (const [g, t, pts] of [
    [L, 20.4, [[110, 250], [-20, 130], [-130, -40]]], [L, 19.7, [[60, 760], [-80, 740], [-210, 650]]], [L, 20.2, [[60, 920], [-60, 955], [-180, 990]]],
    [R, 19.8, [[1360, 860], [1460, 800], [1560, 765]]], [R, 20.5, [[1300, 330], [1390, 120], [1500, -150]]], [R, 20.2, [[1300, 800], [1430, 700], [1540, 570]]]]) vein(g, pts, t, .07);

  // eye sockets: a slab in the traced outline, a pale rim round it, and lashes pointing outwards
  function socket(parent, pts, t) {
    slab(parent, pts, t, parent === L ? WING2 : WING, .55, false); // plain wing under the eye, no swelling of its own
    wingBack(parent, pts, t, .55);
  }
  socket(L, [[-60, 325], [20, 400], [110, 420], [200, 540], [170, 690], [50, 765], [-90, 740], [-170, 610], [-140, 450]], 19.3);
  socket(L, [[170, 370], [250, 330], [340, 370], [330, 450], [200, 440]], 19.6);
  socket(L, [[355, 640], [420, 540], [545, 515], [640, 540], [715, 610], [660, 690], [630, 780], [540, 825], [440, 790], [370, 720]], 19.1);
  socket(L, [[215, 650], [300, 620], [370, 670], [350, 730], [240, 740]], 19.2);
  socket(R, [[1125, 225], [1200, 330], [1310, 440], [1350, 580], [1270, 700], [1140, 730], [1020, 680], [920, 610], [990, 520], [1020, 400]], 18.9);
  socket(R, [[1145, 840], [1230, 850], [1260, 930], [1220, 1010], [1160, 1000], [1120, 920]], 19.2);
  socket(L, [[145, 1060], [175, 990], [260, 945], [315, 985], [300, 1100], [200, 1135], [155, 1150]], 18.5);
  socket(L, [[235, 1180], [300, 1100], [330, 1070], [385, 1130], [425, 1220], [400, 1300], [340, 1365], [285, 1300], [240, 1250]], 18);
  socket(R, [[850, 1150], [960, 1100], [1100, 1065], [1220, 1090], [1270, 1140], [1190, 1160], [1180, 1250], [1080, 1290], [940, 1270]], 18.3);

  // eyeballs: each one is its own group so it can turn to look
  function eye(parent, u, v, r, t, { squash = 1 } = {}) {
    const rad = S(r, t), g = new THREE.Group();
    g.position.copy(P(u, v, t)); g.position.z += rad * .15;
    const holder = new THREE.Group(); holder.position.copy(g.position); holder.scale.y = squash; g.position.set(0, 0, 0); holder.add(g); parent.add(holder);
    ball(g, new THREE.Vector3(), rad, rad, rad * .82, '#dedbd1', 40);
    const cap = (size, lift, color) => { const m = mesh(new THREE.SphereGeometry(1, 36, 12, 0, Math.PI * 2, 0, size), color, g); m.rotation.x = Math.PI / 2; m.scale.set(rad * lift, rad * .82 * lift, rad * lift); };
    cap(.55, 1.008, IRIS); cap(.25, 1.018, PUPIL);
    ball(g, new THREE.Vector3(-.2 * rad, .2 * rad, .83 * rad), rad * .08, rad * .08, rad * .04, '#ffffff', 10);
    const cup = mesh(new THREE.SphereGeometry(rad * 1.08, 32, 16, 0, Math.PI * 2, 0, Math.PI / 2), WING, holder);
    cup.rotation.x = -Math.PI / 2; cup.scale.y = .98;
    const dome = (a, b) => new THREE.Vector3(Math.cos(a) * Math.sin(b), Math.sin(a) * Math.sin(b), -.98 * Math.cos(b)).multiplyScalar(rad * 1.09);
    for (let i = 0; i < 7; i++) { const a = i / 7 * Math.PI * 2 + .3; rib(holder, [dome(a, .08), dome(a + .25, .8), dome(a + .1, 1.55)], rad * .075, rad * .025, VEIN); }
    ball(holder, dome(0, 0), rad * .14, rad * .14, rad * .1, VEIN, 12);
    eyes.push({ holder, g, rad, u, v, parent, pupil: g.children[2] });
  }
  eye(L, 10, 575, 122, 19.1); eye(L, 222, 290, 50, 19.4); eye(L, 530, 705, 122, 18.9); eye(L, 288, 688, 46, 19);
  eye(R, 1150, 578, 140, 18.7); eye(R, 1190, 910, 45, 19); eye(L, 165, 912, 58, 18.6); eye(L, 240, 1055, 66, 18.3);
  eye(L, 322, 1220, 80, 17.8); eye(R, 840, 1232, 56, 17.8); eye(R, 1045, 1178, 120, 18.1, { squash: .85 });

  // coiled orange body: rings threaded on one straight line, all square to it
  const head = P(418, 1103, 18), tail = P(560, 1222, 17), axis = tail.clone().sub(head);
  const facing = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), axis.clone().normalize());
  const thick = axis.length() / 6;
  [.68, .9, .9, .7].forEach((size, i) => {
    const m = mesh(new THREE.TorusGeometry(size - thick, thick * 1.04, 16, 48), '#b58f7c', root);
    m.position.copy(head).addScaledVector(axis, i / 3); m.quaternion.copy(facing); m.userData.straight = true;
  });
  bar(root, head, tail, .3, '#b58f7c').userData.straight = true;
  // glass bulb with the white coil inside
  const bulb = P(655, 1012, 18.6);
  const glass = new THREE.Mesh(new THREE.SphereGeometry(S(115, 18.6), 40, 28), new THREE.MeshStandardMaterial({ color: '#ffd4ea', emissive: '#7a2a58', transparent: true, opacity: .3, roughness: .12, depthWrite: false }));
  glass.position.copy(bulb); root.add(glass);
  [[590, 1040, 40], [625, 1025, 62], [663, 1010, 68], [700, 992, 58], [728, 975, 36]].forEach(([u, v, r]) => {
    const m = mesh(new THREE.TorusGeometry(S(r * .7, 18.6), S(19, 18.6), 12, 32), WHITE, root);
    m.position.copy(P(u, v, 18.6)); m.rotation.set(0, 1.15, .45);
  });
  bar(root, P(570, 1080, 18.5), P(610, 1045, 18.5), S(14, 18.5), VEIN);
  // leaf
  slab(R, [[715, 900], [745, 820], [830, 790], [870, 850], [820, 940], [730, 960]], 19.1, '#8f9486', .08);
  vein(R, [[725, 955], [780, 880], [850, 815]], 19.1, .04);
  slab(R, [[740, 1040], [830, 850], [950, 710], [990, 640], [970, 820], [870, 970]], 18.9, '#b2a199', .1);

  // stalks from the body up to the eyes
  const stalk = (parent, pts, r) => tube(parent, pts.map(([u, v, t]) => P(u, v, t)), r, '#8a7678');
  stalk(L, [[470, 1110, 18.6], [400, 960, 18.9], [330, 850, 19.2], [280, 900, 19], [180, 920, 18.9]], .2);
  stalk(L, [[440, 1120, 18.4], [330, 960, 18.6], [300, 860, 18.8], [295, 1000, 18.4], [325, 1160, 18.1]], .17);
  stalk(L, [[420, 1100, 18.8], [200, 790, 19.4], [60, 870, 19.6], [0, 950, 19.8]], .3);
  stalk(R, [[780, 1060, 18.9], [900, 1180, 18.5], [850, 1235, 18.2]], .24);
  stalk(R, [[760, 1040, 19], [960, 1000, 18.9], [1060, 1150, 18.5]], .3);

  // jointed legs, ending in curved claws
  const legs = [];
  for (const [t, pts] of [
    [16.4, [[440, 1220], [388, 1280], [380, 1340], [372, 1400], [318, 1425]]],
    [19.8, [[500, 1240], [478, 1310], [492, 1390], [440, 1440], [426, 1475]]],
    [16.8, [[560, 1200], [610, 1245], [690, 1355], [672, 1490], [645, 1555]]],
    [19.6, [[640, 1120], [815, 1135], [790, 1275], [805, 1395], [830, 1495], [822, 1530]]]]) {
    const q = pts.map(([u, v], i) => P(u, v, t - i * .1));
    const limb = new THREE.Group(), leg = wing(limb, q[0]);
    legs.push({ limb, inner: leg });
    const CHITIN = '#a8987a', JOINT = '#98706c', DARK = '#6f6668';
    const up = new THREE.Vector3(0, 1, 0), lean = (m, d) => m.quaternion.setFromUnitVectors(up, d.clone().normalize());
    // one hard-shelled segment: the profile says how thick it is along its length
    const shell = (a, b, r, profile) => {
      const d = b.clone().sub(a), m = mesh(new THREE.LatheGeometry(profile.map(([w, y]) => new THREE.Vector2(w * r, y * d.length())), 14), CHITIN, leg);
      m.position.copy(a); lean(m, d);
    };
    const THIGH = [[0, 0], [.5, .03], [1.25, .28], [1.15, .45], [.7, .75], [.42, .95], [0, 1]];
    const SHIN = [[0, 0], [.5, .04], [.68, .18], [.46, .55], [.52, .82], [.82, .94], [0, 1]];
    for (let i = 0; i < q.length - 2; i++) {
      const a = q[i], b = q[i + 1], d = b.clone().sub(a), along = d.clone().normalize(), across = new THREE.Vector3(-along.y, along.x, 0).normalize();
      shell(a, b, S(i === 0 ? 25 : 20, t), i === 0 ? THIGH : SHIN);
      // a small knuckle with a dark collar at each joint
      ball(leg, b, S(11, t), S(11, t), S(11, t), JOINT, 12);
      const collar = mesh(new THREE.TorusGeometry(S(10, t), S(3.5, t), 6, 16), DARK, leg);
      collar.position.copy(a).addScaledVector(d, .94); collar.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), along);
      // stiff spines raked back towards the foot
      for (let k = 0; k < (i === 0 ? 4 : 7); k++) {
        const side = k % 2 ? 1 : -1, from = a.clone().addScaledVector(d, .18 + .7 * k / (i === 0 ? 4 : 7)).addScaledVector(across, side * S(7, t));
        const tip = from.clone().addScaledVector(across, side * S(k % 3 ? 32 : 46, t)).addScaledVector(along, S(20, t));
        tip.z += S(k % 3 === 0 ? 14 : -4, t);
        bar(leg, from, tip, S(6, t), DARK, .002);
      }
    }
    // the foot: a run of little bead segments, ending in a pair of hooked claws
    const [a, b] = q.slice(-2), d = b.clone().sub(a), along = d.clone().normalize(), across = new THREE.Vector3(-along.y, along.x, 0).normalize();
    [.14, .39, .62, .83].forEach((k, i) => {
      const r = S(13 - i * 1.7, t), at = a.clone().addScaledVector(d, k), m = ball(leg, at, r, d.length() * .135, r, CHITIN, 12);
      lean(m, d);
      ball(leg, a.clone().addScaledVector(d, k + .12), r * .5, r * .5, r * .5, DARK, 8);
      for (const side of [-1, 1]) bar(leg, at, at.clone().addScaledVector(across, side * r * 2.1).addScaledVector(along, r * 1.4), S(4, t), DARK, .002);
    });
    for (const side of [-1, 1]) {
      const bend = b.clone().addScaledVector(along, S(22, t)).addScaledVector(across, side * S(17, t));
      const tip = bend.clone().addScaledVector(along, S(20, t)).addScaledVector(across, -side * S(6, t));
      tip.z += .12;
      bar(leg, b, bend, S(6, t), WHITE, S(4, t)); bar(leg, bend, tip, S(4, t), WHITE, .003);
    }
  }

  // Curve the wings forward round the viewer. Every point slides along its own line of sight
  // from the painting viewpoint, so the front view does not change.
  const eyePoint = new THREE.Vector3(0, EYE, 0);
  const near = p => {
    const t = -p.z, u = p.x / t * F + W / 2, v = HORIZON - (p.y - EYE) / t * F;
    const a = Math.min(1, Math.abs(u - 660) / 700), up = THREE.MathUtils.clamp((1000 - v) / 1000, 0, 1);
    return 1 - .34 * a ** 1.6 - .08 * up * a;
  };
  // the same idea for swelling and folds: slide along the line of sight, so nothing moves when seen from the front
  const full = p => { const t = -p.z; return 1 + relief(p.x / t * F + W / 2, HORIZON - (p.y - EYE) / t * F) / t; };
  root.updateMatrixWorld(true);
  const holders = new Set(eyes.map(e => e.holder)), parts = [];
  root.traverse(o => { if (o.isMesh && !o.userData.straight) { let q = o; while (q && !holders.has(q)) q = q.parent; if (!q) parts.push(o); } });
  const point = new THREE.Vector3();
  for (const m of parts) {
    const g = m.geometry.clone().applyMatrix4(m.matrixWorld), a = g.attributes.position;
    let q = m; while (q && q !== left && q !== right) q = q.parent;
    for (let i = 0; i < a.count; i++) { point.fromBufferAttribute(a, i); const k = near(point) * (q ? full(point) : 1); point.sub(eyePoint).multiplyScalar(k).add(eyePoint); a.setXYZ(i, point.x, point.y, point.z); }
    g.applyMatrix4(m.parent.matrixWorld.clone().invert());
    g.computeBoundingSphere();
    m.geometry = g; m.position.set(0, 0, 0); m.quaternion.identity(); m.scale.set(1, 1, 1);
  }
  for (const { holder } of eyes) {
    holder.getWorldPosition(point);
    const k = near(point) * full(point);
    holder.position.copy(point.sub(eyePoint).multiplyScalar(k).add(eyePoint).applyMatrix4(holder.parent.matrixWorld.clone().invert()));
    holder.scale.multiplyScalar(k);
  }

  // Bring each eyeball forward along its line of sight until nothing slices through it.
  root.updateMatrixWorld(true);
  const solid = [];
  root.traverse(o => { if (o.isMesh && !o.userData.edge && !o.material.transparent) { let q = o; while (q && !holders.has(q)) q = q.parent; if (!q) solid.push(o); } });
  const ray = new THREE.Raycaster(), spot = new THREE.Vector3();
  for (const { holder, rad } of eyes) {
    holder.getWorldPosition(point);
    const size = rad * holder.scale.x;
    let k = 1;
    for (let i = 0; i < 25; i++) {
      const a = i * 2.4, d = i ? Math.sqrt(i / 24) * size * .98 : 0;
      spot.set(point.x + Math.cos(a) * d, point.y + Math.sin(a) * d * holder.scale.y / holder.scale.x, point.z);
      const far = spot.distanceTo(eyePoint);
      ray.set(eyePoint, spot.clone().sub(eyePoint).normalize());
      const hit = ray.intersectObjects(solid, false)[0];
      if (hit) k = Math.min(k, (hit.distance - .12) / far);
    }
    k = Math.max(k, .8);
    holder.position.copy(point.sub(eyePoint).multiplyScalar(k).add(eyePoint).applyMatrix4(holder.parent.matrixWorld.clone().invert()));
    holder.scale.multiplyScalar(k);
  }

  // join the many small pieces that move together and share a colour, so it draws quickly
  function join(group) {
    const sets = new Map();
    for (const m of group.children.filter(o => o.isMesh && !o.material.transparent)) sets.set(m.material, [...(sets.get(m.material) ?? []), m]);
    for (const [material, list] of sets) {
      if (list.length < 2) continue;
      const geos = list.map(m => { m.updateMatrix(); const g = m.geometry.index ? m.geometry.toNonIndexed() : m.geometry.clone(); return g.applyMatrix4(m.matrix); });
      const one = new THREE.Mesh(mergeGeometries(geos), material);
      one.castShadow = one.receiveShadow = true;
      group.remove(...list); group.add(one);
    }
  }
  [root, L, R, ...legs.map(l => l.inner), ...holders].forEach(join);

  // eyelids and lashes, grown from each painted outline (an eye without an outline gets a small almond of its own)
  root.updateMatrixWorld(true);
  const warped = p => p.clone().sub(eyePoint).multiplyScalar(near(p) * full(p)).add(eyePoint);
  for (const e of eyes) {
    const traced = TRACED[e.u];
    if (!traced) { e.lids = []; continue; } // the eyes on bare stalks have none
    // lay the traced pixels on the painter's lines of sight at the eyeball's own depth
    const depth = -e.holder.getWorldPosition(new THREE.Vector3()).z - e.rad * e.holder.scale.x * .25;
    const [top, bottom] = traced.map(edge => edge.map(([u, v]) => e.holder.worldToLocal(P(u, v, depth))));
    e.lids = eyelids(e.holder, top, bottom, { size: e.rad, outer: e.u < 687 ? -1 : 1 });
  }
  for (const edge of EDGES) { // the painted edges with no eye
    const pts = edge.map(([u, v]) => L.worldToLocal(warped(P(u, v, 19.2))));
    trim(L, pts, L.worldToLocal(warped(P(330, 470, 19.2))), -1);
  }

  // mark which wing every surface belongs to, so it bends; eyeballs ride along whole
  for (const [group, side] of [[L, 1], [R, -1]]) for (const m of group.children.filter(o => o.isMesh)) {
    m.geometry.setAttribute('flap', new THREE.BufferAttribute(new Float32Array(m.geometry.attributes.position.count).fill(side), 1));
    m.customDepthMaterial = flapShadow; m.frustumCulled = false;
  }
  for (const e of eyes) { e.side = e.holder.parent === L ? 1 : -1; e.rest = e.holder.position.clone(); }

  // ---- movement ----
  const beds = P(345, 1600, 12), goal = new THREE.Vector3(), here = new THREE.Vector3(), aim = new THREE.Object3D();
  const heart = new THREE.Vector3(0, 8, -18), lunge = new THREE.Vector3(), reach = new THREE.Vector3();
  const wide = eyes[0].pupil.geometry, pin = new THREE.SphereGeometry(1, 36, 8, 0, Math.PI * 2, 0, .1);
  // the same "random" number for the same moment, so pausing holds still
  const roll = (a, b) => { const n = Math.sin(a * 91.7 + b * 47.3) * 43758.5453; return n - Math.floor(n); };
  // a sudden jerk that dies away, at uneven moments
  const spasm = (time, every, seed) => {
    const n = Math.floor(time / every), since = time - (n + .6 * roll(n, seed)) * every;
    return since > 0 ? Math.exp(-since * 7) * Math.sin(since * 38) : 0;
  };
  let close = false, seen = 0, noticed = 0, cycle = 0, swing = .3, stare = 1;
  function update(time, dt, viewer, walking) {
    // every so often it spots you: 8s searching the beds, then 8s fixed on you
    close = walking && time % 16 > 8;
    seen = close ? seen + dt : 0;
    // It sees you: the eyes snap round at once, the body holds dead still, then comes for you.
    const hunting = close && seen > .9, frozen = close && !hunting;
    noticed += ((hunting ? 1 : 0) - noticed) * Math.min(1, dt * (hunting ? 2.6 : 1.2));
    const calm = frozen ? 0 : 1, tremble = noticed * Math.sin(time * 47) * .05;

    // wings: a steady rolling beat, quicker and tighter when hunting, held half open while it freezes and stares
    cycle += dt * (.5 + noticed * .9);
    swing += ((frozen ? 0 : .34 - .08 * noticed) - swing) * Math.min(1, dt * (frozen ? 9 : 2));
    const jerk = spasm(time, 3.7, 1) * .09 * calm;
    beat.uFlapL.value.set(cycle, swing, .04 + .12 * noticed + jerk + tremble * .3);
    beat.uFlapR.value.set(cycle - .025, swing, .04 + .12 * noticed - spasm(time, 4.3, 2) * .09 * calm - tremble * .3);
    for (const e of eyes) e.holder.rotation.y = bend(e.side, e.rest, e.holder.position);

    // body: bobs, twitches, and lunges at you, stopping just short
    reach.copy(viewer).sub(heart);
    const gap = reach.length();
    reach.setLength(THREE.MathUtils.clamp(gap - 9, 0, 9)).y = THREE.MathUtils.clamp(reach.y, -2.2, 2);
    lunge.lerp(reach.multiplyScalar(noticed), Math.min(1, dt * 2.5));
    root.position.copy(lunge);
    // the body is lifted by each downstroke and sinks between them
    root.position.y += -.9 * swing * Math.cos(cycle * Math.PI * 2 - .5) + spasm(time, 5.1, 3) * .25 * calm + tremble;
    root.position.x += tremble * .7;
    // it shifts slowly from side to side about its own middle, showing its flanks
    root.rotation.y = walking ? .3 * Math.sin(time * .42) * (1 - noticed) : 0;
    root.position.add(reach.copy(heart).sub(here.copy(heart).applyAxisAngle(root.up, root.rotation.y)));

    // legs: single claws jerk and scrabble
    legs.forEach(({ limb }, i) => {
      limb.rotation.z = (spasm(time, 2.3 + i * .7, 10 + i) * .22 + noticed * Math.sin(time * 8 + i * 1.9) * .13) * calm;
      limb.rotation.x = (spasm(time, 3.1 + i * .5, 20 + i) * .18 - noticed * (.12 + .1 * Math.sin(time * 6 + i * 2.6))) * calm;
    });

    // eyes: each one darts about by itself; on sighting you they all lock on together, pupils shrunk to points
    root.updateMatrixWorld(true);
    // blinking: each eye in its own time, quick down and slower up. Once it has seen you it stares without blinking
    stare += ((close ? 0 : 1) - stare) * Math.min(1, dt * 12);
    eyes.forEach(({ lids }, i) => {
      const every = 2.2 + roll(i, 9) * 3.6, n = Math.floor(time / every), since = time - (n + .7 * roll(i, n)) * every;
      const shut = since < 0 || since > .36 ? 0 : since < .11 ? since / .11 : since < .16 ? 1 : 1 - (since - .16) / .2;
      blink(lids, THREE.MathUtils.smoothstep(shut, 0, 1) * stare);
    });
    eyes.forEach(({ holder, g, pupil }, i) => {
      holder.getWorldPosition(here);
      const slot = Math.floor(time / (.5 + roll(i, 5) * 1.8) + i * .37);
      if (close) goal.copy(viewer);
      else goal.set(beds.x + (roll(i, slot) - .5) * 16, beds.y + (roll(i + 30, slot) - .5) * 9, beds.z);
      // parent space of g is the holder; limit the turn so the iris stays in its socket
      const local = holder.worldToLocal(goal.clone()).normalize();
      const yaw = THREE.MathUtils.clamp(Math.atan2(local.x, local.z), -.6, .6), pitch = THREE.MathUtils.clamp(Math.asin(local.y), -.5, .5);
      // from the painting viewpoint the eyes look nearly straight out, as painted
      const k = walking ? 1 : .35, quiver = close ? .025 : 0;
      aim.rotation.set(-pitch * k + quiver * Math.sin(time * 31 + i * 5), yaw * k + quiver * Math.sin(time * 37 + i * 3), 0, 'YXZ');
      g.quaternion.slerp(aim.quaternion, Math.min(1, dt * (close ? 30 : 22)));
      pupil.geometry = close ? pin : wide;
    });
    return noticed;
  }
  return { root, update, eyes };
}
