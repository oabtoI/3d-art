// The body: one flowing surface, blended from forms traced off the painting. Units are painting pixels; w is depth towards the viewer.
import * as THREE from 'three';
import { V, px, K, M, add, loft, scene3d, W, H } from './shapes.js';
import { setJoints, moveBody } from './motion.js';
import { keep } from './saved.js';
export const F = 6.1;
const { hypot, max, min, exp, sqrt, abs } = Math;
export const mixIn = (a, b, k) => { const h = max(k - Math.abs(a - b), 0) / k; return min(a, b) - h * h * k * .25; };
const world = (u, v, w) => px(u, v, F - w * K * F);
const smoothed = p => { if (p.length < 3) return p; const out = []; for (let i = 0; i < p.length - 1; i++) { const a = p[max(0, i - 1)], b = p[i], c = p[i + 1], d = p[min(p.length - 1, i + 2)]; for (let j = 0; j < 4; j++) { const t = j / 4; out.push(b.map((_, k) => .5 * (2 * b[k] + (c[k] - a[k]) * t + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * t * t + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * t * t * t))); } } out.push(p.at(-1)); return out; };
const egg = (a, b, c, x, y, z) => (u, v, w) => { const p = (u - a) / x, q = (v - b) / y, s = (w - c) / z, k = hypot(p, q, s), g = hypot(p / x, q / y, s / z); return g < 1e-6 ? -min(x, y, z) : k * (k - 1) / g; };
// A limb or trunk with oval sections that flow into each other. Points: [u, v, w, half thickness seen from the side, half width across the body].
// The nearest section is a soft average of the samples around it, so the skin has no rings or joints. 'spine' presses a shallow furrow down the back.
export const flesh = (raw, { spine = 0, step = 9 } = {}) => {
  const path = smoothed(raw), P = []; let L = 0; for (let i = 1; i < path.length; i++) L += hypot(path[i][0] - path[i - 1][0], path[i][1] - path[i - 1][1], path[i][2] - path[i - 1][2]);
  const n = max(2, Math.ceil(L / step)), gap = L / n; let i = 1, acc = 0; for (let k = 0; k <= n; k++) { const want = k * gap; let seg; while ((seg = hypot(path[i][0] - path[i - 1][0], path[i][1] - path[i - 1][1], path[i][2] - path[i - 1][2])) + acc < want && i < path.length - 1) { acc += seg; i++; } const t = min(1, (want - acc) / (seg || 1)); P.push(path[i].map((b, m) => path[i - 1][m] + (b - path[i - 1][m]) * t)); }
  const T = P.map((_, k) => { const a = P[max(0, k - 1)], b = P[min(n, k + 1)], l = hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]); return [(b[0] - a[0]) / l, (b[1] - a[1]) / l, (b[2] - a[2]) / l]; }), S = 1 / (2 * (gap * 1.5) ** 2), R = P.map(p => max(p[3], p[4])), far = P.length, D = new Float64Array(far);
  return (u, v, w) => { let m = 1e12, near = 1e9; for (let k = 0; k < far; k++) { const p = P[k], d = D[k] = (u - p[0]) ** 2 + (v - p[1]) ** 2 + (w - p[2]) ** 2; if (d < m) m = d; const e = sqrt(d) - R[k]; if (e < near) near = e; } if (near > 40) return near;
    let W = 0, a = 0, b = 0, c = 0, r = 0, q = 0, x = 0, y = 0, z = 0; for (let k = 0; k < far; k++) { const e = (D[k] - m) * S; if (e > 14) continue; const g = exp(-e), p = P[k], t = T[k]; W += g; a += g * p[0]; b += g * p[1]; c += g * p[2]; r += g * p[3]; q += g * p[4]; x += g * t[0]; y += g * t[1]; z += g * t[2]; }
    a = u - a / W; b = v - b / W; c = w - c / W; r /= W; q /= W; const l = hypot(x, y, z); x /= l; y /= l; z /= l;
    // split the offset into across-the-body and the rest
    const f = 1 / sqrt(max(.05, 1 - z * z)), side = (c - z * (a * x + b * y + c * z)) * f, rest = sqrt(max(0, a * a + b * b + c * c - side * side)); if (spine && a * y - b * x > 0) r -= spine * exp(-side * side / 130);
    const A = rest / r, B = side / q, k = hypot(A, B), g = hypot(A / r, B / q); return g < 1e-6 ? -min(r, q) : k * (k - 1) / g; }; };
