// The monitors: tapered casing, raised frame, bulging glass, and eyes, lips, a nose, a hand and words pushed out of the glass.
import * as THREE from 'three';
import { MONITORS } from './monitors.js';
import { LETTERS } from './lettering.js';
import { V, px, M, add, loft, scene3d } from './shapes.js';
import { flesh, mixIn, skin } from './figure.js';
import { keep } from './saved.js';

const { sin, cos, abs, max, min, pow, hypot, exp, sqrt, PI } = Math;
const step = (a, b, x) => { const t = min(1, max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const made = {};

// Every set is a true rectangle, wider than tall like a real television: [width, height, and how far its middle sits right / up of the painted middle]
const SIZE = { closedEye: [1, .78, .07], topEye: [1.14, .86], price: [.84, .67, .04], giantEye: [1.44, 1.2, -.05, .06], midEye: [1, .78], lipsEyes: [.84, .66, .03], sayHello: [.82, .6], topLips: [1.12, .86], cornerBlank: [.5, .37], sideBlank: [.92, .7], rightEye: [1.32, 1, -.09], dollar: [.72, .58], forSale: [2.04, 1.8, .03, .1], lowBlank: [.82, .62], flatRight: [.68, .52], flatMid: [.76, .58], lowLips: [.88, .68], smallBlank: [.52, .38], archBlank: [.82, .6], hand: [1.02, .72], diamond: [.56, .41] };
function monitor(name, { bulge = .16, frame = .1, taper = .8, lie, relief } = {}) {
  const m = MONITORS[name], g = new THREE.Group(); g.position.set(...m.pos); g.rotation.set(...(lie ?? m.rot)); scene3d.add(g); g.updateMatrixWorld(true);
  const inv = g.matrixWorld.clone().invert(), eye = V(0, 0, 0).applyMatrix4(inv), s = sqrt(m.w * m.h);
  const local = (u, v) => { const d = px(u, v, 1).applyMatrix4(inv).sub(eye); return eye.clone().addScaledVector(d, -eye.z / d.z); }; // painting pixel -> point on this monitor's face
  const [wide, tall, shiftX = 0, shiftY = 0] = SIZE[name], CURVE = .03; // all four sides swell by the same small amount, like the front of an old tube
  const warp = (x, y, z) => V(shiftX + x * (1 + CURVE * (1 - y * y)) * wide / 2, shiftY + y * (1 + CURVE * (1 - x * x)) * tall / 2, z);
  const mid = warp(0, 0, 0), mesh = (rings, mat, close) => { // rings of rounded squares, joined up
    const n = 64, pos = [], idx = []; for (const [k, z, r, sh = 1] of rings) for (let i = 0; i < n; i++) { const a = i / n * PI * 2 + PI / 4, c = cos(a), d = sin(a), e = pow(pow(abs(c), r) + pow(abs(d), r), -1 / r), p = warp(c * e * k, d * e * k, z); p.x = mid.x + (p.x - mid.x) * sh; p.y = mid.y + (p.y - mid.y) * sh; pos.push(p.x, p.y, p.z); }
    for (let j = 0; j < rings.length - 1; j++) for (let i = 0; i < n; i++) { const a = j * n + i, b = j * n + (i + 1) % n; idx.push(a, a + n, b, b, a + n, b + n); }
    if (close) { const j = (rings.length - 1) * n, c = pos.length / 3; pos.push(mid.x, mid.y, rings.at(-1)[1]); for (let i = 0; i < n; i++) idx.push(j + i, c, j + (i + 1) % n); }
    const q = new THREE.BufferGeometry(); q.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); q.setIndex(idx); const f = q.toNonIndexed(); f.computeVertexNormals(); return add(creased(f), mat, g); };
  const inner = 1 - frame * 1.6, R = 14;
  mesh([[inner, -.03 * s, 9], [inner, .012 * s, 9], [.985, .012 * s, R], [1, 0, R], [1, -.12 * s, R], [.97, -.13 * s, R], [.96, -m.d * .45, R], [.96, -m.d, 8, taper]], M.case, true);
  const surf = (x, y) => bulge * s * (1 - pow(abs(x), 2.4)) * (1 - pow(abs(y), 2.4)) - .012 * s;
  // height of the glass at a local point, for things that stand on it
  const unwarp = p => { let x = 0, y = 0; for (let i = 0; i < 8; i++) { const q = warp(x * inner, y * inner, 0), e = .01, qx = warp((x + e) * inner, y * inner, 0).sub(q), qy = warp(x * inner, (y + e) * inner, 0).sub(q), dx = p.x - q.x, dy = p.y - q.y, det = qx.x * qy.y - qy.x * qx.y; x += e * (dx * qy.y - dy * qy.x) / det; y += e * (qx.x * dy - qx.y * dx) / det; } return [max(-1, min(1, x)), max(-1, min(1, y))]; };
  // the glass, with its relief. onGlass: painting pixel -> the spot on the bulging glass that is seen there
  const lifted = (u, v, lift) => { const d = px(u, v, 1).applyMatrix4(inv).sub(eye); let z = 0, p; for (let i = 0; i < 12; i++) { p = eye.clone().addScaledVector(d, (z - eye.z) / d.z); z = z * .4 + .6 * (surf(...unwarp(p)) + lift); } p.z = 0; return p; };
  const onGlass = (u, v) => lifted(u, v, relief ? relief.raise ?? .06 * s : 0); onGlass.lifted = lifted;
  const n = relief ? relief.grid ?? (relief.fine ? [230, 190] : [150, 126]) : [36, 30], geo = new THREE.PlaneGeometry(2, 2, ...n), P = geo.attributes.position, f = relief?.(onGlass, s, warp, inner), base = [];
  for (let i = 0; i < P.count; i++) { const x = P.getX(i), y = P.getY(i), e = pow(pow(abs(x), 9) + pow(abs(y), 9), 1 / 9), k = e > 1 ? 1 / e : 1, X = x * k, Y = y * k, p = warp(X * inner, Y * inner, 0); base.push([p.x, p.y, surf(X, Y), step(1, .93, max(abs(X), abs(Y)))]); }
  // the glass is shaped once at rest and once for each state it can move to (lids lower, lips apart, fingers up)
  const bake = k => { const pos = new Float32Array(P.count * 3), col = f?.tone && new Float32Array(P.count * 3), c = new THREE.Color('#d3d5d6');
    const [rise, shade] = f ? keep(f.tone ? ['15x1', '12x1'] : ['15x1'], () => [base.map(([x, y, , edge]) => f.h(x, y, k) * s * edge), f.tone && base.map(([x, y]) => f.tone(x, y, k))]) : [];
    base.forEach(([x, y, z], i) => { const j = i * 3; pos[j] = x; pos[j + 1] = y; pos[j + 2] = z + (f ? rise[i] : 0); if (col) { col[j] = c.r * shade[i]; col[j + 1] = c.g * shade[i]; col[j + 2] = c.b * shade[i]; } }); const t = new THREE.BufferGeometry(); t.setAttribute('position', new THREE.BufferAttribute(pos, 3)); t.setIndex(geo.index); t.computeVertexNormals(); if (col) t.setAttribute('color', new THREE.BufferAttribute(col, 3)); return t.attributes; };
  Object.assign(geo.attributes, bake(0)); if (f?.states) { const all = f.states.map(bake); geo.morphAttributes = { position: all.map(a => a.position), normal: all.map(a => a.normal), ...(f.tone && { color: all.map(a => a.color) }) }; }
  const glass = add(geo, f?.tone ? M.drawn : M.screen, g); glass.castShadow = !f?.tone; // the drawn reliefs are heavy and their own shadows barely show; their casings still cast
  const act = f?.states && { kind: f.kind, states: f.states, lashes: [] };
  const own = f?.extras?.(g, (p, k = 0) => surf(...unwarp(p)) + f.h(p.x, p.y, k) * s, s, act?.lashes); if (relief?.lit) glass.material = glass.material.clone();
  made[name] = { g, m, glass, act: own?.kind ? own : act, flicker: relief?.lit }; return g;
}
function creased(g) { // smooth where gentle, crisp on real edges
  const p = g.attributes.position, n = g.attributes.normal, map = new Map(), key = i => [p.getX(i), p.getY(i), p.getZ(i)].map(v => Math.round(v * 1e4)).join(), a = V(0, 0, 0), b = V(0, 0, 0), out = [];
  for (let i = 0; i < p.count; i++) { const k = key(i); map.has(k) ? map.get(k).push(i) : map.set(k, [i]); }
  for (let i = 0; i < p.count; i++) { a.fromBufferAttribute(n, i); const s = V(0, 0, 0); for (const j of map.get(key(i))) { b.fromBufferAttribute(n, j); if (a.dot(b) > .82) s.add(b); } s.normalize(); out.push(s.x, s.y, s.z); }
  g.setAttribute('normal', new THREE.Float32BufferAttribute(out, 3)); return g;
}

// An eye from painting pixels: corners, top and bottom of the opening, iris and pupil [u, v, radius]
const eye = ({ L, R, T, B, iris, pupil, lash = .5, lower = .22, upperOnly }) => (local, s) => {
  const l = local(...L), r = local(...R), c = l.clone().add(r).multiplyScalar(.5), ax = r.clone().sub(l), a = ax.length() / 2; ax.normalize(); const ny = V(-ax.y, ax.x, 0);
  const ht = local(...T).sub(c).dot(ny), hb = -local(...B).sub(c).dot(ny), rad = q => local(q[0] + q[2], q[1]).distanceTo(local(...q)), I = local(...iris), P = local(...pupil), ri = rad(iris), rp = rad(pupil), d = V(0, 0, 0);
  const curve = X => pow(max(0, 1 - X * X), .72);
  const sk = [T, B].map(q => { const e = local(...q).sub(c); return max(-1.2, min(1.2, e.dot(ax) / e.dot(ny))); });
  const SHUT = .8, lidLine = (X, K) => curve(X) * (ht * (1 - K) - hb * SHUT * K);
  const h = (x, y, K = 0) => { d.set(x, y, 0).sub(c); const Y = d.dot(ny), X = (d.dot(ax) - Y * (Y > 0 ? sk[0] : sk[1])) / a, k = curve(X), hh = (Y > 0 ? ht : hb), t = abs(X) < 1 ? abs(Y) / (hh * k + 1e-4) : 9, out = abs(X) < 1 ? (abs(Y) - hh * k) / a : hypot((abs(X) - 1), Y / a);
    if (t < 1 && K && Y > lidLine(X, K)) { const skin = .012 + .085 * sqrt(max(0, 1 - pow(abs(X), 2.5) * .8 - t * t * .3)), g = Y > 0 ? step(.6, 1, t) : 0; return skin * (1 - g) + .085 * g + .012 * step(.16, 0, (Y - lidLine(X, K)) / a); }
    if (t < 1) { const ball = .085 * sqrt(max(0, 1 - pow(abs(X), 2.5) * .8 - t * t * .3)), di = hypot(x - I.x, y - I.y), dp = hypot(x - P.x, y - P.y); return ball - .03 + .022 * step(ri, ri * .93, di) - .012 * exp(-pow((di - ri * .82) / (ri * .07), 2)) - .05 * step(rp, rp * .9, dp); }
    const w = Y > 0 ? .13 : .09; return .085 * exp(-pow(out / w, 2)) + (Y > 0 ? .035 * exp(-pow((out - .3) / .1, 2)) : 0); };
  const tone = (x, y, K = 0) => { d.set(x, y, 0).sub(c); const Y = d.dot(ny), X = (d.dot(ax) - Y * (Y > 0 ? sk[0] : sk[1])) / a; if (abs(X) >= 1 || (K && Y > lidLine(X, K)) || abs(Y) > (Y > 0 ? ht : hb) * curve(X)) return 1; return 1 - .45 * step(1.02, .97, hypot(x - I.x, y - I.y) / ri) - .35 * step(1.02, .96, hypot(x - P.x, y - P.y) / rp); };
  const extras = (g, z, s, moving) => { const hair = (X, up) => { const k = curve(X), b = c.clone().addScaledVector(ax, X * a).addScaledVector(ny, up ? ht * k : -hb * k).addScaledVector(ax, up ? ht * k * sk[0] : -hb * k * sk[1]), len = a * (up ? lash : lower) * (.75 + .25 * k); b.z = 0; b.z = z(b) + .005; const o = ny.clone().multiplyScalar(up ? 1 : -1).addScaledVector(ax, X * .75).normalize();
      const m = add(loft([V(0, 0, 0), V(0, 0, 0).addScaledVector(o, len * .5).add(V(0, 0, len * .5)), V(0, 0, 0).addScaledVector(o, len * .85).add(V(0, up ? len * .22 : 0, len * .62))], [.014 * s, .011 * s, .001], { seg: 10, sides: 7 }), M.case, g); m.position.copy(b);
      if (up) { const e = c.clone().addScaledVector(ax, X * a).addScaledVector(ny, -hb * SHUT * k).addScaledVector(ax, -hb * SHUT * k * sk[1]); e.z = 0; e.z = z(e, 1) + .004; const Y = lidLine(X, .7), half = c.clone().addScaledVector(ax, X * a + Y * sk[Y > 0 ? 0 : 1]).addScaledVector(ny, Y); half.z = 0; half.z = z(half, .7) + .006; moving.push({ mesh: m, open: b.clone(), half, at: .7, shut: e, axis: ax.clone(), turn: 1.9 }); } };
    for (let i = 0; i < 15; i++) hair(-.9 + 1.8 * i / 14, true); if (!upperOnly) for (let i = 0; i < 11; i++) hair(-.82 + 1.64 * i / 10, false); };
  return { h, tone, extras, kind: 'blink', states: [.35, .7, 1] };
};
const closed = ({ L, R, T, B }) => (local, s) => { // a shut lid: one smooth mound with a crease and lashes below it
  const l = local(...L), r = local(...R), c = l.clone().add(r).multiplyScalar(.5), ax = r.clone().sub(l), a = ax.length() / 2; ax.normalize(); const ny = V(-ax.y, ax.x, 0), ht = local(...T).sub(c).dot(ny), hb = -local(...B).sub(c).dot(ny), d = V(0, 0, 0);
  const line = X => -hb * (1 - X * X), top = X => ht * (1 - X * X);
  return { h: (x, y) => { d.set(x, y, 0).sub(c); const X = d.dot(ax) / a, Y = d.dot(ny); if (abs(X) >= 1) return 0; const t = (Y - line(X)) / (top(X) - line(X) + 1e-4), k = 1 - X * X; return (t > 0 && t < 1 ? .13 * sqrt(t * (1 - t)) * 2 * pow(k, .4) * (1.2 - .4 * t) : 0) + .04 * exp(-pow((t - 1.25) / .16, 2)) * k; },
    extras: (g, z, s) => { for (let i = 0; i < 13; i++) { const X = -.75 + 1.5 * i / 12, b = c.clone().addScaledVector(ax, X * a).addScaledVector(ny, line(X)); b.z = z(b) + .01; const o = ny.clone().multiplyScalar(-1).addScaledVector(ax, X * .6), n = a * .24; add(loft([b, b.clone().addScaledVector(o, n * .6).add(V(0, 0, n * .5)), b.clone().addScaledVector(o, n).add(V(0, 0, n * .9))], [.012 * s, .009 * s, .001], { seg: 8, sides: 6 }), M.case, g); } } };
};
// Painting pixels laid flat on the glass around one spot, so shapes keep their drawn proportions even on a steeply tilted screen
const flat = (local, s, u0, v0, lift) => { const L = (u, v) => local.lifted(u, v, lift), O = L(u0, v0), X = L(u0 + 10, v0).sub(O).divideScalar(10), Y = L(u0, v0 + 10).sub(O).divideScalar(10), det = X.x * Y.y - X.y * Y.x; return { one: sqrt(abs(det)) / s, at: (x, y) => { const a = x - O.x, b = y - O.y; return [(a * Y.y - b * Y.x) / det, (X.x * b - X.y * a) / det]; } }; };
// A mouth: middle, half width, tilt in degrees, height of the upper and lower lip. It can part, showing a dark gap
const lips = o => Object.assign(mouth(o), { grid: [200, 165] }), mouth = ({ mid, half, tilt = 0, up, low, full = .34 }) => (local, s) => {
  const { one, at } = flat(local, s, ...mid, .05 * s), C = cos(tilt * PI / 180), D = sin(tilt * PI / 180), A = half * full, bump = (x, m, r) => exp(-(((x - m) / r) ** 2));
  const read = (x, y, K) => { const [u, v] = at(x, y), X = (u * C + v * D) / half, Y = -(v * C - u * D), q = max(0, 1 - X * X), seam = up * (.1 * bump(abs(X), .36, .2) - .12 * bump(X, 0, .17) - .1 * X * X), gap = K * half * .3 * pow(q, .8);
    return { X, Y, q, a: seam + gap * .3, b: seam - gap * .7, top: up * pow(max(0, 1 - pow(abs(X), 1.7)), .95) * (1 - .2 * bump(X, 0, .13) + .05 * bump(abs(X), .24, .13)) + gap * .3, bot: -low * pow(q, .72) - gap * .7 }; };
  const h = (x, y, K = 0) => { const { X, Y, q, a, b, top, bot } = read(x, y, K); if (abs(X) > 1.9 || abs(Y) > half * 1.4) return 0;
    const rise = .3 * A * exp(-((X / 1.12) ** 2) * 1.3 - (Y / (1.35 * low)) ** 2), end = pow(q, .45); let v = 0; // the lips sit on a gentle swell
    if (q > 0) { if (Y > a && Y < top) { const t = (Y - a) / (top - a); v = .85 * pow(max(0, 1 - pow(t, 2)), .8) * (.3 + .7 * step(0, .34, t)); } else if (Y < b && Y > bot) { const t = (b - Y) / (b - bot); v = pow(max(0, 1 - pow(t, 2.3)), .8) * (.3 + .7 * step(0, .36, t)) * (1 - .06 * bump(X, 0, .1)); } else if (Y <= a && Y >= b && K) return (rise - .45 * A * step(0, .3, q)) * one; }
    return (rise + v * A * end) * one; };
  const shade = (x, y, K = 0) => { if (!K) return 1; const { q, Y, a, b } = read(x, y, K); return q > 0 && Y < a && Y > b ? 1 - .72 * step(0, 2.5, min(a - Y, Y - b)) : 1; };
  return { h, shade, tone: shade, kind: 'talk', states: [.5, 1] }; };
// An arm pushing out through the glass with its hand open. Built in painting pixels with height above the glass, then in the hand's own directions:
// a = the way it reaches, b = across the knuckles (little finger to index), c = out of the back of the hand
const reachingHand = ({ wrist, reach, across }) => (local, s) => {
  const unit = v => { const l = hypot(...v); return v.map(x => x / l); }, dot = (p, q) => p[0] * q[0] + p[1] * q[1] + p[2] * q[2], A = unit(reach), k = dot(across, A), Bx = unit(across.map((x, i) => x - k * A[i])), C = [A[1] * Bx[2] - A[2] * Bx[1], A[2] * Bx[0] - A[0] * Bx[2], A[0] * Bx[1] - A[1] * Bx[0]].map((x, i, l) => l[2] < 0 ? -x : x);
  const P = (a, b, c) => wrist.map((x, i) => x + a * A[i] + b * Bx[i] + c * C[i]), O = local(wrist[0], wrist[1]), X = local(wrist[0] + 10, wrist[1]).sub(O).divideScalar(10), Y = local(wrist[0], wrist[1] + 10).sub(O).divideScalar(10), det = X.x * Y.y - X.y * Y.x, one = sqrt(abs(det));
  const entry = P(-wrist[2] / A[2], 0, 0), E = local(entry[0], entry[1]);
  return { h: (x, y) => { const d = hypot(x - E.x, y - E.y) / one; return (7 * exp(-((d / 24) ** 2)) + 1.3 * exp(-(((d - 40) / 6) ** 2)) + .7 * exp(-(((d - 58) / 6) ** 2))) * one / s; }, // the glass swells and ripples where the arm comes through
    extras: (g, z) => {
      const tube = pts => flesh(pts.map(([a, b, c, r, w = r]) => [...P(a, b, c), r, w]), { step: 3 }), base = z(O);
      const roots = [[42, -17, -1], [47.5, -6, 1.5], [49.5, 5.5, 2], [46.5, 17, .5]], aim = [-.36, -.12, .06, .25], len = [41, 51, 55, 50], size = [5.2, 5.8, 6.1, 5.9];
      const fingers = roots.map(([a, b, c], i) => { const at = (t, up, r) => [a + len[i] * t * cos(aim[i]), b + len[i] * t * sin(aim[i]), c + up, size[i] * r]; return [at(-.12, -.5, 1.1), at(.05, .8, 1.08), at(.25, 1.6, .94), at(.44, 1.2, 1), at(.6, -.8, .88), at(.75, -3.6, .88), at(.9, -7.2, .78), at(1, -9.6, .66)]; });
      const thumb = [[8, 12, -4, 10.5], [21, 25, -7, 9], [33, 35, -8, 7.4], [43, 42, -7, 7.2], [52, 47, -5.5, 6.4], [60, 50, -5.5, 4.8]];
      const palm = roots.map(([a, b, c]) => tube([[-6, b * .45, 0, 9.5], [16, b * .7, 0, 9.5], [34, b * .92, .5, 8.6], [a, b, c, 7]])), heel = tube([[2, 9, -4, 10], [20, 17, -5, 9.5], [38, 15, -3, 7.5]]), arm = tube([[-54, 0, 0, 14.5], [-45, 0, 0, 14], [-20, 0, 0, 12.5], [-4, 0, 0, 11.5], [8, 0, 0, 11]]), F = fingers.map(tube), T = tube(thumb);
      const field = (u, v, w) => { let d = arm(u, v, w); for (const q of palm) d = mixIn(d, q(u, v, w), 7); d = mixIn(d, heel(u, v, w), 8); d = mixIn(d, T(u, v, w), 6); let f = 99; for (const q of F) f = mixIn(f, q(u, v, w), .7); return mixIn(d, f, 5); };
      const [idx, light, ...shapes] = keep(['whole', '10x4', ...Array(9).fill('15x3')], () => {
      const { points, idx } = skin(field, [552, 850, -44], [160, 150, 164], 1.25), q = V(0, 0, 0), line = p => new THREE.CatmullRomCurve3(p.map(([a, b, c]) => V(...P(a, b, c))), false, 'centripetal').getSpacedPoints(50), L = [...fingers.map(f => f.slice(1)), thumb].map(line), D = [...F, T];
      const info = points.map(p => { const d = D.map(f => f(...p)), near = min(...d), W = d.map(x => exp(-(x - near) / 1.2)), sum = W.reduce((a, b) => a + b); q.set(...p); return L.map((l, i) => { const share = W[i] / sum; if (share < .02) return [0, 0]; let best = 1e9, at = 0; for (let j = 0; j < 50; j++) { const m = l[j], n = l[j + 1], x = n.x - m.x, y = n.y - m.y, z = n.z - m.z, k = max(0, min(1, ((q.x - m.x) * x + (q.y - m.y) * y + (q.z - m.z) * z) / (x * x + y * y + z * z))), e = (m.x + k * x - q.x) ** 2 + (m.y + k * y - q.y) ** 2 + (m.z + k * z - q.z) ** 2; if (e < best) { best = e; at = (j + k) / 50; } } return [share, at]; }); });
      // states 1-4: a finger closes, little finger first; 5: the thumb closes; 6: the whole arm pushes further out; 7: it swings sideways; 8: the hand lifts at the wrist
      const shift = (K, p, i) => { const rel = p.map((x, j) => x - wrist[j]), a = dot(rel, A), out = step(-62, -5, a), hand = step(-14, 60, a) * max(0, a + 14) / 74;
        if (K === 6) return [15 * out, 0, 0]; if (K === 7) return [0, 9 * out * (.5 + .5 * hand), 0]; if (K === 8) return [-3 * hand * hand, 0, 17 * hand];
        const [share, t] = info[i][K - 1]; if (K === 5) { const e = share * step(.25, 1, t); return [3 * e, -15 * e, -9 * e]; } const l = len[K - 1] * share; return [-.8 * l * t * t, 0, -.66 * l * pow(t, 1.25)]; };
      const bake = K => { const pos = []; points.forEach((p, i) => { let [u, v, w] = p; if (K) { const [a, b, c] = shift(K, p, i); u += a * A[0] + b * Bx[0] + c * C[0]; v += a * A[1] + b * Bx[1] + c * C[1]; w += a * A[2] + b * Bx[2] + c * C[2]; } pos.push(O.x + X.x * (u - wrist[0]) + Y.x * (v - wrist[1]), O.y + X.y * (u - wrist[0]) + Y.y * (v - wrist[1]), base + w * one); }); return pos; };
      return [idx, info.flatMap(f => [1, 1, 1, min(1, .22 + f.reduce((a, [share, t]) => a + share * step(0, .7, t), 0) * .75)]), ...[0, 1, 2, 3, 4, 5, 6, 7, 8].map(bake)]; }); // the colour lets light through the fingers
      const [geo, ...rest] = shapes.map(pos => { const t = new THREE.BufferGeometry(); t.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); t.setIndex(new THREE.Uint32BufferAttribute(idx, 1)); t.computeVertexNormals(); return t; }), all = rest.map(t => t.attributes); geo.setAttribute('color', new THREE.Float32BufferAttribute(light, 4)); geo.morphAttributes = { position: all.map(a => a.position), normal: all.map(a => a.normal) };
      return { kind: 'reach', mesh: add(geo, M.hand, g) }; } }; };
