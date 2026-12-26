import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { P, S, EYE, HORIZON, F, kit, raw, seeded, uTime, planes } from './common.js';
import { bulb, glass, bowl, HEART } from './bulb.js';

const POND = { x: 2.9, z: -10.3, rx: 1.9, rz: 1.4 };
const inPond = (x, z, grow = 1) => Math.hypot((x - POND.x) / POND.rx, (z - POND.z) / POND.rz) < grow;
// the lie of the garden: nearly level round the bulb, pond and painting viewpoint, rolling into hills beyond
export function heightAt(x, z) {
  const out = Math.hypot(Math.max(-8 - x, 0, x - 9), Math.max(-19 - z, 0, z - 1));
  const hills = 1.2 + 1.2 * Math.sin(x * .23 + 1.3) * Math.sin(z * .19 + .4) + .9 * Math.sin(x * .11 - z * .14) + .25 * Math.sin(x * .6) * Math.sin(z * .7);
  const far = THREE.MathUtils.smoothstep(Math.hypot(x, z + 12), 24, 52) * 4;
  const dry = THREE.MathUtils.smoothstep(Math.hypot((x - POND.x) / POND.rx, (z - POND.z) / POND.rz), 1.5, 2.1);
  const bumps = .03 * (1 + Math.sin(x * 2.1) * Math.sin(z * 1.7)) * dry;
  return bumps + THREE.MathUtils.smoothstep(out, 0, 7) * (Math.max(0, hills) + far);
}

const UP = new THREE.Vector3(0, 1, 0), VIEW = new THREE.Vector3(0, 0, 1);
const C = hex => new THREE.Color(hex);
const glsl = hex => `vec3(${C(hex).toArray().map(v => v.toFixed(4)).join()})`;

function dome(world, body) {
  return new THREE.Mesh(new THREE.SphereGeometry(150, 48, 32), raw(world, { side: THREE.BackSide, body }));
}
// sky of the left world: soft rings of light, like an aurora turning round a warm centre, with faint stars
const swirlSky = `vec3 d = normalize(vW - vec3(0., 2.6, 0.)), c = normalize(vec3(.06, -.055, -1.));
  float back = smoothstep(-.35, .45, d.z); d.z = -abs(d.z);
  float a = acos(clamp(dot(d, c), -1., 1.));
  vec3 rt = normalize(cross(c, vec3(0.,1.,0.))), up = cross(rt, c);
  float turn = atan(dot(d, up), dot(d, rt)) / 6.28318;
  float s1 = texture2D(uBrush, vec2(a*.7, turn + uTime*.004)).r, s2 = texture2D(uBrush, vec2(a*1.3 + .37, turn*2. - uTime*.006)).g;
  float r = a*2000. + (s1-.5)*420.;
  vec3 col = ${glsl('#fff4c0')};
  ${[[80, 420, '#f7cf55'], [330, 640, '#ee8a45'], [520, 790, '#c9485a'], [690, 930, '#6f8566'], [820, 1070, '#22878c'], [960, 1250, '#185b93'], [1100, 1550, '#1a2b4c'], [1450, 2300, '#0b1122']]
    .map(([a, b, h]) => `col = mix(col, ${glsl(h)}, smoothstep(${a}., ${b}., r));`).join('\n  ')}
  col *= .78 + .45*s2;
  col = mix(col, col.brg*.55 + col*.45, back);
  vec3 cell = floor(d*110.), f = fract(d*110.) - .5;
  float seed = fract(sin(dot(cell, vec3(12.99, 78.23, 37.72)))*43758.55);
  col += step(.985, seed) * smoothstep(.3, .05, length(f)) * (.5 + .4*sin(uTime*2. + seed*900.)) * smoothstep(800., 1400., r);
  gl_FragColor = vec4(col*.55, 1.);`;
// sky of the garden: clear blue with soft cloud, hazy near the ground, warm towards the sun
const gardenSky = `vec3 d = normalize(vW - vec3(0., 2.6, 0.));
  vec2 q = d.xz / (abs(d.y) + .22);
  float cloud = smoothstep(.52, .78, texture2D(uBrush, q*.11 + vec2(uTime*.0015, 0.)).r);
  vec3 col = mix(${glsl('#b9d8d2')}, ${glsl('#5f9fc4')}, smoothstep(0., .35, d.y));
  col = mix(col, ${glsl('#2f6fa8')}, smoothstep(.3, .85, d.y));
  col = mix(col, ${glsl('#eef4f0')}, cloud * smoothstep(.02, .25, d.y) * .8);
  col = mix(col, ${glsl('#fff1c8')}, pow(max(dot(d, normalize(vec3(.35,.38,-.85))), 0.), 30.) * .8);
  gl_FragColor = vec4(col, 1.);`;

const swirlGround = `{ vec2 q = vW.xz - vec2(2., -15.); q.y *= 1.25; float r = min(length(q), length((vW.xz - vec2(-4., 13.))*vec2(1., 1.2)));
  float a = texture2D(uBrush, vW.xz*.035 + vec2(uTime*.003, 0.)).r, b = texture2D(uBrush, vW.xz*.06 + .4).g;
  float band = r*.17 + (a-.5)*2.2;
  vec3 col = mix(${glsl('#c22c3c')}, ${glsl('#e8704a')}, smoothstep(.45,.75,b));
  col = mix(col, ${glsl('#6d1230')}, smoothstep(.7,1.5,band));
  col = mix(col, ${glsl('#182a5c')}, smoothstep(1.5,2.5,band));
  col = mix(col, ${glsl('#080d20')}, smoothstep(2.4,3.8,band));
  diffuseColor.rgb = col; }`;