// Someone kneeling and folded forward at the hips, back arched, arms hanging. The trunk, near thigh, near arm and neck follow the painted outline;
// the other arm and leg are their partners, and the shins run back behind the broken wall.
const trunk = flesh([[812, 1012, 0, 54, 86], [838, 968, 0, 55, 92], [872, 926, 0, 50, 82], [914, 893, 0, 44, 68], [962, 868, 0, 45, 72], [1020, 851, 0, 54, 88], [1074, 853, 0, 54, 96], [1116, 878, 0, 44, 86], [1146, 912, 0, 37, 58]], { spine: 6 });
const seat = [egg(796, 1000, 45, 55, 58, 50), egg(796, 1000, -45, 55, 58, 50)], bust = [egg(1044, 890, 40, 50, 46, 44), egg(1044, 890, -40, 50, 46, 44)], blades = [egg(1086, 832, 52, 34, 24, 30), egg(1086, 832, -52, 34, 24, 30)];
const leg = (x, w) => { const thigh = flesh([[806 + x, 1016, w, 58, 50], [815 + x, 1080, w + 2, 69, 56], [832 + x, 1150, w + 3, 65, 53], [850 + x, 1220, w + 2, 54, 46], [864 + x, 1280, w, 45, 41], [868 + x, 1306, w, 40, 38]]), shin = flesh([[866 + x, 1306, w, 40, 38], [822 + x, 1322, w, 40, 37], [762 + x, 1318, w - 2, 42, 40], [700 + x, 1322, w - 4, 34, 33], [640 + x, 1332, w - 5, 24, 24], [596 + x, 1337, w - 5, 20, 21]]), foot = flesh([[604 + x, 1337, w - 5, 21, 21], [576 + x, 1336, w - 5, 23, 23], [540 + x, 1343, w - 4, 19, 27], [506 + x, 1350, w - 3, 13, 31], [486 + x, 1353, w - 3, 9, 29]]), toes = [-22, -10, 1, 12, 23].map((d, i) => egg(480 + x + abs(i - 3) * 3, 1354, w - 3 + d, 13, 7.5, i === 4 ? 8 : 6));
  return (u, v, q) => { let d = mixIn(thigh(u, v, q), shin(u, v, q), 16); if (u < 660 + x) { d = mixIn(d, foot(u, v, q), 10); for (const t of toes) d = mixIn(d, t(u, v, q), 4); } return d; }; };