// Raised brush strokes that follow the traced handwriting
const writing = name => Object.assign((local, s) => { const segs = [], bin = new Map(), G = .06 * s;
  for (const [r0, r1, pts] of LETTERS[name]) { const c = new THREE.CatmullRomCurve3(pts.map(p => V(p[0], p[1], 0)), false, 'centripetal'), n = max(4, pts.length * 5); let last; for (let i = 0; i <= n; i++) { const t = i / n, q = c.getPoint(t), r = r0 + (r1 - r0) * t, p = local(q.x, q.y); p.r = (local(q.x + r, q.y).distanceTo(p) + local(q.x, q.y + r).distanceTo(p)) / 2 * 1.12; if (last) segs.push([last, p]); last = p; } }
  segs.forEach(([a, b]) => { const m = max(a.r, b.r) * 1.3; for (let i = Math.floor((min(a.x, b.x) - m) / G); i <= (max(a.x, b.x) + m) / G; i++) for (let j = Math.floor((min(a.y, b.y) - m) / G); j <= (max(a.y, b.y) + m) / G; j++) { const k = i + ',' + j; bin.has(k) ? bin.get(k).push([a, b]) : bin.set(k, [[a, b]]); } });
  const ink = (x, y) => { let v = 0; for (const [a, b] of bin.get(Math.floor(x / G) + ',' + Math.floor(y / G)) ?? []) { const X = b.x - a.x, Y = b.y - a.y, t = min(1, max(0, ((x - a.x) * X + (y - a.y) * Y) / (X * X + Y * Y + 1e-12))), e = hypot(x - a.x - X * t, y - a.y - Y * t) / (a.r + (b.r - a.r) * t); v = max(v, step(1.15, .8, e)); } return v; };
  return { h: (x, y) => ink(x, y) * .014, tone: (x, y) => .5 + 1.3 * ink(x, y) }; }, { fine: true, raise: .008, lit: true });
