import * as THREE from 'three';
import { P, S, BULB_T as T, project, raw } from './common.js';

const A = P(385, 1112, T), C = P(1270, 835, T);          // screw end and globe centre
const AXIS = C.clone().sub(A).normalize();
const turn = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), AXIS);
const at = (s, r = 0, a = 0) => new THREE.Vector3(Math.cos(a) * S(r, T), S(s, T), Math.sin(a) * S(r, T)).applyQuaternion(turn).add(A);
export const HEART = at(560);

// radius of the glass along the axis, in painting pixels
const profile = new THREE.SplineCurve([[225, 142], [330, 152], [470, 168], [600, 205], [720, 280], [830, 345], [940, 368], [1060, 345], [1170, 275], [1250, 170], [1290, 2]]
  .map(([s, r]) => new THREE.Vector2(s, r))).getPoints(200);

// height of the inside bottom of the glass under a point, so things can rest in the bulb
export function bowl(x, z) {
  const flat = Math.hypot(AXIS.x, AXIS.y);
  let s = (x - A.x) / AXIS.x, y = 0;
  for (let i = 0; i < 6; i++) {
    const px = s / S(1, T), n = profile.findIndex(p => p.x >= px), r = S(n < 0 ? 0 : profile[n].y, T);
    y = A.y + s * AXIS.y - Math.sqrt(Math.max(0, r * r - (z - A.z) ** 2)) / flat;
    s = ((x - A.x) * AXIS.x + (y - A.y) * AXIS.y) / (flat * flat) ** .5;
  }
  return Math.max(.02, y);
}

function glassGeometry() {
  const g = new THREE.LatheGeometry(profile.map(p => new THREE.Vector2(S(p.y, T), S(p.x, T))), 180).toNonIndexed();
  return g.applyQuaternion(turn).translate(A.x, A.y, A.z);
}

// clear, faintly amber glass: nearly invisible face on, mirroring the sky and two soft lights toward the edges
export const glass = world => raw(world, {
  transparent: true, depthWrite: false,
  body: `vec3 v = normalize(cameraPosition - vW), n = normalize(vN);
    if (dot(n, v) < 0.) n = -n;
    float f = pow(1. - clamp(dot(n, v), 0., 1.), 3.);
    vec3 r = reflect(-v, n);
    vec3 env = mix(vec3(.16,.12,.08), vec3(.55,.75,.9), smoothstep(-.3,.5,r.y));
    float spot = pow(max(dot(r, normalize(vec3(-.45,.65,.6))), 0.), 90.) * .7 + pow(max(dot(r, normalize(vec3(.7,.35,.5))), 0.), 220.) * .6
      + smoothstep(.93,.99,r.y) * .25;
    float alpha = clamp(.05 + .6*f + spot, 0., .92);
    vec3 c = mix(vec3(.75,.55,.25), env, clamp(f*1.6 + .25, 0., 1.)) + spot;
    gl_FragColor = vec4(c, alpha);`,
});

// outlines of what is missing from the broken bulb, traced on the painting
const FRONT = [[1150, 450], [1095, 545], [1140, 590], [1050, 645], [1135, 700], [1085, 775], [1195, 790], [1110, 850], [1185, 915], [1270, 925], [1180, 1035], [1330, 975], [1425, 900], [1385, 860], [1485, 865], [1590, 768], [1720, 700], [1720, 380], [1200, 380]];
const BACK = [[1165, 440], [1230, 560], [1285, 525], [1290, 620], [1390, 640], [1375, 700], [1455, 760], [1500, 700], [1590, 765], [1720, 700], [1720, 380], [1165, 380]];

const inside = (u, v, poly) => {
  let hit = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [a, b] = poly[i], [c, d] = poly[j];
    if ((b > v) !== (d > v) && u < (c - a) * (v - b) / (d - b) + a) hit = !hit;
  }
  return hit;
};

function broken(full) {
  const names = ['position', 'normal', 'uv'], src = names.map(n => full.attributes[n]), out = names.map(() => []);
  const c = new THREE.Vector3(), n = new THREE.Vector3(), v = new THREE.Vector3();
  for (let i = 0; i < src[0].count; i += 3) {
    c.set(0, 0, 0); n.set(0, 0, 0);
    for (let j = 0; j < 3; j++) { c.add(v.fromBufferAttribute(src[0], i + j)); n.add(v.fromBufferAttribute(src[1], i + j)); }
    c.divideScalar(3);
    const front = n.dot(c.clone().sub(new THREE.Vector3(0, 2.6, 0))) < 0;
    const [pu, pv] = project(c);
    if (c.clone().sub(A).dot(AXIS) > S(440, T) && inside(pu, pv, front ? FRONT : BACK)) continue;
    src.forEach((a, k) => out[k].push(...a.array.slice((i) * a.itemSize, (i + 3) * a.itemSize)));
  }
  const g = new THREE.BufferGeometry();
  names.forEach((name, k) => g.setAttribute(name, new THREE.Float32BufferAttribute(out[k], src[k].itemSize)));
  return g;
}