const legs = [leg(0, 50), leg(38, -50)];
const arm = pts => flesh(pts.map(([u, v, w, r]) => [u, v, w, r, r * .95]));
const arms = [arm([[1118, 872, 92, 33], [1124, 900, 104, 36], [1122, 945, 110, 32], [1112, 995, 108, 28], [1094, 1040, 102, 23], [1087, 1078, 98, 25], [1085, 1120, 95, 22], [1085, 1158, 92, 17], [1085, 1182, 91, 15]]), arm([[1122, 872, -92, 33], [1136, 902, -106, 36], [1150, 946, -114, 32], [1160, 996, -114, 28], [1160, 1042, -108, 23], [1162, 1080, -104, 25], [1168, 1122, -100, 22], [1174, 1160, -97, 17], [1177, 1184, -96, 15]])];
const girdle = flesh([[1112, 872, -98, 34, 34], [1108, 862, -50, 38, 38], [1106, 860, 0, 38, 38], [1108, 862, 50, 38, 38], [1112, 872, 98, 34, 34]]);
const hand = (u, v, w, lean) => { const X = b => u + b[0] + lean * b[1], q = (r, ...p) => flesh(p.map(b => [X(b), v + b[1], w + b[2], b[3] ?? r, b[3] ?? r])), palm = flesh([[X([0, 0]), v, w, 13, 15], [X([1, 18]), v + 18, w, 12, 21], [X([3, 40]), v + 40, w, 10, 23], [X([4, 52]), v + 52, w, 8, 21]]);
  // fingers side by side across the hand, lightly curled towards the thighs
  const f = [[17, 32], [6, 38], [-6, 35], [-16, 27]].map(([z, l]) => q(6.4, [4, 46, z], [5, 50 + l * .45, z * 1.12, 6.2], [1, 50 + l * .95, z * 1.16, 5.5], [-6, 50 + l * 1.35, z * 1.12, 4.8])), thumb = q(7, [-2, 14, 13, 9], [-9, 32, 25, 8], [-13, 50, 28, 6.8], [-14, 62, 27, 5.6]);
  return (a, b, c) => { let d = palm(a, b, c); if (d > 80) return d; for (const g of f) d = mixIn(d, g(a, b, c), 4); return mixIn(d, thumb(a, b, c), 9); }; };
const hands = [hand(1085, 1180, 91, .02), hand(1177, 1182, -96, .08)];
// The neck and the lower half of a head, hanging; it is sliced level halfway up, just under the eyes, and hollow like the oval in the painting. Head measurements from its middle: n towards the crown, f towards the face, w across
const N = [.8, .6], B = [1227, 1011], at = (n, f, w, ...r) => [B[0] + n * N[0] - f * N[1], B[1] + n * N[1] + f * N[0], w, ...r], inHead = (u, v) => { const a = u - B[0], b = v - B[1]; return [a * N[0] + b * N[1], b * N[0] - a * N[1]]; };
const neck = flesh([[1128, 890, 0, 38, 50], [1156, 916, 0, 35, 41], [1180, 943, 0, 31, 34], [1204, 972, 0, 30, 33]]);
const lump = (n, f, w, x, y, z) => (a, b, c) => { const p = (a - n) / x, q = (b - f) / y, s = (c - w) / z, k = hypot(p, q, s), g = hypot(p / x, q / y, s / z); return g < 1e-6 ? -min(x, y, z) : k * (k - 1) / g; }, pair = (n, f, w, ...r) => { const a = lump(n, f, 0, ...r); return (x, y, z) => a(x, y, abs(z) - w); };
const cranium = lump(20, -15, 0, 58, 61, 51), face = lump(-20, 13, 0, 58, 44, 41), cheek = pair(-13, 33, 25, 15, 17, 15), muzzle = lump(-41, 40, 0, 18, 17, 22), chin = lump(-66, 41, 0, 12, 13, 15), lipTop = lump(-39, 56, 0, 4.4, 6.5, 14), lipLow = lump(-47, 54, 0, 5, 6.5, 12.5), wing = pair(-20, 56, 7.5, 6.5, 8, 6), ear = pair(-4, -9, 49, 17, 9.5, 5), shell = pair(-3, -7, 55, 9, 4.5, 3.5);
const jaw = flesh([at(-22, -10, 40, 12, 11), at(-45, 4, 35, 12, 11), at(-60, 26, 20, 12, 11), at(-65, 36, 0, 12, 12), at(-60, 26, -20, 12, 11), at(-45, 4, -35, 12, 11), at(-22, -10, -40, 12, 11)]), noseLine = flesh([at(10, 51, 0, 5.5, 6), at(-3, 57, 0, 6.5, 6), at(-14, 62, 0, 7, 7), at(-20, 63, 0, 7.5, 7.5)]);
function head(u, v, w) { const [n, f] = inHead(u, v); let d = mixIn(mixIn(cranium(n, f, w), occiput(n, f, w), 8), face(n, f, w), 20); if (d > 60) return d; d = mixIn(d, jaw(u, v, w), 14); d = mixIn(d, cheek(n, f, w), 16); d = mixIn(d, muzzle(n, f, w), 12); d = mixIn(d, chin(n, f, w), 10); 
  d = mixIn(d, noseLine(u, v, w), 7); d = mixIn(d, wing(n, f, w), 4); d = mixIn(d, mixIn(lipTop(n, f, w), lipLow(n, f, w), 1), 4); d = mixIn(d, ear(n, f, w), 3); return -mixIn(-d, shell(n, f, w), 3); }
