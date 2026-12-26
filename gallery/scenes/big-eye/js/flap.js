// Wing beat: a stroke that starts at the body and rolls out to the tips, so the wing bends like a membrane.
// The same sum is done in the shader (for the wing surfaces) and in bend() (for the eyeballs riding on them).
import * as THREE from 'three';

// painting pixel and distance to world, as P() in common.js (not imported: common.js needs this file first)
const spot = (u, v, t) => new THREE.Vector3((u - 687.5) / 1800 * t, 4 - (v - 1400) / 1800 * t, -t);
const hinge = [spot(560, 1040, 19), spot(770, 1030, 19)]; // left, right
export const beat = { uFlapL: { value: new THREE.Vector3() }, uFlapR: { value: new THREE.Vector3() }, // phase (in beats), swing, resting angle
  uHinge: { value: new THREE.Vector4(hinge[0].x, hinge[0].z, hinge[1].x, hinge[1].z) } };

const SPAN = 7, LAG = .2, LIFT = .7;
const stroke = ph => { const a = ph * Math.PI * 2; return Math.sin(a + .45 * Math.sin(a)); };

// side: +1 left wing, -1 right. Returns how far the wing has turned there and how far it has risen
function at(side, x) {
  const f = (side > 0 ? beat.uFlapL : beat.uFlapR).value, h = hinge[side > 0 ? 0 : 1];
  const d = Math.max(0, -side * (x - h.x)), r = Math.min(1, d / SPAN), ph = f.x - LAG * r;
  return { turn: side * (f.z + f.y * stroke(ph)) * THREE.MathUtils.smoothstep(d, 0, 1.6) * (.3 + .7 * r), rise: LIFT * f.y * Math.cos((ph - .08) * Math.PI * 2) * r * r, h };
}
export function bend(side, rest, into) {
  const { turn, rise, h } = at(side, rest.x), x = rest.x - h.x, z = rest.z - h.z, c = Math.cos(turn), s = Math.sin(turn);
  into.set(h.x + x * c + z * s, rest.y + rise, h.z - x * s + z * c);
  return turn;
}

const GLSL = `
  attribute float flap; uniform vec3 uFlapL, uFlapR; uniform vec4 uHinge;
  vec2 flapAt(vec3 p){ // x = angle, y = rise
    vec3 f = flap > 0. ? uFlapL : uFlapR; vec2 h = flap > 0. ? uHinge.xy : uHinge.zw;
    float d = max(0., -flap * (p.x - h.x)), r = min(1., d / ${SPAN.toFixed(1)}), ph = (f.x - ${LAG} * r) * 6.2831853;
    return vec2(flap * (f.z + f.y * sin(ph + .45 * sin(ph))) * smoothstep(0., 1.6, d) * (.3 + .7 * r), ${LIFT} * f.y * cos(ph - .5027) * r * r); }
  vec3 flapTurn(vec3 v, float a){ return vec3(v.x * cos(a) + v.z * sin(a), v.y, -v.x * sin(a) + v.z * cos(a)); }`;

// adds the bending to a vertex shader; geometry without a "flap" value is left alone
export function flapping(s) {
  Object.assign(s.uniforms, beat);
  s.vertexShader = s.vertexShader
    .replace('#include <common>', '#include <common>' + GLSL)
    .replace('#include <beginnormal_vertex>', `#include <beginnormal_vertex>
      if (flap != 0.) objectNormal = flapTurn(objectNormal, flapAt(position).x);`)
    .replace('#include <begin_vertex>', `#include <begin_vertex>
      if (flap != 0.) { vec2 k = flapAt(position), h = flap > 0. ? uHinge.xy : uHinge.zw; vec3 o = vec3(h.x, 0., h.y);
        transformed = flapTurn(transformed - o, k.x) + o; transformed.y += k.y; }`);
}
// shadows have to bend with the wings too
export const flapShadow = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
flapShadow.onBeforeCompile = flapping;