const sand = `{ float a = texture2D(uBrush, vW.xz*.06).r, b = texture2D(uBrush, vW.xz*.9).g, c = texture2D(uBrush, vW.xz*.17+.5).g;
  vec3 col = mix(${glsl('#3d2715')}, ${glsl('#9a7a4c')}, smoothstep(.34,.68,a));
  col = mix(col, ${glsl('#c2a878')}, smoothstep(.66,.8,c) * .6);
  col *= .86 + .28*texture2D(uBrush, vW.xz*2.6).r;
  col = mix(col, ${glsl('#55603a')}, smoothstep(.56,.75,c) * .55);
  col = mix(col, ${glsl('#3d5524')}, smoothstep(.12, 1.1, vW.y + (c-.5)) * .85);        // turf on the slopes
  col *= .75 + .55*b;
  // light gathered into bright webs: beside the water, and in the pool the glass bulb throws
  float wet = smoothstep(2.1, 1.2, length((vW.xz - vec2(2.9, -10.3)) / vec2(1.9, 1.4)));
  float glass = smoothstep(3.6, 1., length((vW.xz - vec2(1.2, -11.8)) * vec2(.8, 1.3)));
  vec2 bend = vec2(texture2D(uBrush, vW.xz*.3).r, texture2D(uBrush, vW.xz*.3 + .5).g) * 2.2;
  col += caustic(vW.xz*2.6 + bend) * wet * vec3(.12,.24,.22);
  col += caustic(vW.xz*1.7 + bend + 5.) * glass * vec3(.34,.22,.06);
  diffuseColor.rgb = col; }`;

// drifting specks: dust in the sunbeams, sparks round the swirl
function motes(world, count, box, color, size, seed) {
  const rand = seeded(seed), pos = [];
  for (let i = 0; i < count; i++) pos.push(box[0] + rand() * box[1], .2 + rand() * box[2], box[3] - rand() * box[4]);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  const m = raw(world, {
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { uColor: { value: C(color) } },
    move: `p.x += sin(uTime*.31 + position.z*3.)*.5; p.y += sin(uTime*.47 + position.x*5.)*.35; p.z += cos(uTime*.23 + position.y*4.)*.4;`,
    body: `float d = length(gl_PointCoord - .5); if (d > .5) discard; gl_FragColor = vec4(uColor * 1.8, smoothstep(.5, .05, d) * (.45 + .4*sin(uTime*2. + vW.x*9.)));`,
  });
  m.uniforms.uColor = { value: C(color) };
  m.fragmentShader = 'uniform vec3 uColor;\n' + m.fragmentShader;
  m.vertexShader = m.vertexShader.replace('#include <clipping_planes_vertex>', `#include <clipping_planes_vertex>
        gl_PointSize = ${size.toFixed(1)} / -mvPosition.z;`);
  return new THREE.Points(g, m);
}

// the sweeping strokes of the painting as ribbons of light hanging in space, each at its own depth
function sweeps(group) {
  const bands = [['#ffe27a', 210], ['#ff9a3c', 380], ['#ff4d5e', 540], ['#c84a8a', 690], ['#4fd1a0', 830], ['#22b8c8', 970], ['#2f7de0', 1110], ['#3a4bb0', 1270]];
  const rand = seeded(63);
  for (const behind of [false, true]) bands.forEach(([color, r], i) => {
    for (let n = 0; n < 3; n++) {
      const t = 19 + i * 2.6 + n * 1.7 + (behind ? 6 : 0), rr = r + (rand() - .5) * 110, a0 = 55 + rand() * 45, a1 = 165 + rand() * 75, pts = [];
      for (let k = 0; k <= 14; k++) {
        const a = (a0 + (a1 - a0) * k / 14) * Math.PI / 180, p = P(1120 + Math.cos(a) * rr * 1.06, 900 - Math.sin(a) * rr, t);
        if (behind) p.z = -p.z;
        pts.push(p);
      }
      const geo = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 90, S(n ? 4 + rand() * 5 : 13, t), 6);
      const m = new THREE.Mesh(geo, raw('swirl', {
        transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: {},
        body: `float flow = texture2D(uBrush, vec2(vUv.x*1.6 - uTime*${(.02 + rand() * .03).toFixed(3)} + ${rand().toFixed(2)}, ${rand().toFixed(2)})).r;
          float a = smoothstep(0., .3, vUv.x)*smoothstep(1., .55, vUv.x) * (.25 + 1.5*smoothstep(.42, .66, flow));
          gl_FragColor = vec4(${glsl(color)} * ${n ? '1.05' : '.7'}, a * ${n ? '.55' : '.3'});`,
      }));
      group.add(m);
    }
  });
}

export function swirlWorld() {
  const k = kit('swirl'), g = new THREE.Group();
  g.add(dome('swirl', swirlSky));
  sweeps(g);
  const ground = k.mesh(new THREE.CircleGeometry(120, 72), '#ffffff', g, { name: 'swirlGround', code: swirlGround, roughness: .35, mirror: .5, bump: .18, scale: .12 });
  ground.userData.noMirror = true;
  ground.rotation.x = -Math.PI / 2; ground.castShadow = false;
  const lamp = bulb(k, false);
  const specks = motes('swirl', 260, [-16, 26, 9, -5, 24], '#ffd27a', 70, 3);
  g.add(lamp, specks);
  // small lit bulbs adrift all round, mostly behind the start
  const rand = seeded(41), floating = [];
  for (let i = 0; i < 22; i++) {
    const small = lamp.clone(), holder = new THREE.Group(), turn = new THREE.Group();
    small.position.copy(HEART).negate(); small.traverse(m => { m.castShadow = m.receiveShadow = false; });
    turn.add(small); holder.add(turn);
    // nearly all behind the start; a few far off to the left, small in the painting view
    const far = i > 17;
    const x = far ? -12 - rand() * 12 : -24 + rand() * 48, z = far ? -34 - rand() * 14 : 5 + rand() * 26;
    holder.position.set(x, 2 + rand() * 9, z); holder.scale.setScalar(.12 + rand() * .2);
    turn.rotation.set((rand() - .5) * 1.2, rand() * 6, (rand() - .5) * 1.2);
    g.add(holder); floating.push({ holder, turn, y: holder.position.y, phase: rand() * 6 });
  }
  g.userData.update = (t, glow) => {
    lamp.userData.flicker(glow);
    for (const { holder, turn, y, phase } of floating) { holder.position.y = y + Math.sin(t * .5 + phase) * .5; turn.rotation.y = phase + t * .12; }
  };
  return g;
}