const CUT = 2, hollow = lump(5, -8, 0, 36, 53, 40), occiput = lump(-2, -22, 0, 36, 53, 49); // the back of the skull is full enough to run straight up to the cut
export function body(u, v, w) {
  let d = trunk(u, v, w); if (u < 940) { d = mixIn(d, mixIn(seat[0](u, v, w), seat[1](u, v, w), 7), 26); } if (u > 940) { d = mixIn(d, mixIn(bust[0](u, v, w), bust[1](u, v, w), 24), 40); for (const b of blades) d = mixIn(d, b(u, v, w), 26); d = mixIn(d, girdle(u, v, w), 30); }
  if (v > 880) d = mixIn(d, mixIn(legs[0](u, v, w), legs[1](u, v, w), 5), 22);
  if (u > 1000) { for (let i = 0; i < 2; i++) { d = mixIn(d, arms[i](u, v, w), 14); if (v > 1140) d = mixIn(d, hands[i](u, v, w), 8); }
    if (u > 1090) { const [n, f] = inHead(u, v); let h = mixIn(neck(u, v, w), head(u, v, w), 9); h = -mixIn(-h, -(n - CUT), 5); h = -mixIn(-h, hollow(n, f, w), 5); d = mixIn(d, h, u < 1200 ? 24 : 1); } }
  return d;
}
// where the line of sight through a painting pixel first meets the body
export function touch(u, v) { let w = 190; for (let i = 0; i < 500 && w > -190; i++) { const d = body(u, v, w); if (d < .4) return w; w -= max(.4, d * .6); } return null; }
const slope = (u, v, w, e = 3.5) => [body(u + e, v, w) - body(u - e, v, w), body(u, v + e, w) - body(u, v - e, w), body(u, v, w + e) - body(u, v, w - e)];

