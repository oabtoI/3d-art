// Solves each monitor's pose from its corners in the painting (pixels, 1642 x 1368). Run: node fit.mjs > js/monitors.js
// front: top-left, top-right, bottom-right, bottom-left. back: how far the back of the casing is shifted, in pixels. D: distance from the eye. Last, if given: how deep the casing is.
const K = 2 * Math.tan(25 * Math.PI / 180) / 1368;
const IN = {
  closedEye: [[158,165],[338,226],[303,385],[122,335],[-48,28],6.6], topEye: [[462,130],[738,122],[702,318],[497,325],[28,-40],6.4],
  price: [[322,405],[487,435],[428,573],[255,540],[-35,-75],6.0], giantEye: [[20,480],[355,640],[282,918],[50,895],[16,-30],5.1,.85],
  midEye: [[443,580],[685,592],[655,772],[468,730],[10,-55],6.2], lipsEyes: [[797,328],[917,408],[868,531],[757,452],[-60,12],6.5],
  sayHello: [[755,634],[893,599],[872,692],[722,752],[-50,-45],6.7], topLips: [[1000,96],[1237,92],[1187,291],[1002,264],[30,-28],7.2],
  cornerBlank: [[1296,72],[1425,60],[1455,120],[1340,170],[-10,30],5.8], rightEye: [[1160,345],[1440,205],[1492,462],[1238,552],[-25,-55],5.6],
  sideBlank: [[1116,505],[1236,575],[1256,735],[1108,665],[10,-8],7.0], dollar: [[1215,595],[1338,560],[1338,704],[1254,704],[5,-42],6.4],
  forSale: [[1350,520],[1890,612],[1868,1096],[1412,990],[-22,-16],5.5,.8], lowBlank: [[1330,915],[1560,985],[1515,1142],[1345,1090],[-14,-25],5.7],
  flatRight: [[1360,1097],[1500,1128],[1450,1186],[1226,1172],[0,28],5.6], flatMid: [[1075,1200],[1245,1228],[1175,1318],[962,1300],[15,35],5.3],
  lowLips: [[88,1062],[258,985],[374,1130],[190,1237],[10,35],5.2], smallBlank: [[335,1045],[482,1085],[440,1145],[370,1138],[4,35],6.3],
  archBlank: [[489,1087],[660,1051],[650,1188],[427,1230],[20,22],5.5], hand: [[515,905],[752,858],[768,1022],[545,1060],[-55,10],6.0],
  diamond: [[318,985],[435,920],[482,975],[385,1040],[-5,12],6.8],
};
const rot = ([a, b, c]) => { const [A, B, C, D, E, F] = [Math.cos(a), Math.sin(a), Math.cos(b), Math.sin(b), Math.cos(c), Math.sin(c)]; // XYZ euler, like three.js
  return [[C * E, -C * F, D], [A * F + B * E * D, A * E - B * F * D, -B * C], [B * F - A * E * D, B * E + A * F * D, A * C]]; };