// An eye whose opening is traced point by point, for the big one on the left
// A fuller row: one more lash between each pair, all a little longer, every second one shorter so the row looks natural
const fuller = row => row.flatMap((a, i) => { const long = ([r, p, ...rest], k) => [r, p, ...rest.map(q => q.map((x, j) => p[j] + (x - p[j]) * k))], b = row[i + 1]; return b ? [long(a, 1.18), long(a.map((x, j) => j ? x.map((y, k) => (y + b[j][k]) / 2) : (x + b[0]) * .44), 1.02)] : [long(a, 1.18)]; });
const tracedEye = ({ upper, lower, iris, pupil, lashes, rim = 26 }) => Object.assign((local, s) => {
  const smoothLine = p => new THREE.CatmullRomCurve3(p.map(q => V(q[0], q[1], 0)), false, 'centripetal').getPoints(50).map(q => local(q.x, q.y)), U = smoothLine(upper), D = smoothLine(lower), ring = [...U, ...D.slice(1, -1).reverse()], I = local(...iris), P = local(...pupil), rad = q => (local(q[0] + q[2], q[1]).distanceTo(local(q[0], q[1])) + local(q[0], q[1] + q[2]).distanceTo(local(q[0], q[1]))) / 2, ri = rad(iris), rp = rad(pupil), one = rad([iris[0], iris[1], 10]) / 10;
  const dist = (x, y) => { let d = 1e9, inside = false; for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) { const a = ring[j], b = ring[i], X = b.x - a.x, Y = b.y - a.y, t = min(1, max(0, ((x - a.x) * X + (y - a.y) * Y) / (X * X + Y * Y + 1e-12))); d = min(d, hypot(x - a.x - X * t, y - a.y - Y * t)); if (a.y > y !== b.y > y && x < X * (y - a.y) / Y + a.x) inside = !inside; } return (inside ? -d : d) / one; };
  const yOn = (line, x) => { for (let i = 1; i < line.length; i++) if ((line[i - 1].x - x) * (line[i].x - x) <= 0) { const t = (x - line[i - 1].x) / (line[i].x - line[i - 1].x || 1); return line[i - 1].y + (line[i].y - line[i - 1].y) * t; } return null; };
  const lidLine = (x, K) => { const a = yOn(U, x), b = yOn(D, x); return a === null || b === null ? -1e9 : a + (b - a) * K * .92; };
  const h = (x, y, K = 0) => { const d = dist(x, y); if (d <= 0 && K) { const l = lidLine(x, K); if (y > l) return .034 * step(-3, 8, d) + .062 * step(3, -46, d) + .01 * step(12, 0, (y - l) / one); } if (d > 0) return .034 * step(-3, 8, d) * (1 - .45 * step(rim * .6, rim * 1.1, d)) * (1 - step(rim * 1.5, rim * 3.4, d)); // the lid: a soft, broad band
    const e = hypot(x - I.x, y - I.y) / ri, p = hypot(x - P.x, y - P.y) / rp; return -.012 * step(0, -8, d) + .05 * sqrt(max(0, 1 - e * e * .45)) * step(0, -26, d) - .008 * step(1.02, .94, p); };
  const tone = (x, y, K = 0) => { const d = dist(x, y); if (K && d <= 0 && y > lidLine(x, K)) return 1; const e = hypot(x - I.x, y - I.y) / ri, p = hypot(x - P.x, y - P.y) / rp; return d > 0 ? .8 + .2 * step(rim * 1.3, rim * .8, d) : 1 - .5 * step(1.02, .97, e) - .32 * step(1.02, .97, p); };
  return { h, tone, kind: 'blink', states: [.25, .5, .75, 1], extras: (g, z, s, moving) => { for (const [r, ...pts] of lashes) { const q = pts.map((p, i) => { const b = local(...p); b.z = z(b) + (i ? .022 + .012 * i : .002) * s; return b; }); const root = q[0].clone(), m = add(loft(q.map(p => p.clone().sub(root)), [r * one, r * one * .7, .001], { seg: 14, sides: 8 }), M.lash, g); m.position.copy(root); if (pts[1][1] < pts[0][1]) { const e = V(root.x, lidLine(root.x, 1), 0); if (e.y < -1e8) e.y = root.y; e.z = z(e, 1) - .002 * s; const half = V(root.x, lidLine(root.x, .5), 0); if (half.y < -1e8) half.y = root.y; half.z = z(half, .5) + .002 * s; moving.push({ mesh: m, open: root, half, at: .5, shut: e, axis: V(1, 0, 0), turn: 2.1 }); } } } };
}, { raise: .03 });
// A nose in one piece: bridge, side planes, ball, wings, nostrils and the groove above the lip. Worked in painting pixels, turned slightly to the right
const nose = () => (local, s) => {
  const lift = .09 * s, O = local.lifted(1500, 790, lift), X = local.lifted(1510, 790, lift).sub(O).divideScalar(10), Y = local.lifted(1500, 800, lift).sub(O).divideScalar(10), det = X.x * Y.y - X.y * Y.x, one = sqrt(abs(det)) / s;
  const melt = (...l) => { let n = 0; for (const a of l) if (a > 0) n += a ** 4; return n ** .25; }, dome = (u, v, a, b, x, up, down, h) => { const q = 1 - ((u - a) / x) ** 2 - ((v - b) / (v < b ? up : down)) ** 2; return q > 0 ? h * pow(q, .6) : 0; }, bell = (u, v, a, b, x, y) => exp(-(((u - a) / x) ** 2) - ((v - b) / y) ** 2);
  const at = (x, y) => { const a = x - O.x, b = y - O.y; return [1500 + (a * Y.y - b * Y.x) / det, 790 + (X.x * b - X.y * a) / det]; };
  const holes = (u, v) => { const g = (a, b, t) => { const p = u - a, q = v - b, c = cos(t), d = sin(t); return exp(-pow(hypot((p * c + q * d) / 12.5, (q * c - p * d) / 6), 3)); }; return max(g(1484, 834, -.2), g(1532, 835, .2)); };
  const h = (x, y) => { const [u, v] = at(x, y); if (u < 1395 || u > 1615 || v < 680 || v > 915) return 0;
    const t = min(1, max(0, (v - 700) / 100)), mid = 1513 - 4 * t, under = step(850, 826, v), grow = step(690, 745, v);
    const e = (u - mid) / (u < mid ? 1 : .88), ridge = (24 + 36 * t) * exp(-pow(abs(e) / (15 + 9 * t), 2)), sides = (13 + 26 * t) * exp(-pow(abs(e) / (30 + 24 * t), 2.8)); // crest, and the planes sloping down to the cheeks
    let H = melt(melt(ridge, sides) * grow * under, dome(u, v, 1509, 808, 37, 62, 33, 62), // the ball of the nose, running up into the bridge
      dome(u, v, 1470, 814, 34, 40, 23, 37), dome(u, v, 1546, 815, 30, 38, 22, 34), // wings, tucked against it
      dome(u, v, 1508, 834, 12, 16, 13, 40)); H *= 1 - .8 * holes(u, v); // the strip between the nostrils, and the nostrils
    H += 5 * (bell(u, v, 1497, 868, 6, 17) + bell(u, v, 1523, 868, 6, 17)) + 6 * bell(u, v, 1512, 876, 48, 22); return H * one * step(1395, 1425, u) * step(1615, 1580, u) * step(915, 885, v); };
  return { h, shade: (x, y) => 1 - .62 * holes(...at(x, y)) }; };
