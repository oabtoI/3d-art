import * as THREE from 'three';
import { PAINT, brushed } from './paint.js';

// The painting is 1375 x 2000. A point is given as painting pixel (u, v) plus distance t from the painting viewpoint.
export const W = 1375, H = 2000, F = 1800, HORIZON = 1400, EYE = 4;
export const P = (u, v, t) => new THREE.Vector3((u - W / 2) / F * t, EYE - (v - HORIZON) / F * t, -t);
export const S = (px, t) => px / F * t;

const mats = new Map();
export function clay(color) {
  if (!mats.has(color)) mats.set(color, brushed(new THREE.MeshStandardMaterial({ color: PAINT[color] ?? color, roughness: .85, side: THREE.DoubleSide }), color));
  return mats.get(color);
}
export function mesh(geo, color, parent) {
  const m = new THREE.Mesh(geo, clay(color));
  m.castShadow = m.receiveShadow = true;
  parent?.add(m);
  return m;
}
export function ball(parent, pos, rx, ry, rz, color, detail = 24) {
  const m = mesh(new THREE.SphereGeometry(1, detail, Math.ceil(detail * .7)), color, parent);
  m.position.copy(pos); m.scale.set(rx, ry, rz);
  return m;
}
export function tube(parent, points, radius, color, closed = false) {
  const curve = new THREE.CatmullRomCurve3(points, closed, 'centripetal');
  return mesh(new THREE.TubeGeometry(curve, points.length * 8, radius, 8, closed), color, parent);
}
// straight round bar from a to b
export function bar(parent, a, b, radius, color, radiusB = radius) {
  const d = b.clone().sub(a), m = mesh(new THREE.CylinderGeometry(radiusB, radius, d.length(), 8), color, parent);
  m.position.copy(a).addScaledVector(d, .5);
  m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize());
  return m;
}
export function seeded(seed) {
  return () => (seed = (seed * 16807) % 2147483647) / 2147483647;
}