// an irregular stone
function rock(seed) {
  const g = new THREE.IcosahedronGeometry(1, 3), p = g.attributes.position, v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    v.multiplyScalar(1 + .16 * Math.sin(v.x * 3.1 + seed) * Math.sin(v.y * 4.3 + seed * 2) + .12 * Math.sin(v.z * 5.2 + v.x * 2.7 + seed));
    p.setXYZ(i, v.x, v.y, v.z);
  }
  g.computeVertexNormals();
  return g;
}

// one petal as a curved sheet: cupped across, tip curling back, edge gently ruffled, colour running from a gold
// throat through deep crimson to a pale rim, with darker veins and freckles
function petal(R, angle, seed) {
  const NS = 28, NA = 16, pos = [], col = [], vein = [], sway = [], idx = [], rand = seeded(seed);
  const gold = C('#ffb52e'), deep = C('#8e0830'), rose = C('#e8325c'), pale = C('#ffb3b8'), c = new THREE.Color();
  const d = new THREE.Vector3(Math.cos(angle), Math.sin(angle), 0), side = new THREE.Vector3(-d.y, d.x, 0);
  const lift = rand() * .06, twist = (rand() - .5) * .25;
  for (let i = 0; i <= NS; i++) {
    const s = i / NS, half = R * .47 * Math.pow(Math.sin(Math.PI * (s * .9 + .05)), .85) * (1 - .55 * s ** 5);
    const out = R * (.05 + s * 1.02), bow = R * (.42 * Math.sin(s * 2.3) - .5 * s ** 4 + lift * s);
    for (let j = 0; j <= NA; j++) {
      const a = j / NA * 2 - 1, edge = Math.abs(a);
      const z = bow + half * (.55 * a * a + twist * a) + R * .035 * Math.sin(s * 17 + a * 5 + seed) * edge ** 3 - R * .03 * Math.exp(-a * a * 30);
      const p = d.clone().multiplyScalar(out).addScaledVector(side, a * half);
      pos.push(p.x, p.y, z);
      c.copy(deep).lerp(rose, THREE.MathUtils.smoothstep(s, .25, .7)).lerp(pale, Math.max(THREE.MathUtils.smoothstep(edge, .7, 1) * s, THREE.MathUtils.smoothstep(s, .86, 1) * .7));
      c.lerp(gold, (1 - THREE.MathUtils.smoothstep(s, .08, .34)) * (1 - edge * .5));
      if (s > .15 && s < .55 && edge < .6 && rand() > .9) c.lerp(deep, .8);
      c.multiplyScalar(1 - .3 * Math.pow(Math.abs(Math.sin(a * 9)), 10) * (1 - s));
      col.push(c.r, c.g, c.b); vein.push(a, s); sway.push(0);
      if (i < NS && j < NA) { const o = i * (NA + 1) + j; idx.push(o, o + NA + 1, o + 1, o + 1, o + NA + 1, o + NA + 2); }
    }
  }
  const g = new THREE.BufferGeometry();
  for (const [name, data, n] of [['position', pos, 3], ['color', col, 3], ['vein', vein, 2], ['sway', sway, 1]]) g.setAttribute(name, new THREE.Float32BufferAttribute(data, n));
  g.setIndex(idx); g.computeVertexNormals();
  return g;
}

function flower(k, group, u, v, t, r, tilt) {
  const c = P(u, v, t), head = new THREE.Group(), R = S(r, t);
  head.position.copy(c); head.rotation.set(-.15, tilt, 0); group.add(head);
  const a0 = Math.PI / 2 + .5, turn = i => a0 + i * Math.PI * 2 / 5;
  const petals = Array.from({ length: 5 }, (_, i) => petal(R * (i % 2 ? .97 : 1.05), turn(i), 3 + i * 7).translate(0, 0, (i % 3) * R * .012));
  k.mesh(mergeGeometries(petals), '#ffffff', head, { vertex: true, leaf: true, sss: .2, rim: '#5a1028', scale: 2.2, bump: .12, roughness: .42 });
  // narrow green sepals showing between the petals, and the swelling under the bloom
  for (let i = 0; i < 5; i++) {
    const a = turn(i + .5), d = new THREE.Vector3(Math.cos(a), Math.sin(a), 0);
    k.strip(head, [new THREE.Vector3(0, 0, -R * .16), d.clone().multiplyScalar(R * .35).setZ(-R * .05), d.clone().multiplyScalar(R * .72).setZ(R * .02)],
      s => R * .09 * (1 - s) + .002, '#4f8a2c', VIEW, .4, { steps: 8, opts: { sss: .2, scale: 2 } });
  }
  const cup = k.mesh(new THREE.SphereGeometry(R * .17, 16, 12), '#4f8a2c', head, { scale: 2 });
  cup.position.z = -R * .14; cup.scale.set(1, 1, 1.5);
  // stamens curving out of the throat, each tipped with a pollen sac, round a three-lobed pistil
  const threads = [], sacs = [];
  for (let i = 0; i < 8; i++) {
    const a = i * Math.PI / 4 + .3, spread = R * (.2 + (i % 3) * .05), long = R * (.5 + (i % 4) * .05);
    const tip = new THREE.Vector3(Math.cos(a) * spread, Math.sin(a) * spread + R * .04, long);
    threads.push(new THREE.TubeGeometry(new THREE.QuadraticBezierCurve3(new THREE.Vector3(0, 0, R * .03), new THREE.Vector3(tip.x * .25, tip.y * .25, long * .75), tip), 10, R * .012, 5));
    const sac = new THREE.SphereGeometry(R * .034, 8, 6).scale(1.7, 1, 1).rotateZ(a + Math.PI / 2);
    sacs.push(sac.translate(tip.x, tip.y, tip.z));
  }
  threads.push(new THREE.CylinderGeometry(R * .018, R * .03, R * .66, 8).rotateX(Math.PI / 2).translate(0, 0, R * .34));
  for (let i = 0; i < 3; i++) sacs.push(new THREE.SphereGeometry(R * .032, 8, 6).translate(Math.cos(i * 2.1) * R * .028, Math.sin(i * 2.1) * R * .028, R * .68));
  k.mesh(mergeGeometries(threads), '#ffd9a0', head, { sss: .4, roughness: .5 });
  k.mesh(mergeGeometries(sacs), '#ffb81c', head, { emissive: '#4a2a00', scale: 3, bump: .8, roughness: .7 });
  // beads of dew
  for (const [i, f, side, size] of [[0, .62, .1, .045], [2, .5, -.14, .032], [3, .74, .05, .026]]) {
    const a = turn(i), drop = k.mesh(new THREE.SphereGeometry(R * size, 12, 10), glass('garden'), head, { opacity: .5 });
    drop.position.set(Math.cos(a) * R * f - Math.sin(a) * R * side, Math.sin(a) * R * f + Math.cos(a) * R * side, R * (.42 * Math.sin(f * 2.3) - .5 * f ** 4 + size + .05));
    drop.receiveShadow = false;
  }
}