function project(p, D) {
  const R = rot(p), W = Math.exp(p[5]), H = Math.exp(p[6]), Z = Math.exp(p[7]), c = [(p[3] - 821) * K * D, (684 - p[4]) * K * D, -D];
  const at = (x, y, z) => { const q = R.map((r, i) => r[0] * x + r[1] * y + r[2] * z + c[i]); return [821 - q[0] / q[2] / K, 684 + q[1] / q[2] / K]; };
  return { f: [at(-W / 2, H / 2, 0), at(W / 2, H / 2, 0), at(W / 2, -H / 2, 0), at(-W / 2, -H / 2, 0)], o: at(0, 0, 0), b: at(0, 0, -Z), n: R[2][2], W, H, Z };
}
function solve(d) {
  const D = d[5], C = [0, 1].map(k => (d[0][k] + d[1][k] + d[2][k] + d[3][k]) / 4), len = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]) * K * D;
  const w0 = (len(d[0], d[1]) + len(d[3], d[2])) / 2, h0 = (len(d[0], d[3]) + len(d[1], d[2])) / 2, rz = -Math.atan2(d[1][1] - d[0][1] + d[2][1] - d[3][1], d[1][0] - d[0][0] + d[2][0] - d[3][0]);
  const res = p => { const q = project(p, D), r = []; q.f.forEach((c, i) => r.push(c[0] - d[i][0], c[1] - d[i][1])); r.push((q.b[0] - q.o[0] - d[4][0]) * .9, (q.b[1] - q.o[1] - d[4][1]) * .9);
    r.push(d[6] ? 200 * Math.log(q.Z / d[6]) : 45 * Math.log(q.Z / (.75 * Math.sqrt(q.W * q.H))), 45 * Math.log(q.W / q.H / (w0 / h0)), 14 * p[0], 14 * p[1], Math.max(0, .75 - q.n) * 400); return r; };
  let best = null;
  for (const a of [-.9, -.4, .4, .9]) for (const b of [-.8, -.3, .3, .8]) {
    let p = [a, b, rz, C[0], C[1], Math.log(w0), Math.log(h0), Math.log(.7 * Math.sqrt(w0 * h0))], r = res(p), e = r.reduce((s, v) => s + v * v, 0), lam = 1;
    for (let it = 0; it < 150; it++) {
      const n = p.length, J = p.map((_, i) => { const q = [...p], s = i === 3 || i === 4 ? .01 : 1e-5; q[i] += s; return res(q).map((v, k) => (v - r[k]) / s); });
      const M = J.map((Ji, i) => [...J.map((Jj, j) => Ji.reduce((s, v, k) => s + v * Jj[k], 0) * (i === j ? 1 + lam : 1)), -Ji.reduce((s, v, k) => s + v * r[k], 0)]);
      for (let i = 0; i < n; i++) { let m = i; for (let j = i; j < n; j++) if (Math.abs(M[j][i]) > Math.abs(M[m][i])) m = j; [M[i], M[m]] = [M[m], M[i]]; if (Math.abs(M[i][i]) < 1e-12) M[i][i] = 1e-12; for (let j = 0; j < n; j++) if (j !== i) { const f = M[j][i] / M[i][i]; for (let k = i; k <= n; k++) M[j][k] -= f * M[i][k]; } }
      const q = p.map((v, i) => v + M[i][n] / M[i][i]), rq = res(q), eq = rq.reduce((s, v) => s + v * v, 0);
      if (eq < e) { p = q; r = rq; e = eq; lam = Math.max(1e-6, lam * .4); } else lam = Math.min(1e8, lam * 3);
    }
    if (Number.isFinite(e) && (!best || e < best.e)) best = { p, e };
  }
  const q = project(best.p, D); return { q, p: best.p, err: q.f.map((c, i) => Math.hypot(c[0] - d[i][0], c[1] - d[i][1])) };
}
const out = {};
for (const [k, d] of Object.entries(IN)) {
  const { q, p, err } = solve(d), n = v => +v.toFixed(4);
  out[k] = { pos: [(p[3] - 821) * K * d[5], (684 - p[4]) * K * d[5], -d[5]].map(n), rot: p.slice(0, 3).map(n), w: n(q.W), h: n(q.H), d: n(q.Z), corners: d.slice(0, 4) };
  console.error(k.padEnd(12), 'corner error px', err.map(v => v.toFixed(0)).join(' '), ' tilt°', p.slice(0, 3).map(v => (v * 57.3).toFixed(0)).join(' '), ' w,h,d', q.W.toFixed(2), q.H.toFixed(2), q.Z.toFixed(2));
}
console.log('// Made by fit.mjs from the corners in the painting. Edit the corners there, not here.\nexport const MONITORS = ' + JSON.stringify(out, null, 1).replace(/\n {3,}/g, ' ').replace(/\n  \]/g, ']') + ';');