// how much a point belongs to the near arm, the far arm and the head, for the motion
const fade = (a, b, x) => { const t = min(1, max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
export function partAt(u, v, w) { if (u < 1030) return [0, 0, 0]; const drop = fade(885, 985, v), a = [0, 1].map(i => drop ? drop * fade(16, 2, min(arms[i](u, v, w), v > 1130 ? hands[i](u, v, w) : 99)) : 0); return [...a, u > 1120 ? fade(-105, -50, inHead(u, v)[0]) * fade(16, 2, min(neck(u, v, w), head(u, v, w))) : 0]; }
export const skinPoint = world;

// Turns a solid described by its distance field into a surface: points, slopes and triangles. o = corner, n = steps each way, c = step size
export function skin(body, o, n, c) {
  const val = new Float32Array(n[0] * n[1] * n[2]), id = new Int32Array(val.length).fill(-1), I = (i, j, k) => i + n[0] * (j + n[1] * k), points = [], idx = [];
  // blocks far from the skin are filled with one value; only blocks near it are measured in full
  for (let k = 0; k < n[2]; k += 4) for (let j = 0; j < n[1]; j += 4) for (let i = 0; i < n[0]; i += 4) { const m = body(o[0] + (i + 1.5) * c, o[1] + (j + 1.5) * c, o[2] + (k + 1.5) * c), far = Math.abs(m) > c * 7;
    for (let z = k; z < min(k + 4, n[2]); z++) for (let y = j; y < min(j + 4, n[1]); y++) for (let x = i; x < min(i + 4, n[0]); x++) val[I(x, y, z)] = far ? m : body(o[0] + x * c, o[1] + y * c, o[2] + z * c); }
  for (let k = 0; k < n[2] - 1; k++) for (let j = 0; j < n[1] - 1; j++) for (let i = 0; i < n[0] - 1; i++) {
    if (abs(val[I(i, j, k)]) > c * 4) continue; let m = 0, x = 0, y = 0, z = 0; const q = (a, b, e) => val[I(i + a, j + b, k + e)];
    for (let a = 0; a < 2; a++) for (let b = 0; b < 2; b++) for (const [p, r, X, Y, Z, ax] of [[q(0, a, b), q(1, a, b), 0, a, b, 0], [q(a, 0, b), q(a, 1, b), a, 0, b, 1], [q(a, b, 0), q(a, b, 1), a, b, 0, 2]]) if (p < 0 !== r < 0) { const t = p / (p - r); x += X + (ax === 0 ? t : 0); y += Y + (ax === 1 ? t : 0); z += Z + (ax === 2 ? t : 0); m++; }
    if (!m) continue; id[I(i, j, k)] = points.length; const u = o[0] + (i + x / m) * c, v = o[1] + (j + y / m) * c, w = o[2] + (k + z / m) * c; points.push([u, v, w]); }
  const quad = (a, b, d, e, f) => { if (a < 0 || b < 0 || d < 0 || e < 0) return; f ? idx.push(a, b, d, a, d, e) : idx.push(a, d, b, a, e, d); };
  for (let k = 1; k < n[2] - 1; k++) for (let j = 1; j < n[1] - 1; j++) for (let i = 1; i < n[0] - 1; i++) { const s = val[I(i, j, k)] < 0;
    if (s !== val[I(i + 1, j, k)] < 0) quad(id[I(i, j - 1, k - 1)], id[I(i, j, k - 1)], id[I(i, j, k)], id[I(i, j - 1, k)], !s);
    if (s !== val[I(i, j + 1, k)] < 0) quad(id[I(i - 1, j, k - 1)], id[I(i, j, k - 1)], id[I(i, j, k)], id[I(i - 1, j, k)], s);
    if (s !== val[I(i, j, k + 1)] < 0) quad(id[I(i - 1, j - 1, k)], id[I(i, j - 1, k)], id[I(i, j, k)], id[I(i - 1, j, k)], !s); }
  return { points, idx };
}
export function buildFigure() {
  setJoints({ near: world(1118, 872, 92), far: world(1122, 872, -92), wrists: [world(1085, 1180, 91), world(1177, 1184, -96)], neck: world(1160, 918, 0), knee: world(0, 1290, 0).y, top: world(0, 900, 0).y, chest: world(1050, 865, 0) });
  const [pos, nor, par, col, idx] = keep(['15x3', '12x3', '8x3', '10x4', 'whole'], () => { const { points, idx } = skin(body, [452, 772, -170], [312, 228, 122], 2.8), pos = [], nor = [], par = [], col = [];
  for (const [u, v, w] of points) { const P = world(u, v, w), g = slope(u, v, w), G = V(g[0], -g[1], g[2]).normalize(); pos.push(P.x, P.y, P.z); nor.push(G.x, G.y, G.z); par.push(...partAt(u, v, w));
    // folds and hollows: step out from the skin and see how soon other skin is met
    const L = Math.hypot(...g); let shut = 0; for (const [d, k] of [[7, .3], [18, .4], [40, .45]]) shut += k * Math.max(0, 1 - body(u + g[0] / L * d, v + g[1] / L * d, w + g[2] / L * d) / d); const open = Math.max(.3, 1 - shut); 
    // how thin the body is here (fingers, wrists, feet): light shines through those parts. Kept in the colour's fourth number
    const deep = body(u - g[0] / L * 22, v - g[1] / L * 22, w - g[2] / L * 22), t = Math.min(1, Math.max(0, (deep + 20) / 20)); col.push(open * open, open, open, t * t * (3 - 2 * t)); }
    return [pos, nor, par, col, idx]; });
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 4)); g.setAttribute('part', new THREE.Float32BufferAttribute(par, 3)); g.setIndex(new THREE.Uint32BufferAttribute(idx, 1)); moveBody(add(g, M.body));
}