export function gardenWorld() {
  const k = kit('garden'), g = new THREE.Group(), rand = seeded(31);
  g.add(dome('garden', gardenSky));
  const land = new THREE.PlaneGeometry(240, 240, 320, 320).rotateX(-Math.PI / 2), lp = land.attributes.position;
  for (let i = 0; i < lp.count; i++) lp.setY(i, heightAt(lp.getX(i), lp.getZ(i)));
  land.computeVertexNormals();
  k.mesh(land, '#ffffff', g, { name: 'sand', code: sand, bump: .85, scale: .55 }).userData.noMirror = true;
  // every blade: dark teal at the root, fresh green or yellow up the leaf, some with dry brown tips
  const greens = [['#1d3318', '#4c7a2c', '#8fae4a'], ['#284020', '#67902f', '#b4bd5a'], ['#132a1c', '#2f5c35', '#5f8c4a'], ['#33451c', '#7d9436', '#c2b860'], ['#183024', '#41704a', '#88a870']].map(set => set.map(C));
  const dry = C('#9a5418');
  const grassLook = { vertex: true, sway: true, leaf: true, sss: .28, rim: '#2a3608', scale: .9, bump: .25, roughness: .55 };
  const parts = [];
  const blade = (pts, width, n, steps = 9, sway = 1) => {
    const [root, mid, tip] = greens[n % greens.length], brown = rand() < .22;
    const lift = heightAt(pts[0].x, pts[0].z);
    pts = pts.map(p => new THREE.Vector3(p.x, p.y + lift, p.z));
    const m = k.strip(g, pts, s => width * Math.min(1, .45 + s * 1.5) * Math.pow(1 - s, .85) + .004, '#ffffff', VIEW, .35, {
      steps, sway: sway * Math.min(1, (pts.at(-1).y - lift) / 4), opts: grassLook,
      tint: (s, edge) => {
        const c = s < .5 ? root.clone().lerp(mid, s * 2) : mid.clone().lerp(tip, s * 2 - 1);
        if (!edge) c.lerp(tip, .18);                                  // paler midrib
        if (brown && s > .72) c.lerp(dry, Math.min(1, (s - .72) * 6));
        return c;
      },
    });
    parts.push(m);
  };
  // the large blades, traced from the painting: [pixel points], distance, half width
  const HERO = [
    [[[1835, 1350], [1815, 1080], [1760, 860], [1668, 720], [1610, 580]], 10.5, 36],
    [[[1900, 1300], [1925, 1150], [1885, 1030], [1800, 985], [1700, 1060]], 10.3, 34],
    [[[1850, 1390], [1900, 1290], [1965, 1280], [2060, 1360]], 9.6, 46],
    [[[2010, 1050], [1945, 800], [1925, 600], [1945, 425]], 12, 44],
    [[[1640, 960], [1610, 760], [1630, 520], [1590, 330], [1500, 170], [1405, 115]], 15, 40],
    [[[1730, 900], [1750, 640], [1790, 420], [1780, 260], [1850, 115]], 15.5, 46],
    [[[1800, 860], [1840, 600], [1930, 380], [2080, 210]], 14.5, 52],
    [[[1690, 880], [1700, 620], [1640, 380], [1660, 150], [1730, -60]], 17, 40],
    [[[1560, 860], [1590, 560], [1520, 320], [1390, 190], [1250, 180]], 17.5, 30],
    [[[1880, 800], [1850, 500], [1880, 220], [1990, 20]], 18, 55],
    [[[1180, 720], [1140, 480], [1060, 300], [1010, 90]], 18, 30],
    [[[1230, 700], [1240, 430], [1290, 220], [1350, -40]], 19, 28],
    [[[1120, 700], [1070, 520], [960, 400], [860, 380]], 17, 24],
  ];
  HERO.forEach(([pts, t, w], i) => blade(pts.map(([u, v], j) => P(u, v, t + (j / pts.length - .5) * .8)), S(w * 1.35, t), i, 28, .6));
  // clumps of grass all round, so the garden still exists wherever the line or the walker goes
  const overPond = (x, z) => inPond(x, z, 1.2) || (z > POND.z && z < -1 && Math.abs(x * POND.z / z - POND.x) < POND.rx * 1.05);
  const clump = (x, z, height, n) => {
    for (let i = 0; i < Math.round(n * 1.2); i++) {
      const bx = x + (rand() - .5) * 1.4, bz = z + (rand() - .5) * 1.4, h = height * (.5 + rand() * .6), a = rand() * Math.PI * 2, lean = .25 + rand() * .8;
      const step = (f, y) => new THREE.Vector3(bx + Math.cos(a) * lean * h * f, h * y, bz + Math.sin(a) * lean * h * f * .5);
      if (inPond(bx, bz, 1.15)) continue;                 // no grass growing out of the water
      const leaf = [step(0, 0), step(.08, .45), step(.22, .8), step(.5, .95 - rand() * .25)];
      if (leaf.some(q => overPond(q.x, q.z))) continue;
      blade(leaf, (.13 + rand() * .16) * Math.min(1, .2 + h / 3.2), Math.floor(rand() * 5), h > 3 ? 9 : 5);
    }
  };
  for (let x = -2; x <= 11; x += 1.5) clump(x + rand(), -17.5 - rand() * 3, x < 3 ? 3 : 6.5, 14);
  clump(7.2, -13.5, 7, 22); clump(8, -11, 5, 14);
  for (let i = 0; i < 110; i++) {
    const a = rand() * Math.PI * 2, r = 9 + rand() * 30, x = Math.cos(a) * r, z = -14 + Math.sin(a) * r;
    if (Math.abs(x) < r * .9 && z > -20 && x < 6) continue;       // keep the front and the bulb clear
    clump(x, z, 3 + rand() * 5, 9);
  }
  // thicker growth: a dense back wall, fill on both sides, and short tufts over the ground
  for (let x = -16; x <= 18; x += 1.1) { const low = x > -7 && x < 3; clump(x + rand(), -19 - rand() * 9 - (low ? 5 : 0), (3.5 + rand() * 4) * (low ? .5 : 1), 14); }
  for (let i = 0; i < 180; i++) {
    const x = -26 + rand() * 52, z = -40 + rand() * 44;
    if (x > -7 && x < 5.5 && z > -17) continue;
    clump(x, z, 1.5 + rand() * 4, 11);
  }
  for (const [x, z] of [[5.6, -10], [6.4, -12], [5.9, -15.5], [4.2, -17], [1.5, -17.5], [-1.5, -17], [-5, -15]]) clump(x, z, 3.5, 16);
  for (let i = 0; i < 650; i++) {
    const x = -20 + rand() * 40, z = -34 + rand() * 36;
    if (x > -5 && x < 4.2 && z > -16 && z < -10.5) continue;      // bare soil under the bulb
    clump(x, z, .4 + rand() * .9, 6);
  }
  for (let i = 0; i < 230; i++) {                         // foreground tufts, parted in front of the pond
    const x = -8 + rand() * 16, z = -2 - rand() * 8.5;
    if (z > POND.z && Math.abs(x * POND.z / z - POND.x) < POND.rx) continue;
    clump(x, z, .2 + rand() * .55, 6);
  }
  // the pond: wet bank, moving water, spreading rings, lily pads, stones round the edge and a few reeds
  const edge = (a, grow) => {
    const w = grow * (1 + .1 * Math.sin(a * 3 + 1) + .06 * Math.sin(a * 5));
    return [POND.x + Math.cos(a) * POND.rx * w, POND.z + Math.sin(a) * POND.rz * w];
  };
  const patch = (grow, y, color, opts) => {
    const shape = new THREE.Shape(Array.from({ length: 64 }, (_, i) => {
      const [x, z] = edge(i / 64 * Math.PI * 2, grow);
      return new THREE.Vector2(x, -z);
    }));
    const m = k.mesh(new THREE.ShapeGeometry(shape), color, g, opts);
    m.rotation.x = -Math.PI / 2; m.position.y = y; m.castShadow = false; m.userData.noMirror = true;
    if (opts?.name === 'water') m.material.depthWrite = true;
  };
  patch(1.12, .012, '#4a3a26', { scale: 1.4, bump: .9 });
  patch(1.02, .018, '#ffffff', { name: 'pondBed', scale: 1.1, bump: .7, code: `{
    float deep = smoothstep(1., .25, length((vW.xz - vec2(2.9, -10.3)) / vec2(1.9, 1.4)));
    vec3 col = mix(${glsl('#6e7a4a')}, ${glsl('#0d3b38')}, deep);
    col += caustic(vW.xz*3.1 + texture2D(uBrush, vW.xz*.35).rg*2.) * vec3(.18,.36,.3) * (1. - deep*.55);
    diffuseColor.rgb = col; }` });
  patch(1, .04, '#06343c', { name: 'water', opacity: .5, roughness: .06, bump: .12, scale: .4, mirror: .55 });
  const rings = [[.5, .3, 0], [-.7, -.5, .45], [.9, -.4, .75]].map(([dx, dz, phase]) => {
    const m = new THREE.MeshBasicMaterial({ color: '#8fc4c0', transparent: true, depthWrite: false, clippingPlanes: [planes.garden] });
    const ring = new THREE.Mesh(new THREE.RingGeometry(.93, 1, 48), m);
    ring.rotation.x = -Math.PI / 2; ring.position.set(POND.x + dx, .034, POND.z + dz); g.add(ring);
    return { ring, m, phase };
  });
  for (const [dx, dz, r, a] of [[-.9, .4, .42, .5], [-.35, .7, .26, 2.4], [1, -.4, .34, 4]]) {
    const pad = k.mesh(new THREE.CircleGeometry(r, 28, a, Math.PI * 1.82), '#3f6e2a', g, { scale: 1.6, roughness: .4 });
    pad.rotation.x = -Math.PI / 2; pad.position.set(POND.x + dx, .045, POND.z + dz);
  }
  for (let i = 0; i < 26; i++) {
    const [x, z] = edge(i / 26 * Math.PI * 2 + rand() * .15, 1.1), r = .12 + rand() * .2;
    const stone = k.mesh(rock(i), ['#7d7a74', '#968668', '#55565a'][i % 3], g, { scale: 1.8, roughness: .85 });
    stone.position.set(x, r * .3, z); stone.scale.set(r, r * .6, r * .85); stone.rotation.y = rand() * 3;
  }
  for (let i = 0; i < 34; i++) {                          // reeds on the outer bank
    const [x, z] = edge(Math.PI * (1.68 + rand() * .42), 1.2 + rand() * .15), h = .6 + rand() * 1.1, lean = (rand() - .5) * .5;
    blade([new THREE.Vector3(x, 0, z), new THREE.Vector3(x + lean * .3, h * .55, z), new THREE.Vector3(x + lean, h, z)], .05, i, 8);
  }
  // behind the starting spot: meadow with a winding bare path, and tall growth round the horizon
  const path = z => Math.sin(z * .22) * 3;
  for (let i = 0; i < 260; i++) {
    const x = -26 + rand() * 52, z = -1 + rand() * 30;
    if (Math.abs(x - path(z)) > 2.2) clump(x, z, 1 + rand() ** 2 * 4.5, 9);
  }
  for (let i = 0; i < 500; i++) {
    const x = -22 + rand() * 44, z = -1 + rand() * 28;
    if (Math.abs(x - path(z)) > 1.3) clump(x, z, .3 + rand() * .7, 6);
  }
  for (let i = 0; i < 150; i++) {
    const a = i / 150 * Math.PI * 2 + rand() * .1, r = 34 + rand() * 16;
    clump(Math.cos(a) * r, -8 + Math.sin(a) * r, 5 + rand() * 8, 9);
  }
  for (let i = 0; i < 480; i++) {
    const x = -34 + rand() * 68, z = -46 + rand() * 80;
    if (heightAt(x, z) > .35 && Math.abs(x - path(z)) > 1.5) clump(x, z, .5 + rand() * 1.4, 6);
  }
  // thick ground cover everywhere, leaving the path, the pond and the soil under the bulb
  for (let i = 0; i < 1500; i++) {
    const x = -22 + rand() * 44, z = -30 + rand() * 54;
    if (x > -5 && x < 4.2 && z > -16 && z < -10) continue;
    if (z > 0 && Math.abs(x - path(z)) < 1.1) continue;
    if (z <= 0 && z > POND.z && Math.abs(x * POND.z / z - POND.x) < POND.rx) continue;     // keep the pond in sight
    clump(x, z, .35 + rand() * .55, 6);
  }
  // more flowers out there, copies of one bloom on their own stems
  const sample = new THREE.Group(); flower(k, sample, 1000, HORIZON, 10, 150, 0);
  for (let i = 0; i < 16; i++) {
    const z = i < 12 ? 2 + rand() * 24 : -23 - rand() * 8, side = rand() < .5 ? -1 : 1;
    const x = i < 12 ? path(z) + side * (2 + rand() * 7) : -12 + rand() * 24, y = 1.3 + rand() * 2.6;
    const head = sample.children[0].clone();
    const lift = heightAt(x, z);
    head.position.set(x, y + lift, z); head.scale.setScalar(.45 + rand() * .5); head.rotation.set(-.3 - rand() * .5, rand() * 6, 0); g.add(head);
    k.tube(g, [new THREE.Vector3(x + side * .3, lift, z), new THREE.Vector3(x + side * .25, lift + y * .5, z), new THREE.Vector3(x, lift + y - .05, z - .08)], .045, '#4a7a2a');
  }
  // boulders along the path
  for (let i = 0; i < 14; i++) {
    const z = 1 + rand() * 24, x = path(z) + (i % 2 ? 1 : -1) * (1.6 + rand() * 2), r = .25 + rand() ** 2 * .9;
    const stone = k.mesh(rock(i + 20), ['#7d7a74', '#968668', '#55565a'][i % 3], g, { scale: 1.8, roughness: .85 });
    stone.position.set(x, heightAt(x, z) + r * .3, z); stone.scale.set(r, r * .65, r * .85); stone.rotation.y = rand() * 3;
  }
  // one mesh for all the grass, so thousands of blades stay quick to draw
  g.remove(...parts);
  const grass = k.mesh(mergeGeometries(parts.map(m => m.geometry)), '#ffffff', g, grassLook);
  parts.forEach(m => m.geometry.dispose());
  grass.frustumCulled = false; grass.userData.noMirror = true;          // too many blades to draw twice
  // two flowers on their stems, rooted inside the bulb
  const plant = new THREE.Group(), stems = new THREE.Group(), root = P(1262, 975, 13);
  plant.position.copy(root); stems.position.copy(root).negate(); plant.add(stems); g.add(plant);
  flower(k, stems, 1345, 320, 12.8, 165, -.1);
  flower(k, stems, 1465, 600, 12.4, 120, -.25);
  const stem = (pts, r) => k.tube(stems, pts.map(([u, v, t]) => P(u, v, t)), r, '#4a7a2a', { sss: .3, scale: 1.5 });
  stem([[1262, 975, 13], [1315, 850, 12.9], [1338, 640, 12.9], [1345, 440, 13], [1345, 320, 12.9]], .055);
  stem([[1320, 810, 12.9], [1370, 700, 12.6], [1462, 605, 12.5]], .04);
  k.strip(stems, [P(1330, 760, 12.8), P(1390, 705, 12.5), P(1465, 735, 12.4)], s => S(36, 12.6) * Math.sin(Math.PI * (.05 + .9 * s)), '#4a7a2a', VIEW, .3, { opts: { scale: 1.5 } });
  for (const [pts, width] of [[[[1290, 900, 12.9], [1215, 790, 12.6], [1130, 770, 12.5]], 34], [[[1305, 860, 12.9], [1400, 800, 13.3], [1480, 815, 13.4]], 30], [[[1336, 660, 12.9], [1285, 575, 13.1], [1225, 555, 13.2]], 22]])
    k.strip(stems, pts.map(([u, v, t]) => P(u, v, t)), s => S(width, 13) * Math.pow(Math.sin(Math.PI * (.04 + .94 * s)), .8), '#4d9030', VIEW, .35, { opts: { leaf: true, sss: .3, scale: 1.5, bump: .2, roughness: .5 } });
  // soil heaped in the bottom of the bulb: a mound of loam, then crumbs, grit, moss and fine roots on top
  // a bed lying in the bowl of the glass, heaped a little where the stem comes up
  const level = (x, z) => .72 + .7 * Math.exp(-((x - 1.65) ** 2 / .7 + (z + 13) ** 2 / .5))
    + .045 * Math.sin(x * 7.3 + z * 2.1) * Math.sin(z * 8.7 - x * 1.3) + .025 * Math.sin(x * 17) * Math.sin(z * 19);
  const surface = (x, z) => Math.max(bowl(x, z) + .02, level(x, z));
  const holds = (x, z) => bowl(x, z) < level(x, z) - .01;
  const nx = 110, nz = 80, x0 = -.6, z0 = -14.6, dx = 4 / nx, dz = 3.2 / nz, pos = [], idx = [];
  for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) {
    const x = x0 + i * dx, z = z0 + j * dz;
    pos.push(x, surface(x, z), z);
    if (i < nx && j < nz && [[0, 0], [1, 0], [0, 1], [1, 1]].every(([a, b]) => holds(x + a * dx, z + b * dz))) {
      const o = j * (nx + 1) + i; idx.push(o, o + nx + 1, o + 1, o + 1, o + nx + 1, o + nx + 2);
    }
  }
  const spots = idx.filter((_, i) => i % 6 === 0);             // places on the bed where things can be scattered
  const spot = () => { const o = spots[Math.floor(rand() * spots.length)]; return [pos[o * 3] + rand() * dx, pos[o * 3 + 2] + rand() * dz]; };
  const mound = new THREE.BufferGeometry();
  mound.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); mound.setIndex(idx); mound.computeVertexNormals();
  // and the same soil pressed against the glass underneath, so the bulb is filled right down
  const under = pos.map((v, i) => i % 3 === 1 ? bowl(pos[i - 1], pos[i + 1]) + .02 : v);
  const belly = new THREE.BufferGeometry();
  belly.setAttribute('position', new THREE.Float32BufferAttribute(under, 3)); belly.setIndex(idx); belly.computeVertexNormals();
  k.mesh(mound, '#ffffff', g, { name: 'loam', scale: 1.3, bump: 1.3, roughness: .95, code: `{
    float a = texture2D(uBrush, vW.xz*.55).r, b = texture2D(uBrush, vW.xz*2.3 + .3).g, moss = texture2D(uBrush, vW.xz*.4 + .7).g;
    vec3 col = mix(${glsl('#1c0f08')}, ${glsl('#5a3a20')}, smoothstep(.38,.66,a));
    col = mix(col, ${glsl('#8a6438')}, smoothstep(.64,.76,b));
    col = mix(col, ${glsl('#3f5a1c')}, smoothstep(.56,.68,moss));
    diffuseColor.rgb = col; }` });
  const seen = new Map();
  for (let i = 0; i < idx.length; i += 3) for (let e = 0; e < 3; e++) {
    const p = idx[i + e], q = idx[i + (e + 1) % 3], key = p < q ? p + ':' + q : q + ':' + p;
    seen.set(key, seen.has(key) ? null : [p, q]);
  }
  const wall = [];
  for (const edge of seen.values()) if (edge) {
    const [p, q] = edge, at = (list, n) => list.slice(n * 3, n * 3 + 3);
    wall.push(...at(pos, p), ...at(under, p), ...at(pos, q), ...at(pos, q), ...at(under, p), ...at(under, q));
  }
  const sides = new THREE.BufferGeometry();
  sides.setAttribute('position', new THREE.Float32BufferAttribute(wall, 3)); sides.computeVertexNormals();
  const loam = g.children.at(-1).material;                      // the sides and belly are the same soil as the top
  k.mesh(belly, loam, g); k.mesh(sides, loam, g);
  const scatter = (geo, count, shades, size, sink, opts) => {
    const mesh = new THREE.InstancedMesh(geo, k.paint('#ffffff', opts), count), one = new THREE.Object3D();
    for (let i = 0; i < count; i++) {
      const r = size[0] + rand() ** 3 * (size[1] - size[0]), [x, z] = spot();
      one.position.set(x, surface(x, z) - r * sink, z); one.scale.set(r, r * .75, r * .9); one.rotation.set(rand() * 6, rand() * 6, rand() * 6); one.updateMatrix();
      mesh.setMatrixAt(i, one.matrix); mesh.setColorAt(i, C(shades[Math.floor(rand() * shades.length)]));
    }
    mesh.castShadow = mesh.receiveShadow = true; g.add(mesh);
  };
  scatter(rock(9), 1500, ['#2a170c', '#452a16', '#5c3c22', '#1a0e08', '#73512f'], [.018, .085], .3, { scale: 4, bump: 1, roughness: 1 });
  scatter(rock(4), 45, ['#8f887c', '#b7a68a', '#6a625a'], [.03, .11], .35, { scale: 3, roughness: .65 });
  scatter(new THREE.IcosahedronGeometry(1, 2), 260, ['#4f7a22', '#6f9a2c', '#35601c'], [.015, .045], .2, { scale: 9, bump: 1.6, sss: .25, roughness: 1 });
  for (let i = 0; i < 16; i++) {                                    // sprigs and roots
    const [x, z] = spot(), y = surface(x, z);
    k.strip(g, [new THREE.Vector3(x, y - .03, z), new THREE.Vector3(x + (rand() - .5) * .1, y + .12, z), new THREE.Vector3(x + (rand() - .5) * .3, y + .18 + rand() * .2, z + (rand() - .5) * .2)],
      s => .028 * (1 - s) + .002, '#79a832', VIEW, .4, { steps: 8, opts: { sss: .35, scale: 2 } });
    const out = rand() * Math.PI * 2, run = q => new THREE.Vector3(x + Math.cos(out) * q, surface(x + Math.cos(out) * q, z + Math.sin(out) * q) + .012, z + Math.sin(out) * q);
    if (i < 9) k.tube(g, [run(0), run(.18), run(.36), run(.52)], .008, '#a8855a', { roughness: .9 });
  }
  // shards of glass on the ground: two from the painting, the rest scattered
  const shard = (x, z, size, yaw, up) => {
    const s = new THREE.Shape([[-1, 0], [-.55, .25], [-.6, 1], [0, .55], [.8, .9], [.55, .1], [.15, -.15]].map(([a, b]) => new THREE.Vector2(a * size, b * size)));
    const m = k.mesh(new THREE.ExtrudeGeometry(s, { depth: .03, bevelEnabled: false }), glass('garden'), g, { opacity: .5 });
    m.position.set(x, .04, z); m.rotation.set(up, yaw, 0); m.castShadow = true;
  };
  for (const [u, v, size] of [[1560, 1265, 75], [1710, 1200, 70]]) {
    const t = F * EYE / (v - HORIZON), q = P(u, v, t);
    shard(q.x, q.z, S(size, t), 0, -.25);
  }
  for (let i = 0; i < 22; i++) {
    const x = -1 + rand() * 7, z = -9 - rand() * 7, size = .1 + rand() * .2, yaw = rand() * 6, up = -Math.PI / 2 + rand() * .4;
    if (!inPond(x, z, 1.25)) shard(x, z, size, yaw, up);
  }
  // pebbles and grit over the sand
  const grit = new THREE.InstancedMesh(rock(3), k.paint('#8a7a5e', { scale: 2, roughness: .95 }), 900), dummy = new THREE.Object3D();
  for (let i = 0; i < 900; i++) {
    const x = -12 + rand() * 24, z = -1 - rand() * 22, r = .015 + rand() ** 3 * .09;
    dummy.position.set(x, inPond(x, z, 1.2) ? -1 : heightAt(x, z) + r * .25, z); dummy.scale.set(r, r * .6, r * .8); dummy.rotation.y = rand() * 6; dummy.updateMatrix();
    grit.setMatrixAt(i, dummy.matrix);
  }
  grit.receiveShadow = true; grit.userData.noMirror = true; g.add(grit);
  // fallen leaves and twigs lying on the earth
  const fallen = new THREE.CircleGeometry(1, 12).scale(1, .45, 1), lp2 = fallen.attributes.position;
  for (let i = 0; i < lp2.count; i++) lp2.setZ(i, .22 * lp2.getX(i) ** 2 + .3 * lp2.getY(i) ** 2);
  fallen.rotateX(-Math.PI / 2); fallen.computeVertexNormals();
  for (const [geo, count, shades, size] of [[fallen, 420, ['#a8641e', '#c9922c', '#7a4418', '#8c8a2c'], [.06, .2]], [new THREE.CylinderGeometry(.04, .06, 2, 5).rotateZ(Math.PI / 2), 160, ['#5a3a1e', '#7a5a34', '#3c2a18'], [.1, .34]]]) {
    const litter = new THREE.InstancedMesh(geo, k.paint('#ffffff', { scale: 3, sss: .12, roughness: .8 }), count), one = new THREE.Object3D();
    for (let i = 0; i < count; i++) {
      const x = -11 + rand() * 22, z = -1 - rand() * 17, r = size[0] + rand() * (size[1] - size[0]);
      one.position.set(x, inPond(x, z, 1.25) ? -2 : heightAt(x, z) + .025, z); one.scale.setScalar(r); one.rotation.set((rand() - .5) * .3, rand() * 6, (rand() - .5) * .3); one.updateMatrix();
      litter.setMatrixAt(i, one.matrix); litter.setColorAt(i, C(shades[i % shades.length]));
    }
    litter.receiveShadow = true; litter.userData.noMirror = true; g.add(litter);
  }
  // butterflies looping round the flowers
  const wing = new THREE.Shape([[0, 0], [.1, .2], [.26, .22], [.28, .06], [.18, -.02], [.22, -.14], [.1, -.17]].map(p => new THREE.Vector2(...p)));
  const flyers = [['#ffd23a', 1.3, 5.2, 0], ['#3fd0e0', 2.1, 3.6, 2.2], ['#ff7a4a', 3.3, 2.4, 4.1]].map(([color, r, y, phase]) => {
    const body = new THREE.Group(), wings = [1, -1].map(side => {
      const pivot = new THREE.Group(), m = k.mesh(new THREE.ShapeGeometry(wing), color, pivot, { emissive: '#302008', rim: '#ffffff' });
      m.rotation.x = -Math.PI / 2; m.scale.x = side; m.castShadow = false; body.add(pivot);
      return pivot;
    });
    g.add(body);
    return { body, wings, r, y, phase };
  });
  const lamp = bulb(k, true);
  const pollen = motes('garden', 420, [-9, 22, 8, -4, 22], '#fff3a0', 55, 17);
  g.add(lamp, pollen);

  g.userData.update = (t, glow) => {
    lamp.userData.flicker(glow);
    plant.rotation.z = Math.sin(t * .9) * .018 + Math.sin(t * 2.3) * .006;
    plant.rotation.x = Math.sin(t * .7) * .012;
    for (const { ring, m, phase } of rings) {
      const f = (t * .22 + phase) % 1;
      ring.scale.setScalar(.08 + f * .6); m.opacity = (1 - f) * .35;
    }
    for (const { body, wings, r, y, phase } of flyers) {
      const a = t * .45 + phase, bx = 3 + Math.cos(a) * r * 1.3, bz = -12.4 + Math.sin(a * 1.3) * r * .7;
      body.position.set(bx, y + Math.sin(t * 1.7 + phase) * .35, bz);
      body.rotation.y = Math.atan2(Math.sin(a) * r * 1.3, -Math.cos(a * 1.3) * r * .9);
      const flap = Math.sin(t * 13 + phase) * .9 + .2;
      wings[0].rotation.z = flap; wings[1].rotation.z = -flap;
    }
  };
  return g;
}