// the sharp white edge of the break, laid onto the glass along the same outlines
function rims(k, group, full) {
  const target = new THREE.Mesh(full, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }));
  const ray = new THREE.Raycaster(), eye = new THREE.Vector3(0, 2.6, 0);
  for (const [poly, which] of [[FRONT, 0], [BACK, -1]]) {
    let run = [];
    const flush = () => {
      if (run.length > 1) k.tube(group, run, .008, '#e4f6ec', { opacity: .85, roughness: .08, emissive: '#2a352c' });
      run = [];
    };
    poly.forEach((a, i) => {
      const b = poly[(i + 1) % poly.length], steps = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 14);
      for (let s = 0; s < steps; s++) {
        ray.set(eye, P(a[0] + (b[0] - a[0]) * s / steps, a[1] + (b[1] - a[1]) * s / steps, 1).sub(eye).normalize());
        const hits = ray.intersectObject(target), h = hits.at(which);
        if (h && h.point.clone().sub(A).dot(AXIS) > S(440, T)) run.push(h.point); else flush();
      }
    });
    flush();
  }
}

export function bulb(k, isBroken) {
  const group = new THREE.Group(), full = glassGeometry();
  const shell = k.mesh(isBroken ? broken(full) : full, glass(k.world), group, { opacity: .5 });
  shell.receiveShadow = false; shell.renderOrder = 2;
  if (isBroken) rims(k, group, full);
  // screw base: brushed aluminium thread and a dark insulator at the end
  const thread = [[0, 0], [0, 70]];
  for (let s = 8; s <= 232; s += 3) thread.push([s, 118 + 22 * Math.sin(s / 50 * Math.PI * 2) + (s < 30 ? -30 : 0)]);
  thread.push([238, 140], [245, 0]);
  const geo = new THREE.LatheGeometry(thread.map(([s, r]) => new THREE.Vector2(S(r, T), S(s, T))), 64);
  const dark = new THREE.Color('#5d5a55'), gold = new THREE.Color('#d6d2c8'), col = [], p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const s = p.getY(i) / S(1, T), ridge = THREE.MathUtils.smoothstep(Math.sin(s / 50 * Math.PI * 2), .1, .95);
    col.push(...(s < 26 ? new THREE.Color('#171412') : dark.clone().lerp(gold, ridge)).toArray());
  }
  geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  const base = k.mesh(geo, '#ffffff', group, { vertex: true, metalness: .95, roughness: .34, scale: 1.4 });
  base.quaternion.copy(turn); base.position.copy(A);
  // glowing coiled filament on two lead wires
  const end = isBroken ? 620 : 800, loops = (end - 300) / 108, coil = [];
  for (let i = 0; i <= loops * 24; i++) {
    const a = i / 24 * Math.PI * 2, s = 300 + i / 24 * 108;
    coil.push(at(s + Math.sin(a) * 40, 92, a));
  }
  const hot = new THREE.MeshBasicMaterial({ color: '#fff3cf', clippingPlanes: k.paint('#fff').clippingPlanes, fog: false });
  const halo = new THREE.MeshBasicMaterial({ color: '#ff9a1f', clippingPlanes: hot.clippingPlanes, transparent: true, opacity: .35, depthWrite: false, fog: false, blending: THREE.AdditiveBlending });
  k.tube(group, coil, S(5, T), hot);
  k.tube(group, coil, S(14, T), halo).renderOrder = 1;
  k.tube(group, [at(235, 40, 0), coil[0]], S(4, T), '#9a958a', { metalness: .9, roughness: .35 });
  if (!isBroken) k.tube(group, [at(235, 40, 3), at(820, 20, 3), coil.at(-1)], S(4, T), '#9a958a', { metalness: .9, roughness: .35 });
  group.userData.flicker = v => { hot.color.set('#fff0c4').multiplyScalar(v * 2.1); halo.opacity = .3 * v; };
  return group;
}