const both = (...fs) => Object.assign((...a) => { const r = fs.map(f => f(...a)), t = r.find(f => f.tone && !f.shade)?.tone, k = r.filter(f => f.shade), m = r.find(f => f.states); return { kind: m?.kind, states: m?.states, tone: t && ((x, y, K = 0) => k.reduce((v, f) => v * f.shade(x, y, K), .5 + (t(x, y) - .34) * .75)), h: (x, y, K = 0) => r.reduce((v, f) => v + f.h(x, y, K), 0) }; }, { fine: true, raise: .008, lit: true });

export function buildMonitors() {
  monitor('closedEye', { bulge: .2, relief: closed({ L: [196, 262], R: [324, 312], T: [248, 246], B: [244, 312] }) });
  monitor('topEye', { relief: eye({ L: [530, 268], R: [698, 262], T: [612, 178], B: [612, 296], iris: [612, 247, 50], pupil: [613, 249, 31] }) });
  monitor('price', { bulge: .1, frame: .06, relief: writing('price') });
  monitor('giantEye', { bulge: .15, frame: .025, relief: tracedEye({ upper: [[58,800],[84,735],[118,680],[150,651],[180,650],[210,660],[240,682],[266,706],[288,734],[303,768],[304,790]], lower: [[58,800],[90,812],[125,822],[165,824],[205,816],[245,806],[280,801],[304,790]], iris: [212, 745, 78], pupil: [251, 758, 40],
    lashes: [[7, [160,656], [153,618], [164,564]], [7, [186,654], [176,628], [178,598]], [7, [208,662], [204,636], [212,604]], [6.5, [228,674], [226,648], [236,622]], [6, [246,690], [250,664], [262,642]], [5, [262,706], [272,684], [284,668]], [4, [276,722], [290,704], [302,694]], [3.4, [289,740], [304,728], [316,722]], [3, [299,760], [314,753], [325,750]], [2.4, [149,834], [148,843], [146,854]], [2.4, [116,829], [111,837], [104,846]], [2.2, [191,829], [192,837], [193,847]]] }) });
  monitor('midEye', { relief: eye({ L: [496, 690], R: [634, 690], T: [572, 622], B: [575, 720], iris: [578, 670, 38], pupil: [580, 670, 21] }) });
  monitor('lipsEyes', { bulge: .1, frame: .045, relief: writing('lipsEyes') });
  monitor('sayHello', { bulge: .1, frame: .05, relief: writing('sayHello') });
  monitor('topLips', { bulge: .1, frame: .07, relief: lips({ mid: [1090, 203], half: 67, tilt: 9, up: 42, low: 47, full: .4 }) });
  monitor('cornerBlank'); monitor('sideBlank', { bulge: .1 }); monitor('lowBlank', { bulge: .26 }); monitor('flatRight', { bulge: .1, lie: [-1.12, -.12, -.3] }); monitor('flatMid', { bulge: .16, lie: [-1.16, -.06, -.2] }); monitor('smallBlank', { bulge: .24 }); monitor('archBlank', { bulge: .26 }); monitor('diamond', { bulge: .1 });
  monitor('rightEye', { bulge: .2, frame: .07, relief: tracedEye({ rim: 15, upper: [[1212,503],[1214,465],[1222,425],[1240,383],[1262,364],[1300,355],[1338,351],[1358,357],[1370,372]], lower: [[1212,503],[1245,494],[1280,489],[1310,483],[1338,470],[1356,450],[1367,415],[1370,372]], iris: [1276, 430, 53], pupil: [1238, 456, 28],
    lashes: [...fuller([[3.6, [1212,458], [1197,456], [1184,452]], [3.8, [1215,432], [1200,428], [1188,421]], [4, [1222,408], [1209,401], [1200,391]], [4.2, [1240,376], [1239,357], [1234,340]], [4.2, [1264,363], [1267,346], [1266,330]], [4.4, [1288,357], [1294,339], [1294,321]], [4.4, [1313,354], [1321,336], [1322,316]], [4.2, [1337,351], [1347,337], [1351,320]], [3.8, [1356,356], [1368,344], [1375,328]]]), [2, [1262,491], [1262,499], [1260,506]], [2, [1288,488], [1290,496], [1290,503]], [2, [1315,481], [1320,489], [1323,495]], [1.8, [1340,468], [1347,474], [1352,479]]] }) });
  monitor('dollar', { bulge: .18, relief: writing('dollar') });
  monitor('forSale', { bulge: .1, frame: .05, relief: both(writing('forSale'), nose(), lips({ mid: [1519, 923], half: 70, tilt: -1.6, up: 31, low: 42 })) });
  monitor('lowLips', { bulge: .22, relief: lips({ mid: [215, 1123], half: 64, tilt: -26, up: 38, low: 42, full: .38 }) });
  monitor('hand', { bulge: .22, relief: reachingHand({ wrist: [632, 974, 19], reach: [.5, -.34, .8], across: [.3, .95, 0] }) });
  return made;
}
